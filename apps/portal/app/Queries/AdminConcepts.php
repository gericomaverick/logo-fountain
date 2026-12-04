<?php

namespace App\Queries;

use App\Models\FileAsset;
use App\Support\Storage\PrivateStorage;
use App\Support\Storage\SignedImage;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * D-05 list: the body of Next's `GET /api/admin/projects/[id]/concepts` (`route.ts:41-156`), shared by the JSON route
 * and the admin Concepts page's first render (story 7.5a). Every concept whatever its status, oldest number first;
 * each with its latest file signed (`imageUrl`, plus the additive DV-12 `imageKey`), its highest version and its
 * pending (not delivered) revision count. An unknown or malformed project id gives the empty body, as Next.
 */
final class AdminConcepts
{
    private const UUID = '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i';

    /** @return array{concepts: array<int, array<string, mixed>>, projectStatus: string|null, conceptlessPendingRevisionCount: int, pendingRevisionRequests: array<int, array<string, mixed>>} */
    public static function for(string $projectId, ?PrivateStorage $storage = null): array
    {
        if (preg_match(self::UUID, $projectId) !== 1) {
            return ['concepts' => [], 'projectStatus' => null, 'conceptlessPendingRevisionCount' => 0, 'pendingRevisionRequests' => []];
        }
        $status = DB::table('projects')->where('id', $projectId)->value('status');
        $concepts = DB::table('concepts')->where('project_id', $projectId)->orderBy('number')->orderBy('created_at')
            ->get(['id', 'number', 'status', 'notes']);
        $pending = DB::table('revision_requests')->where('project_id', $projectId)->where('status', '!=', 'delivered')
            ->selectRaw('concept_id, count(*) as n')->groupBy('concept_id')->get();
        $requests = DB::table('revision_requests as r')->leftJoin('concepts as c', 'c.id', '=', 'r.concept_id')
            ->leftJoin('profiles as p', 'p.id', '=', 'r.requested_by')
            ->where('r.project_id', $projectId)->where('r.status', '!=', 'delivered')->orderBy('r.created_at')
            ->get(['r.id', 'r.concept_id', 'r.body', 'r.created_at', 'c.number as concept_number', 'p.email', 'p.first_name', 'p.last_name']);

        // Latest file and highest version per concept: legacy `<project>/<concept>.<ext>` or `<project>/<concept>/vN.<...>`.
        $latest = [];
        $versions = [];
        if ($concepts->isNotEmpty()) {
            $files = FileAsset::query()->where('project_id', $projectId)->where('kind', FileAsset::KIND_CONCEPT)
                ->where(function ($q) use ($projectId, $concepts): void {
                    foreach ($concepts as $c) {
                        $q->orWhere('path', 'like', self::like("{$projectId}/{$c->id}.").'%')->orWhere('path', 'like', self::like("{$projectId}/{$c->id}/v").'%');
                    }
                })->orderByDesc('created_at')->get();
            foreach ($files as $file) {
                $parts = explode('/', $file->path);
                $name = end($parts) ?: '';
                $conceptId = count($parts) >= 3 ? $parts[1] : explode('.', $name)[0];
                if ($conceptId === '') {
                    continue;
                }
                $version = preg_match('/^v(\d+)\./', $name, $m) === 1 && (int) $m[1] > 0 ? (int) $m[1] : 1;
                $versions[$conceptId] = max($versions[$conceptId] ?? 0, $version);
                $latest[$conceptId] ??= $file;
            }
        }

        $byConcept = [];
        $conceptless = 0;
        foreach ($pending as $row) {
            if ($row->concept_id === null) {
                $conceptless += (int) $row->n;
            } else {
                $byConcept[$row->concept_id] = (int) $row->n;
            }
        }

        $storage ??= app(PrivateStorage::class);

        return [
            'concepts' => $concepts->map(function ($c) use ($latest, $versions, $byConcept, $storage): array {
                $image = SignedImage::for($latest[$c->id] ?? null, $storage);

                return [
                    'id' => $c->id,
                    'number' => (int) $c->number,
                    'status' => $c->status,
                    'notes' => $c->notes,
                    'revisionVersion' => max($versions[$c->id] ?? 0, 1),
                    'imageUrl' => $image['url'] ?? null,
                    'imageKey' => $image['imageKey'] ?? null,
                    'pendingRevisionCount' => $byConcept[$c->id] ?? 0,
                    'unresolvedFeedbackCount' => $byConcept[$c->id] ?? 0,
                ];
            })->values()->all(),
            'projectStatus' => is_string($status) ? $status : null,
            'conceptlessPendingRevisionCount' => $conceptless,
            'pendingRevisionRequests' => $requests->map(function ($r): array {
                $name = trim(implode(' ', array_filter([$r->first_name, $r->last_name], fn ($s) => $s !== null && $s !== '')));

                return [
                    'id' => $r->id,
                    'conceptId' => $r->concept_id,
                    'body' => $r->body,
                    'createdAt' => CarbonImmutable::parse($r->created_at, 'UTC')->utc()->format('Y-m-d\TH:i:s.v\Z'),
                    'concept' => $r->concept_id === null || $r->concept_number === null ? null : ['id' => $r->concept_id, 'number' => (int) $r->concept_number],
                    'user' => ['email' => $r->email, 'fullName' => $name !== '' ? $name : null],
                ];
            })->values()->all(),
        ];
    }

    private static function like(string $value): string
    {
        return addcslashes($value, '\\%_');
    }
}
