<?php

namespace App\Http\Controllers\Api\Admin;

use App\Actions\Admin\ChangeProjectStatus;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Middleware\EnforceSessionCap;
use App\Models\User;
use App\Support\ErrorCodes;
use App\Support\NodeCompat;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Story 7.3 (D-03, FR37, X-07): `POST /api/admin/projects/{id}/status` (`status/route.ts`). The origin guard is global
 * (RequireCanonicalOrigin) and runs first; then sign-in and admin (`RequireAdmin`); then the body, in Next's order:
 * status (MISSING_STATUS), target (DOMAIN_ACTION_REQUIRED), reason (REASON_REQUIRED, 1-500 UTF-16 units after trim),
 * project (404). The change itself is ChangeProjectStatus.
 */
final class ProjectStatusController extends Controller
{
    public function __invoke(Request $request, string $id, ChangeProjectStatus $change): JsonResponse
    {
        $body = json_decode($request->getContent(), true);
        $status = self::field($body, 'status');
        $reason = self::field($body, 'reason');
        if ($status === '') {
            throw new ApiException('Missing status', 400, ErrorCodes::MISSING_STATUS, ['nextStep' => 'Provide status in request body.']);
        }
        if (! in_array($status, ChangeProjectStatus::TARGETS, true)) {
            throw new ApiException('Lifecycle status must be changed by its domain action', 400, ErrorCodes::DOMAIN_ACTION_REQUIRED,
                ['nextStep' => 'Use concept publication, revision delivery, approval, final publication, or final download.']);
        }
        if ($reason === '' || strlen(mb_convert_encoding($reason, 'UTF-16LE', 'UTF-8')) > 1000) {
            throw new ApiException('A reason is required', 400, ErrorCodes::REASON_REQUIRED, ['nextStep' => 'Provide a specific operational reason.']);
        }
        $project = ProjectShowController::find($id);
        if ($project === null) {
            throw new ApiException('Project not found', 404, ErrorCodes::PROJECT_NOT_FOUND, ['nextStep' => 'Check the project link.']);
        }

        $admin = $request->attributes->get(EnforceSessionCap::USER); // RequireAdmin guarantees an admin User here

        return response()->json(['ok' => true, 'project' => $change((string) $project->id, $admin instanceof User ? (string) $admin->id : '', $status, $reason)]);
    }

    /** `typeof raw[key] === "string" ? raw[key].trim() : ""` on a JSON object body. */
    private static function field(mixed $body, string $key): string
    {
        return is_array($body) && ! array_is_list($body) && is_string($body[$key] ?? null) ? NodeCompat::trimEnv($body[$key]) : '';
    }
}
