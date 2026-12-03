<?php

namespace App\Http\Controllers\Pages;

use App\Http\Controllers\Controller;
use App\Http\Middleware\EnforceSessionCap;
use App\Models\Project;
use App\Models\User;
use App\Queries\ProjectListRows;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Story 6.1 (C-01, UX §5.3, DV-UX): /dashboard. A customer with exactly one project goes straight to its Overview; otherwise the list, newest first, each row with
 * its status (the UI derives the turn pill) and the "new" dots from the snapshot read state.
 */
final class DashboardController extends Controller
{
    public function __invoke(Request $request): Response|RedirectResponse
    {
        $user = $request->attributes->get(EnforceSessionCap::USER);
        abort_unless($user instanceof User, 404);
        // Admins go to the Queue (Next's /dashboard → /admin; ux-design.md:124).
        if ($user->isAdmin()) {
            return redirect('/admin');
        }
        $projects = Project::query()
            ->whereIn('client_id', fn ($q) => $q->select('client_id')->from('client_memberships')->where('user_id', $user->id))
            ->orderByDesc('created_at')->orderBy('id')->get();
        $only = $projects->first();
        if ($projects->count() === 1 && $only !== null) {
            return redirect('/project/'.$only->id);
        }

        return Inertia::render('Dashboard', [
            'projects' => ProjectListRows::for($projects, $user->id),
            'user' => ['name' => $user->name, 'email' => $user->email],
        ]);
    }
}
