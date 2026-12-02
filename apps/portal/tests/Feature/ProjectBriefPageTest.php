<?php

use App\Models\ClientMembership;
use App\Models\Profile;
use App\Models\Project;
use App\Models\ProjectBrief;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Support\SessionRows;
use Tests\Support\TruncatesDatabaseAsOwner;

uses(TruncatesDatabaseAsOwner::class);

// Story 6.6 UI half (C-07): the read-only Brief page is behind sign-in, hand-picks its props, and 404s for what the visitor cannot see.

beforeEach(function () {
    config(['session.driver' => 'database']);
});

afterEach(fn () => DB::disconnect());

function bpSignIn($user): void
{
    $sid = substr(hash('sha256', $user->id.microtime()), 0, 40);
    SessionRows::insert($sid, $user->id, time(), time(), true);
    test()->flushSession();
    test()->withCredentials()->withCookie(config('session.cookie'), $sid);
}

function bpMember(Project $project)
{
    return ClientMembership::factory()->create(['client_id' => $project->client_id, 'role' => 'owner'])->profile->user;
}

function bpBrief(Project $project): void
{
    $author = Profile::factory()->create();
    ProjectBrief::query()->create(['project_id' => $project->id, 'version' => 1, 'created_by' => $author->id, 'answers' => (object) ['brandName' => 'Northvale', 'industry' => 'Coffee', 'offerSummary' => "Beans\nonline", 'secretExtra' => 'x']]);
}

it('has a named route and sends a signed-out visitor away', function () {
    expect(route('project.brief', ['id' => 'x'], false))->toBe('/project/x/brief');
    $this->get('/project/00000000-0000-4000-8000-000000000000/brief')->assertRedirect();
});

it('renders the submitted brief for a member with hand-picked props', function () {
    $project = Project::factory()->create(['status' => 'BRIEF_SUBMITTED']);
    bpBrief($project);
    bpSignIn(bpMember($project));

    $this->get("/project/{$project->id}/brief")->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('Project/Brief')
        ->where('projectId', $project->id)
        ->where('snapshot.latestBrief.version', 1)
        ->where('snapshot.latestBrief.answers.offerSummary', "Beans\nonline")
        ->missing('snapshot.latestBrief.answers.secretExtra')
        ->where('snapshot', fn ($s) => collect($s)->keys()->sort()->values()->all() === ['hasBriefDraft', 'hasNewConcepts', 'hasNewMessages', 'latestBrief'])
        ->where('user', fn ($u) => collect($u)->keys()->sort()->values()->all() === ['email', 'id', 'name']));
});

it('has no brief before submission', function () {
    $project = Project::factory()->create(['status' => 'AWAITING_BRIEF']);
    bpSignIn(bpMember($project));

    $this->get("/project/{$project->id}/brief")->assertOk()->assertInertia(fn (Assert $page) => $page->where('snapshot.latestBrief', null));
});

it('answers 404 for another client\'s project, an unknown one and a malformed id', function () {
    $mine = Project::factory()->create();
    $other = Project::factory()->create();
    bpBrief($other);
    bpSignIn(bpMember($mine));

    $this->get("/project/{$mine->id}/brief")->assertOk();
    $this->get("/project/{$other->id}/brief")->assertNotFound();
    $this->get('/project/00000000-0000-4000-8000-0000000000ff/brief')->assertNotFound();
    $this->get('/project/nope/brief')->assertNotFound();
});

it('redirects an admin to the admin workspace', function () {
    $project = Project::factory()->create();
    bpSignIn(Profile::factory()->admin()->create()->user);

    $this->get("/project/{$project->id}/brief")->assertRedirect("/admin/projects/{$project->id}");
});

it('serves the dev fixture, submitted and not', function () {
    $this->get('/dev/project-brief')->assertOk()->assertInertia(fn (Assert $page) => $page->component('Project/Brief')->has('snapshot.latestBrief.answers'));
    $this->get('/dev/project-brief?brief=0')->assertInertia(fn (Assert $page) => $page->where('snapshot.latestBrief', null));
});
