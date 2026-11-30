<?php

use App\Models\ClientMembership;
use App\Models\Concept;
use App\Models\FileAsset;
use App\Models\Profile;
use App\Models\Project;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Support\SessionRows;
use Tests\Support\TruncatesDatabaseAsOwner;

uses(TruncatesDatabaseAsOwner::class);

// Story 6.11 UI half (C-13): the Files page is behind sign-in, hand-picks its props, shows the final ZIP only when the API would serve it, and 404s for what the visitor cannot see.

beforeEach(function () {
    config(['session.driver' => 'database']);
});

afterEach(fn () => DB::disconnect());

function flSignIn($user): void
{
    $sid = substr(hash('sha256', $user->id.microtime()), 0, 40);
    SessionRows::insert($sid, $user->id, time(), time(), true);
    test()->flushSession();
    test()->withCredentials()->withCookie(config('session.cookie'), $sid);
}

function flProject(string $status, bool $final = true): Project
{
    $project = Project::factory()->create(['status' => $status]);
    Concept::factory()->status('approved')->create(['project_id' => $project->id]);
    if ($final) {
        FileAsset::factory()->create(['project_id' => $project->id, 'kind' => 'final_zip', 'bucket' => 'final-deliverables', 'path' => "{$project->id}/finals/a.zip", 'created_at' => '2026-03-05 08:00:00']);
    }

    return $project;
}

function flMember(Project $project)
{
    return ClientMembership::factory()->create(['client_id' => $project->client_id, 'role' => 'owner'])->profile->user;
}

it('has a named route', function () {
    expect(route('project.files', ['id' => 'x'], false))->toBe('/project/x/files');
});

it('sends a signed-out visitor away', function () {
    $this->get('/project/00000000-0000-4000-8000-000000000000/files')->assertRedirect();
});

it('renders the ready date for a member with hand-picked props and no storage path or URL', function () {
    $project = flProject('FINAL_FILES_READY');
    flSignIn(flMember($project));

    $this->get("/project/{$project->id}/files")->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('Project/Files')
        ->where('projectId', $project->id)
        ->where('finalFiles.createdAt', fn ($v) => is_string($v) && str_ends_with($v, 'Z'))
        ->where('user', fn ($u) => collect($u)->keys()->sort()->values()->all() === ['email', 'id', 'name'])
        ->missing('files')->missing('url'));
});

it('shows no final files before they are ready', function () {
    $project = flProject('AWAITING_APPROVAL');
    flSignIn(flMember($project));

    $this->get("/project/{$project->id}/files")->assertOk()->assertInertia(fn (Assert $page) => $page->where('finalFiles', null));
});

it('answers 404 for another client\'s project, an unknown one and a malformed id', function () {
    $mine = flProject('FINAL_FILES_READY');
    $other = flProject('FINAL_FILES_READY');
    flSignIn(flMember($mine));

    $this->get("/project/{$mine->id}/files")->assertOk();
    $this->get("/project/{$other->id}/files")->assertNotFound();
    $this->get('/project/00000000-0000-4000-8000-0000000000ff/files')->assertNotFound();
    $this->get('/project/nope/files')->assertNotFound();
});

it('redirects an admin to the admin workspace', function () {
    $project = flProject('FINAL_FILES_READY');
    flSignIn(Profile::factory()->admin()->create()->user);

    $this->get("/project/{$project->id}/files")->assertRedirect("/admin/projects/{$project->id}");
});

it('serves the dev fixture, with and without final files', function () {
    $this->get('/dev/project-files')->assertOk()->assertInertia(fn (Assert $page) => $page->component('Project/Files')->has('finalFiles.createdAt'));
    $this->get('/dev/project-files?final=0')->assertInertia(fn (Assert $page) => $page->where('finalFiles', null));
});
