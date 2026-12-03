<?php

namespace App\Actions\Admin;

use App\Domain\ProjectState;
use App\Domain\ProjectTransitions;
use App\Exceptions\ApiException;
use App\Support\Audit;
use App\Support\Db;
use App\Support\ErrorCodes;
use Carbon\CarbonImmutable;
use Illuminate\Database\Connection;

/**
 * D-03 (`api/admin/projects/[id]/status/route.ts` POST, story 7.3): the constrained admin status exception. Only
 * `ON_HOLD`, `CANCELLED` and `RESUME` reach here (the controller refuses the rest with DOMAIN_ACTION_REQUIRED).
 * One serializable transaction with the project row locked: RESUME reads the latest `state_changed` audit, which must
 * be a hold whose `heldVersion` (when present) still equals the project's `updatedAt` and whose `previousStatus` may
 * go on hold; the recorded phase's domain evidence is revalidated (route.ts:47-56). Every refused transition, resume
 * or not, is 409 INVALID_HOLD_RESUME (api-admin.md "Deviations"). Then the version-guarded update (409
 * STATUS_CHANGE_CONFLICT) and the `state_changed` audit. Next sends no email and posts no message here.
 */
final class ChangeProjectStatus
{
    public const TARGETS = ['ON_HOLD', 'CANCELLED', 'RESUME'];

    /** States restored only with a submitted brief (route.ts:50). */
    private const NEEDS_BRIEF = ['BRIEF_SUBMITTED', 'IN_DESIGN', 'CONCEPTS_READY', 'REVISIONS_IN_PROGRESS', 'AWAITING_APPROVAL', 'FINAL_FILES_READY', 'DELIVERED'];

    /** @return array{id: string, status: string} */
    public function __invoke(string $projectId, string $actorId, string $requested, string $reason): array
    {
        return Db::serializable(fn (Connection $db) => $this->change($db, $projectId, $actorId, $requested, $reason),
            fn () => new ApiException('Concurrent lifecycle change; refresh before retrying', 409, ErrorCodes::LIFECYCLE_CONFLICT));
    }

    /** @return array{id: string, status: string} */
    private function change(Connection $db, string $projectId, string $actorId, string $requested, string $reason): array
    {
        $row = $db->table('projects')->where('id', $projectId)->lockForUpdate()->first(['status', 'version', 'updated_at']);
        if ($row === null) {
            throw new ApiException('Project not found', 404, ErrorCodes::PROJECT_NOT_FOUND, ['nextStep' => 'Check the project link.']);
        }
        $current = (string) $row->status;

        $next = $requested;
        if ($requested === 'RESUME') {
            $next = $this->recordedPhase($db, $projectId, $current, self::iso($row->updated_at));
        }
        if (! ProjectTransitions::apply($current, $next, $reason)->ok()) {
            throw self::refused();
        }

        Db::guardedProjectUpdate($projectId, $current, (int) $row->version, ['status' => $next],
            fn () => new ApiException('Project status changed; refresh before retrying', 409, ErrorCodes::STATUS_CHANGE_CONFLICT));

        $payload = ['previousStatus' => $current, 'nextStatus' => $next, 'reason' => $reason,
            'source' => $requested === 'RESUME' ? 'hold_resume' : 'constrained_admin_exception'];
        if ($next === ProjectState::OnHold->value) {
            // Next stores the new updatedAt; read it back so it equals what the snapshot reports.
            $payload['heldVersion'] = self::iso($db->table('projects')->where('id', $projectId)->value('updated_at'));
        }
        Audit::record('state_changed', $projectId, $actorId, $payload);

        return ['id' => $projectId, 'status' => $next];
    }

    /** The phase a RESUME restores, or 409 INVALID_HOLD_RESUME when it can't safely be restored. */
    private function recordedPhase(Connection $db, string $projectId, string $current, string $version): string
    {
        if ($current !== ProjectState::OnHold->value) {
            throw self::refused();
        }
        $payload = $db->table('audit_events')->where('project_id', $projectId)->where('type', 'state_changed')
            ->orderByDesc('created_at')->value('payload');
        $hold = is_string($payload) ? json_decode($payload, true) : null;
        $previous = is_array($hold) && is_string($hold['previousStatus'] ?? null) ? $hold['previousStatus'] : '';
        if (! is_array($hold) || ($hold['nextStatus'] ?? null) !== ProjectState::OnHold->value
            || (array_key_exists('heldVersion', $hold) && $hold['heldVersion'] !== $version)
            || $previous === '' || ! ProjectTransitions::can($previous, ProjectState::OnHold->value)) {
            throw self::refused();
        }

        $count = fn (string $table) => $db->table($table)->where('project_id', $projectId);
        $missing = (in_array($previous, self::NEEDS_BRIEF, true) && ! $count('project_briefs')->exists())
            || ($previous === 'CONCEPTS_READY' && ! $count('concepts')->whereIn('status', ['published', 'approved'])->exists())
            || ($previous === 'REVISIONS_IN_PROGRESS' && ! $count('revision_requests')->where('status', '!=', 'delivered')->exists())
            || (in_array($previous, ['AWAITING_APPROVAL', 'FINAL_FILES_READY', 'DELIVERED'], true) && ! $count('concepts')->where('status', 'approved')->exists())
            || (in_array($previous, ['FINAL_FILES_READY', 'DELIVERED'], true) && ! $count('file_assets')->where('kind', 'final_zip')->exists());
        if ($missing) {
            throw self::refused();
        }

        return $previous;
    }

    private static function refused(): ApiException
    {
        return new ApiException('Recorded phase cannot safely be restored; refresh and review domain evidence', 409, ErrorCodes::INVALID_HOLD_RESUME);
    }

    /** `Date#toISOString()` of a stored timestamp (the snapshot's `updatedAt` format). */
    private static function iso(mixed $value): string
    {
        return CarbonImmutable::parse(is_scalar($value) ? (string) $value : 'now', 'UTC')->utc()->format('Y-m-d\TH:i:s.v\Z');
    }
}
