<?php

namespace App\Actions\Concepts;

use App\Actions\Messages\PostSystemMessage;
use App\Domain\ProjectState;
use App\Domain\ProjectTransitions;
use App\Exceptions\ApiException;
use App\Models\Concept;
use App\Models\FileAsset;
use App\Support\Audit;
use App\Support\DatabaseRoles;
use App\Support\Db;
use App\Support\ErrorCodes;
use App\Support\LifecycleMail;
use App\Support\LifecycleMessage;
use App\Support\Locks;
use App\Support\Storage\PrivateStorage;
use App\Support\Uploads\PreparedUpload;
use Illuminate\Support\Facades\DB as Database;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

/**
 * Story 7.5a (D-05 upload, X-13, X-19, FR39): the new-concept half of Next's `POST /api/admin/projects/[id]/concepts`
 * (`route.ts:159-372`), after the controller has parsed the form and validated the image. In Next's order:
 *
 * 1. digest = sha256(JSON of the logical fields + the bytes); a stored receipt for the request key replays its
 *    result (`replayed: true`), or 409 REQUEST_KEY_MISMATCH when the digest differs (`concept-upload-request.ts`).
 * 2. Pre-checks outside the transaction: project (404), phase (409 INVALID_PROJECT_STATUS_TRANSITION), entitlement
 *    (400 CONCEPTS_ENTITLEMENT_MISSING / CONCEPT_ENTITLEMENT_EXHAUSTED); a fresh concept id.
 * 3. The bytes go to `concepts/<project>/<concept>/v<N>.<uuid>.<ext>` (create-only, so a retry never overwrites).
 * 4. One serializable transaction: Locks::conceptUpload (same key serialises), receipt re-check, the project row
 *    locked and re-read (phase, next number; Next fenced on `updatedAt`), the version bumped, the concept created published, the entitlement consumed by a
 *    conditional UPDATE, the file asset, CONCEPTS_READY when no other concept is visible, audits, the system
 *    message, and the receipt `{requestKey, digest, result, object}` (an `audit_events` row, as Next).
 * 5. An explicit abort removes the new object; any other failure is ambiguous (the commit may have happened):
 *    the receipt is read again (`recovered: true`), else 409 CONCEPT_PUBLICATION_UNCONFIRMED with the object kept.
 * 6. After commit, N-04 once per concept (LifecycleMail marker `email_sent:client_concept_ready:<conceptId>`).
 *
 * Replace (7.5b) and revision (7.5c) uploads stop after the phase check until those stories land.
 */
final class UploadConcept
{
    public const MODES = ['concept', 'replace', 'revision'];

    /** Next's `allowedStatuses` per mode (`route.ts:188-191`). */
    private const PHASES = [
        'concept' => ['BRIEF_SUBMITTED', 'IN_DESIGN', 'CONCEPTS_READY'],
        'replace' => ['BRIEF_SUBMITTED', 'IN_DESIGN', 'CONCEPTS_READY'],
        'revision' => ['REVISIONS_IN_PROGRESS', 'CONCEPTS_READY'],
    ];

    private const RECEIPT = 'concept_upload_request';

    private const UUID = '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i';

    public function __construct(private readonly PrivateStorage $storage) {}

    /**
     * @param  array{uploadMode: string, conceptId: string|null, conceptNumber: int|null, notes: string|null, assetNotes: string|null}  $fields
     * @return array<string, mixed> the JSON body (status 200)
     */
    public function __invoke(string $projectId, string $actorId, string $requestKey, array $fields, PreparedUpload $file): array
    {
        $mode = $fields['uploadMode'];
        $digest = self::digest([$projectId, $mode, $fields['conceptId'], $fields['conceptNumber'], $fields['notes'], $fields['assetNotes'], $file->contentType], $file->path);
        $isUuid = preg_match(self::UUID, $projectId) === 1;
        if ($isUuid && ($replay = self::receipt($projectId, $requestKey, $digest)) !== null) {
            return ['ok' => true, ...$replay, 'replayed' => true];
        }

        $project = $isUuid ? Database::table('projects')->where('id', $projectId)->first(['id', 'status', 'version']) : null;
        if ($project === null) {
            throw new ApiException('Project not found', 404, ErrorCodes::PROJECT_NOT_FOUND, ['nextStep' => 'Check the project link.']);
        }
        if (! in_array($project->status, self::PHASES[$mode], true)) {
            throw new ApiException('Project state does not allow publication', 409, ErrorCodes::INVALID_PROJECT_STATUS_TRANSITION);
        }
        if ($mode !== 'concept') {
            throw new ApiException('Replace and revision uploads are not available yet', 501);
        }

        $conceptId = (string) Str::uuid();
        $entitlement = Database::table('project_entitlements')->where('project_id', $projectId)->where('key', 'concepts')->first();
        if ($entitlement === null) {
            throw self::entitlementError(ErrorCodes::CONCEPTS_ENTITLEMENT_MISSING);
        }
        if ($entitlement->limit_int !== null && (int) $entitlement->consumed_int + (int) $entitlement->reserved_int >= (int) $entitlement->limit_int) {
            throw self::entitlementError(ErrorCodes::CONCEPT_ENTITLEMENT_EXHAUSTED);
        }

        // A brand-new concept id has no earlier files, so this is always v1; the uuid keeps every attempt distinct.
        $upload = $this->storage->upload(PrivateStorage::CONCEPTS, "{$projectId}/{$conceptId}/v1.".Str::uuid().".{$file->extension}", [
            'path' => $file->path, 'extension' => $file->extension, 'contentType' => $file->contentType, 'size' => $file->size,
        ]);

        try {
            $result = Db::serializable(
                fn () => $this->publish($projectId, $actorId, $requestKey, $digest, $conceptId, $fields, $upload),
                fn () => new RuntimeException('Concept publication did not confirm'),
            );
            $object = ['bucket' => $upload['bucket'], 'path' => $upload['path']];
        } catch (Throwable $e) {
            // A failure can follow a commit: an absent receipt read now never proves a rollback (`route.ts:329-345`).
            if ($e instanceof ApiException && $e->errorCode === ErrorCodes::REQUEST_KEY_MISMATCH) {
                throw $e;
            }
            $recovered = null;
            try {
                $recovered = self::receipt($projectId, $requestKey, $digest);
            } catch (ApiException $mismatch) {
                throw $mismatch;
            } catch (Throwable) {
                // unreadable now: treated as unconfirmed below
            }
            if ($recovered !== null) {
                return ['ok' => true, ...$recovered, 'recovered' => true];
            }
            $object = ['bucket' => $upload['bucket'], 'path' => $upload['path']];
            if ($e instanceof ApiException) {
                // An explicit abort inside the transaction (not an inferred rollback): the new object goes.
                $cleanup = rescue(fn () => $this->storage->remove([$object]), null, false);
                if (($cleanup['deleted'] ?? 0) !== 1) {
                    throw new ApiException('Publication aborted; new object retained after cleanup failure', 500, ErrorCodes::CONCEPT_UPLOAD_CLEANUP_FAILED,
                        ['requestKey' => $requestKey, 'uploadedObjectRetained' => true, 'uploadedObject' => $object]);
                }
                throw $e;
            }
            Log::warning('Concept publication unconfirmed', ['exception' => $e::class]);
            throw new ApiException('Publication outcome is unconfirmed; retry with the same requestKey', 409, ErrorCodes::CONCEPT_PUBLICATION_UNCONFIRMED,
                ['requestKey' => $requestKey, 'uploadedObjectRetained' => true, 'uploadedObject' => $object]);
        }

        if (($result['replayed'] ?? false) === true) {
            // Lost a same-key race: the winner owns the concept and its N-04. Our object is referenced by nothing.
            rescue(fn () => $this->storage->remove([$object]), null, false);

            return ['ok' => true, 'concept' => $result['concept'], 'projectStatus' => $result['projectStatus'], 'replayed' => true];
        }

        // A mail failure cannot turn a committed publication into a retryable error; the receipt stays the truth.
        $warning = null;
        try {
            LifecycleMail::sendOnce('client_concept_ready', $projectId, $result['concept']['id'], LifecycleMessage::client(
                'Your concept is ready for review', "A new logo concept is now ready in your project. Review it and share feedback when you're ready.",
                'Review concept', "/project/{$projectId}/concepts",
            ));
        } catch (Throwable $e) {
            Log::warning('Concept-ready notification failed', ['exception' => $e::class]);
            $warning = 'Publication committed; concept-ready notification failed. Do not republish to retry email.';
        }

        return ['ok' => true, 'concept' => $result['concept'], 'projectStatus' => $result['projectStatus'], ...($warning !== null ? ['notificationWarning' => $warning, 'committed' => true] : [])];
    }

    /**
     * `conceptUploadDigest`: sha256 over `JSON.stringify(fields)` then the bytes. The JSON flags give JS's output for
     * these scalars (no escaped slashes, unicode or U+2028/9; invalid UTF-8 → U+FFFD, as FormData decodes it).
     *
     * @param  list<string|int|null>  $fields
     */
    public static function digest(array $fields, string $path): string
    {
        $ctx = hash_init('sha256');
        hash_update($ctx, json_encode($fields, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_LINE_TERMINATORS | JSON_INVALID_UTF8_SUBSTITUTE));
        if (! hash_update_file($ctx, $path)) {
            throw new RuntimeException('Upload file is not readable');
        }

        return hash_final($ctx);
    }

    /**
     * `findConceptUploadRequest`: the latest receipt for the key; its result, or null when there is none.
     *
     * @return array{concept: array{id: string, number: int, status: string, notes: string|null}, projectStatus: string}|null
     */
    public static function receipt(string $projectId, string $requestKey, string $digest): ?array
    {
        $payload = Database::connection(DatabaseRoles::RUNTIME)->table('audit_events')->where('project_id', $projectId)->where('type', self::RECEIPT)
            ->whereRaw("payload->>'requestKey' = ?", [$requestKey])->orderByDesc('created_at')->value('payload');
        if ($payload === null) {
            return null;
        }
        $record = json_decode(is_string($payload) ? $payload : '', true);
        if (! is_array($record) || ($record['digest'] ?? null) !== $digest) {
            throw new ApiException('Request key was already used for different upload content/action', 409, ErrorCodes::REQUEST_KEY_MISMATCH);
        }
        $result = $record['result'] ?? null;
        $concept = is_array($result) ? ($result['concept'] ?? null) : null;
        if (! is_array($result) || ! is_array($concept) || ! is_string($concept['id'] ?? null) || ! is_int($concept['number'] ?? null)
            || ! is_string($concept['status'] ?? null) || ! is_string($result['projectStatus'] ?? null)) {
            throw new RuntimeException('Invalid durable upload receipt');
        }
        $notes = $concept['notes'] ?? null;

        return ['concept' => ['id' => $concept['id'], 'number' => $concept['number'], 'status' => $concept['status'], 'notes' => is_string($notes) ? $notes : null],
            'projectStatus' => $result['projectStatus']];
    }

    /**
     * @param  array{uploadMode: string, conceptId: string|null, conceptNumber: int|null, notes: string|null, assetNotes: string|null}  $fields
     * @param  array{bucket: string, path: string, mime: string, size: int}  $upload
     * @return array{concept: array{id: string, number: int, status: string, notes: string|null}, projectStatus: string, replayed?: true}
     */
    private function publish(string $projectId, string $actorId, string $requestKey, string $digest, string $conceptId, array $fields, array $upload): array
    {
        Locks::conceptUpload($projectId, $requestKey);
        if (($receipt = self::receipt($projectId, $requestKey, $digest)) !== null) {
            return [...$receipt, 'replayed' => true];
        }
        // The project row lock serialises different-key uploads: the phase, the next number (unique per project) and
        // the entitlement are all read under it, so a concurrent upload retries (40001) and sees the winner's state.
        $row = Database::connection(DatabaseRoles::RUNTIME)->table('projects')->where('id', $projectId)->lockForUpdate()->first(['status', 'version']);
        if ($row === null) {
            throw new ApiException('Project not found', 404, ErrorCodes::PROJECT_NOT_FOUND, ['nextStep' => 'Check the project link.']);
        }
        $status = is_string($row->status) ? $row->status : '';
        if (! in_array($status, self::PHASES['concept'], true)) {
            throw self::invalidTransition();
        }
        $conflict = fn () => new ApiException('Concept publication changed concurrently; refresh before retrying', 409, ErrorCodes::CONCEPT_PUBLICATION_CONFLICT);
        $version = Db::guardedProjectUpdate($projectId, $status, is_numeric($row->version) ? (int) $row->version : 0, [], $conflict);
        $max = Database::connection(DatabaseRoles::RUNTIME)->table('concepts')->where('project_id', $projectId)->max('number');
        $conceptNumber = (is_numeric($max) ? (int) $max : 0) + 1;

        $concept = new Concept(['project_id' => $projectId, 'number' => $conceptNumber, 'status' => Concept::STATUS_PUBLISHED, 'notes' => $fields['notes']]);
        $concept->id = $conceptId;
        $concept->save();
        $shape = ['id' => $conceptId, 'number' => $conceptNumber, 'status' => Concept::STATUS_PUBLISHED, 'notes' => $fields['notes']];

        $after = self::consumeEntitlement($projectId);
        Audit::record('entitlement_consumed', $projectId, $actorId, ['key' => 'concepts', 'after' => $after, 'reason' => 'admin_concept_publish', 'conceptId' => $conceptId, 'conceptNumber' => $conceptNumber]);

        FileAsset::create(['project_id' => $projectId, 'kind' => FileAsset::KIND_CONCEPT, 'bucket' => $upload['bucket'], 'path' => $upload['path'],
            'mime' => $upload['mime'], 'size' => $upload['size'], 'notes' => $fields['assetNotes'], 'uploaded_by' => $actorId]);
        $otherVisible = Concept::query()->where('project_id', $projectId)->whereIn('status', Concept::CLIENT_VISIBLE_STATUSES)->where('id', '!=', $conceptId)->count();
        $ready = ProjectState::ConceptsReady->value;
        $setReady = $otherVisible === 0;
        if ($setReady && $status !== $ready) {
            if (! ProjectTransitions::apply($status, $ready)->ok()) {
                throw self::invalidTransition();
            }
            Db::guardedProjectUpdate($projectId, $status, $version, ['status' => $ready], $conflict);
            Audit::record('state_changed', $projectId, $actorId, ['previousStatus' => $status, 'nextStatus' => $ready]);
        }

        Audit::record('concept_uploaded', $projectId, $actorId, ['conceptId' => $conceptId, 'conceptNumber' => $conceptNumber, 'filePath' => $upload['path'],
            'published' => true, 'uploadMode' => 'concept', 'deliveredRevisionRequests' => 0]);
        PostSystemMessage::post($projectId, $actorId, "Concept {$conceptNumber} is ready for review.");
        $result = ['concept' => $shape, 'projectStatus' => $setReady ? $ready : $status];
        Audit::record(self::RECEIPT, $projectId, $actorId, ['requestKey' => $requestKey, 'digest' => $digest, 'result' => $result,
            'object' => ['bucket' => $upload['bucket'], 'path' => $upload['path']]]);

        return $result;
    }

    /**
     * `consumeConceptEntitlement` (`concept-entitlement.ts`): the conditional UPDATE is the concurrency boundary, so a
     * finite last slot is claimed once; a null limit is unlimited. Returns the row after, in Next's audit shape.
     *
     * @return array{id: string, limitInt: int|null, consumedInt: int, reservedInt: int}
     */
    private static function consumeEntitlement(string $projectId): array
    {
        $db = Database::connection(DatabaseRoles::RUNTIME);
        $changed = $db->update(<<<'SQL'
            UPDATE project_entitlements
            SET consumed_int = COALESCE(consumed_int, 0) + 1, updated_at = NOW()
            WHERE project_id = ? AND key = 'concepts'
              AND (limit_int IS NULL OR COALESCE(consumed_int, 0) + COALESCE(reserved_int, 0) < limit_int)
            SQL, [$projectId]);
        $row = $db->table('project_entitlements')->where('project_id', $projectId)->where('key', 'concepts')->first(['id', 'limit_int', 'consumed_int', 'reserved_int']);
        if ($changed !== 1 || $row === null) {
            throw self::entitlementError($row === null ? ErrorCodes::CONCEPTS_ENTITLEMENT_MISSING : ErrorCodes::CONCEPT_ENTITLEMENT_EXHAUSTED);
        }

        return ['id' => $row->id, 'limitInt' => $row->limit_int === null ? null : (int) $row->limit_int, 'consumedInt' => (int) $row->consumed_int, 'reservedInt' => (int) $row->reserved_int];
    }

    private static function entitlementError(string $code): ApiException
    {
        return new ApiException($code === ErrorCodes::CONCEPTS_ENTITLEMENT_MISSING ? 'Concept entitlement not configured' : 'Concept entitlement exhausted', 400, $code,
            ['nextStep' => 'Set an appropriate concept entitlement with an audited override before publishing.']);
    }

    private static function invalidTransition(): ApiException
    {
        return new ApiException('Project state does not allow this publication', 400, ErrorCodes::INVALID_PROJECT_STATUS_TRANSITION);
    }
}
