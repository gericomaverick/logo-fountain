<?php

use App\Actions\Messages\ProjectMessages;
use App\Models\ClientMembership;
use App\Models\Profile;
use App\Models\Project;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Support\SessionRows;
use Tests\Support\TruncatesDatabaseAsOwner;

uses(TruncatesDatabaseAsOwner::class);

// Story 6.10 UI half (C-14, C-15): the Messages page is behind sign-in, carries the snapshot (tab dot) and the viewer's id, and 404s for what the visitor cannot see.

beforeEach(function () {
    config(['session.driver' => 'database']);
});

afterEach(fn () => DB::disconnect());

function pmSignIn($user): void
{
    $sid = substr(hash('sha256', $user->id.microtime()), 0, 40);
    SessionRows::insert($sid, $user->id, time(), time(), true);
    test()->flushSession();
    test()->withCredentials()->withCookie(config('session.cookie'), $sid);
}

it('has a named route', function () {
    expect(route('project.messages', ['id' => 'x'], false))->toBe('/project/x/messages');
});

it('sends a signed-out visitor away', function () {
    $this->get('/project/00000000-0000-4000-8000-000000000000/messages')->assertRedirect();
});

it('renders for a member with hand-picked props and the new-message flag', function () {
    $project = Project::factory()->create();
    $user = ClientMembership::factory()->create(['client_id' => $project->client_id, 'role' => 'owner'])->profile->user;
    $admin = Profile::factory()->admin()->create()->user;
    ProjectMessages::send($project, $admin, 'Hello from your designer');
    pmSignIn($user);

    $this->get("/project/{$project->id}/messages")->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('Project/Messages')
        ->where('projectId', $project->id)
        ->where('user.id', $user->id)
        ->where('snapshot.hasNewMessages', true)
        ->has('snapshot')
        ->where('user', fn ($u) => collect($u)->keys()->sort()->values()->all() === ['email', 'id', 'name'])
        ->missing('messages'));
});

it('answers 404 for another client\'s project, an unknown one and a malformed id', function () {
    $mine = Project::factory()->create();
    $other = Project::factory()->create();
    pmSignIn(ClientMembership::factory()->create(['client_id' => $mine->client_id, 'role' => 'owner'])->profile->user);

    $this->get("/project/{$mine->id}/messages")->assertOk();
    $this->get("/project/{$other->id}/messages")->assertNotFound();
    $this->get('/project/00000000-0000-4000-8000-0000000000ff/messages')->assertNotFound();
    $this->get('/project/nope/messages')->assertNotFound();
});

it('redirects an admin to the admin workspace', function () {
    $project = Project::factory()->create();
    pmSignIn(Profile::factory()->admin()->create()->user);

    $this->get("/project/{$project->id}/messages")->assertRedirect("/admin/projects/{$project->id}");
});

it('serves the dev fixture with the tab dot on request', function () {
    $this->get('/dev/project-messages?new=1')->assertOk()->assertInertia(fn (Assert $page) => $page->component('Project/Messages')->where('snapshot.hasNewMessages', true));
});
