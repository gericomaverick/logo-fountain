<?php

namespace App\Http\Controllers\Api\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Middleware\EnforceSessionCap;
use App\Models\Project;
use App\Models\User;
use App\Queries\ProjectSnapshot;
use App\Support\ErrorCodes;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * D-02: `GET /api/admin/projects/{id}` (`apps/web/src/app/api/admin/projects/[id]/route.ts`). The `admin` middleware
 * answers 401/403 first (requireUser, then requireAdmin); then Next's `getProjectSnapshot` body, `{snapshot}`, for any
 * project, or 404 PROJECT_NOT_FOUND. The same query feeds the workspace page's first render (story 7.2).
 */
final class ProjectShowController extends Controller
{
    public function __invoke(Request $request, string $id): JsonResponse
    {
        $user = $request->attributes->get(EnforceSessionCap::USER);
        $project = self::find($id);
        if (! $user instanceof User || $project === null) {
            throw new ApiException('Project not found', 404, ErrorCodes::PROJECT_NOT_FOUND, ['nextStep' => 'Check the project link.']);
        }

        return response()->json(['snapshot' => ProjectSnapshot::for($project, $user->id)]);
    }

    /** A malformed id is simply not found (Next's query finds nothing). */
    public static function find(string $id): ?Project
    {
        return preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $id) === 1 ? Project::query()->find($id) : null;
    }
}
