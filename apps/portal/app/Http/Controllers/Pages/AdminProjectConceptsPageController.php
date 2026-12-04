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
 * Story 7.5a (D-05, FR39): /admin/projects/{id}/concepts, the concepts manager (Next `admin/projects/[id]/concepts/page.tsx`):
 * the upload form and every concept. The `admin` middleware guards it; an unknown or malformed id is a 404. The list loads
 * from GET /api/admin/projects/{id}/concepts on mount (as Next), together with the concepts read-state POST.
 */
final class AdminProjectConceptsPageController extends Controller
{
    public function __invoke(Request $request, string $id): Response
    {
        $user = $request->attributes->get(EnforceSessionCap::USER);
        $project = ProjectShowController::find($id);
        abort_unless($user instanceof User && $project !== null, 404);

        return Inertia::render('Admin/Concepts', [
            'projectId' => $project->id,
            'title' => self::title($project->id, data_get(ProjectSnapshot::for($project, $user->id), 'latestBrief.answers.brandName')),
            'user' => ['name' => $user->name, 'email' => $user->email],
        ]);
    }

    /** resources/js/lib/admin-project.ts workspaceTitle, server-side: "Brand · #abcd1234" or "Project #abcd1234". */
    private static function title(string $id, mixed $brand): string
    {
        $brand = is_string($brand) ? trim($brand) : '';

        return $brand !== '' ? "{$brand} · #".substr($id, 0, 8) : 'Project #'.substr($id, 0, 8);
    }
}
