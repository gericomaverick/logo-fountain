<?php

use App\Http\Controllers\Api\Admin\ProjectListController;
use Illuminate\Support\Facades\Route;

// Epic 7 (admin). Signed in and admin: 401 without a session, 403 for a non-admin (`RequireAdmin`).
// Story 7.1 (D-01): the project list and, with `?view=queue`, the sectioned queue.
Route::middleware(['web', 'admin'])->get('/api/admin/projects', ProjectListController::class)->name('admin.projects.index');
