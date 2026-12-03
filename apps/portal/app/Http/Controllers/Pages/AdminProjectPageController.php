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
 * Story 7.2 (D-02, FR36, UX J6/J7): /admin/projects/{id}, the workspace overview. The `admin` middleware guards it. The
 * first render carries the same snapshot `GET /api/admin/projects/{id}` returns; the page then polls that every 2 s.
 */
final class AdminProjectPageController extends Controller
{
    public function __invoke(Request $request, string $id): Response
    {
        $user = $request->attributes->get(EnforceSessionCap::USER);
        $project = ProjectShowController::find($id);
        abort_unless($user instanceof User && $project !== null, 404);

        return Inertia::render('Admin/Project', [
            'projectId' => $project->id,
            'snapshot' => ProjectSnapshot::for($project, $user->id),
            'user' => ['name' => $user->name, 'email' => $user->email],
        ]);
    }
}
