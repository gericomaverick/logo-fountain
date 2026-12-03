<?php

namespace App\Http\Controllers\Pages;

use App\Http\Controllers\Controller;
use App\Http\Middleware\EnforceSessionCap;
use App\Models\User;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Story 7.1 UI (A-01, UX J6): /admin. The `admin` middleware guards it; the page loads the queue from the API. */
final class AdminQueuePageController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $user = $request->attributes->get(EnforceSessionCap::USER);
        abort_unless($user instanceof User, 404);

        return Inertia::render('Admin/Queue', ['user' => ['name' => $user->name, 'email' => $user->email]]);
    }
}
