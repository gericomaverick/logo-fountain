<?php

use App\Models\ClientMembership;
use App\Models\Profile;
use App\Models\Project;
use App\Models\ProjectBrief;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Support\SessionRows;
use Tests\Support\TruncatesDatabaseAsOwner;

uses(TruncatesDatabaseAsOwner::class);

// Story 7.4 (D-04, FR38): /admin/projects/{id}/brief, admin only, 404 for an unknown project, hand-picked props.
const ABP_SID = 'abpdefghijabcdefghijabcdefghijabcdefghi1';

beforeEach(fn () => config(['session.driver' => 'database']));
afterEach(fn () => DB::disconnect());

function abpSignIn(User $user): void
{
    DB::table('sessions')->where('id', ABP_SID)->delete();
    SessionRows::insert(ABP_SID, $user->id, time(), time(), true);
    test()->withCredentials()->withCookie(config('session.cookie'), ABP_SID);
}

function abpBrief(Project $p): void
{
    ProjectBrief::query()->create(['project_id' => $p->id, 'version' => 1, 'created_by' => Profile::factory()->create()->id,
        'answers' => (object) ['brandName' => 'Northvale', 'industry' => 'Coffee', 'offerSummary' => "Beans\nonline", 'secretExtra' => 'x']]);
}

it('renders the submitted brief with version and date for an admin, hand-picked', function () {
    abpSignIn(User::findOrFail(Profile::factory()->admin()->create()->id));
    $p = Project::factory()->create(['status' => 'BRIEF_SUBMITTED']);
    abpBrief($p);

    expect(route('admin.project.brief', ['id' => 'x'], false))->toBe('/admin/projects/x/brief');
    $this->get("/admin/projects/{$p->id}/brief")->assertOk()->assertInertia(fn (Assert $page) => $page->component('Admin/Brief')
        ->where('projectId', $p->id)->where('latestBrief.version', 1)->has('latestBrief.createdAt')
        ->where('latestBrief.answers.offerSummary', "Beans\nonline")
        ->where('user', fn ($u) => collect($u)->keys()->sort()->values()->all() === ['email', 'name']));
});

it('has an empty brief before submission', function () {
    abpSignIn(User::findOrFail(Profile::factory()->admin()->create()->id));
    $p = Project::factory()->create(['status' => 'AWAITING_BRIEF']);
    $this->get("/admin/projects/{$p->id}/brief")->assertOk()->assertInertia(fn (Assert $page) => $page->where('latestBrief', null));
});

it('answers 404 for an unknown or malformed id', function () {
    abpSignIn(User::findOrFail(Profile::factory()->admin()->create()->id));
    $this->get('/admin/projects/00000000-0000-4000-8000-0000000000ff/brief')->assertNotFound();
    $this->get('/admin/projects/nope/brief')->assertNotFound();
});

it('redirects a signed-out visitor and forbids a customer, leaking no brief', function () {
    $p = Project::factory()->create();
    abpBrief($p);
    $this->get("/admin/projects/{$p->id}/brief")->assertRedirect();
    abpSignIn(ClientMembership::factory()->create(['client_id' => $p->client_id, 'role' => 'owner'])->profile->user);
    $res = $this->get("/admin/projects/{$p->id}/brief")->assertForbidden();
    expect($res->getContent())->not->toContain('Northvale');
});
