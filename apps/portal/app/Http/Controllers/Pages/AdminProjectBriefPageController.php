<?php

namespace App\Http\Controllers\Pages;

use App\Http\Controllers\Api\Admin\ProjectShowController;
use App\Http\Controllers\Controller;
use App\Http\Middleware\EnforceSessionCap;
use App\Models\User;
use App\Queries\ProjectSnapshot;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Story 7.4 (D-04, FR38): /admin/projects/{id}/brief, the submitted brief read-only (the customer page's BriefDocument). The `admin`
 * middleware guards it; an unknown or malformed id is a 404. Props are hand-picked: the latest brief only, no snapshot.
 */
final class AdminProjectBriefPageController extends Controller
{
    public function __invoke(Request $request, string $id): Response
    {
        $user = $request->attributes->get(EnforceSessionCap::USER);
        $project = ProjectShowController::find($id);
        abort_unless($user instanceof User && $project !== null, 404);

        return Inertia::render('Admin/Brief', [
            'projectId' => $project->id,
            'latestBrief' => ProjectSnapshot::for($project, $user->id)['latestBrief'] ?? null,
            'user' => ['name' => $user->name, 'email' => $user->email],
        ]);
    }
}
