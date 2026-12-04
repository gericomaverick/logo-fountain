<?php

use App\Http\Controllers\Api\Admin\ConceptsController;
use App\Http\Controllers\Api\Admin\ProjectListController;
use App\Http\Controllers\Api\Admin\ProjectShowController;
use App\Http\Controllers\Api\Admin\ProjectStatusController;
use Illuminate\Support\Facades\Route;

// Epic 7 (admin). Signed in and admin: 401 without a session, 403 for a non-admin (`RequireAdmin`).
// Story 7.1 (D-01): the project list and, with `?view=queue`, the sectioned queue.
Route::middleware(['web', 'admin'])->get('/api/admin/projects', ProjectListController::class)->name('admin.projects.index');
// Story 7.2 (D-02): one project's snapshot (Next's getProjectSnapshot body), polled by the workspace every 2 s.
Route::middleware(['web', 'admin'])->get('/api/admin/projects/{id}', ProjectShowController::class)->name('admin.projects.show');

// Story 7.3 (D-03, X-07): hold, cancel or resume with a reason. The origin guard is global (RequireCanonicalOrigin).
Route::middleware(['web', 'admin'])->post('/api/admin/projects/{id}/status', ProjectStatusController::class)->name('admin.projects.status');

// Story 7.5a (D-05, X-13, X-19): every concept with its signed image; upload a new concept (receipt, lock, N-04 once).
Route::middleware(['web', 'admin'])->get('/api/admin/projects/{id}/concepts', [ConceptsController::class, 'index'])->name('admin.concepts.index');
Route::middleware(['web', 'admin'])->post('/api/admin/projects/{id}/concepts', [ConceptsController::class, 'store'])->name('admin.concepts.store');
