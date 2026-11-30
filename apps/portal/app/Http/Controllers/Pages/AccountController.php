<?php

namespace App\Http\Controllers\Pages;

use App\Http\Controllers\Controller;
use App\Http\Middleware\EnforceSessionCap;
use App\Models\User;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Story 6.12 UI half (C-17, C-18, C-19; UX §14): /account (name, password, theme) and /invoices (every invoice across the client's projects).
 * Props are the signed-in user only; the profile comes from GET /api/profile, the list from GET /api/invoices and the password change is POST /api/auth/password.
 * As in Next an admin may open both pages (the invoices list is membership-based, so usually empty); only the Invoices link on the account page is hidden for an admin.
 */
final class AccountController extends Controller
{
    public function account(Request $request): Response
    {
        return Inertia::render('Account/Settings', $this->props($request));
    }

    public function invoices(Request $request): Response
    {
        return Inertia::render('Account/Invoices', $this->props($request));
    }

    /**
     * @return array<string, mixed>
     */
    private function props(Request $request): array
    {
        $user = $request->attributes->get(EnforceSessionCap::USER);
        abort_unless($user instanceof User, 404);

        return ['user' => ['id' => $user->id, 'name' => $user->name, 'email' => $user->email], 'isAdmin' => $user->isAdmin()];
    }
}
