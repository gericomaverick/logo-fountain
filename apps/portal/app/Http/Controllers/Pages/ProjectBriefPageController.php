<?php

namespace App\Http\Controllers\Pages;

use App\Http\Controllers\Controller;
use App\Http\Middleware\EnforceSessionCap;
use App\Models\Project;
use App\Models\User;
use App\Policies\ProjectPolicy;
use App\Queries\ProjectSnapshot;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Story 6.6 UI half (C-07; UX §14): the read-only brief /project/{id}/brief. Props are hand-picked from the snapshot (latest brief, draft flag, new-badges).
 * A project the visitor cannot see is the same 404 as an unknown one; an admin goes to the admin project page.
 */
final class ProjectBriefPageController extends Controller
{
    public function show(Request $request, string $id): Response|RedirectResponse
    {
        $resolved = $this->resolve($request, $id);
        if ($resolved instanceof RedirectResponse) {
            return $resolved;
        }
        [$user, $project] = $resolved;

        return Inertia::render('Project/Brief', $this->props($user, $project));
    }

    /**
     * @return array{0: User, 1: Project}|RedirectResponse
     */
    private function resolve(Request $request, string $id): array|RedirectResponse
    {
        $user = $request->attributes->get(EnforceSessionCap::USER);
        if ($user instanceof User && $user->isAdmin()) {
            return redirect('/admin/projects/'.$id);
        }
        $valid = preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $id) === 1;
        $project = $valid ? Project::query()->find($id) : null;
        abort_unless($user instanceof User && $project !== null && (new ProjectPolicy)->view($user, $project)->allowed(), 404);

        return [$user, $project];
    }

    /**
     * @return array<string, mixed>
     */
    private function props(User $user, Project $project): array
    {
        $snapshot = ProjectSnapshot::for($project, $user->id);

        return [
            'projectId' => $project->id,
            'snapshot' => [
                'hasNewConcepts' => $snapshot['hasNewConcepts'] ?? false,
                'hasNewMessages' => $snapshot['hasNewMessages'] ?? false,
                'hasBriefDraft' => $snapshot['hasBriefDraft'] ?? false,
                'latestBrief' => $snapshot['latestBrief'] ?? null,
            ],
            'user' => ['id' => $user->id, 'name' => $user->name, 'email' => $user->email],
        ];
    }
}
