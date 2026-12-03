<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Middleware\EnforceSessionCap;
use App\Models\User;
use App\Queries\AdminQueue;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * D-01: `GET /api/admin/projects` (`apps/web/src/app/api/admin/projects/route.ts`). Default: Next's body,
 * `{projects:[{id,status,packageCode,clientName,latestOrder,stuck,stuckReason}]}`, optional exact `?status=`.
 * `?view=queue` (additive, the dashboard Next computes inside `app/admin/page.tsx`) returns the sections.
 */
final class ProjectListController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $status = $request->query('status');
        $status = is_string($status) ? trim($status) : '';

        if ($request->query('view') === 'queue') {
            $user = $request->attributes->get(EnforceSessionCap::USER);

            return response()->json(AdminQueue::queue($user instanceof User ? $user->id : '', $status));
        }

        return response()->json(['projects' => AdminQueue::list($status)]);
    }
}
