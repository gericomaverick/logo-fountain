<?php

use App\Models\ClientMembership;
use App\Models\Concept;
use App\Models\FileAsset;
use App\Models\Profile;
use App\Models\Project;
use App\Models\User;
use App\Queries\ProjectSnapshot;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Support\SessionRows;
use Tests\Support\TruncatesDatabaseAsOwner;

uses(TruncatesDatabaseAsOwner::class);

// Story 7.2 (D-02): GET /api/admin/projects/{id} (Next's getProjectSnapshot body for any project) and the
// /admin/projects/{id} workspace page, whose first render carries the same snapshot.
const AWS_SID = 'apdefghijabcdefghijabcdefghijabcdefghij1';

beforeEach(fn () => config(['session.driver' => 'database']));

function awsSignIn(User $user): void
{
    DB::table('sessions')->where('id', AWS_SID)->delete();
    SessionRows::insert(AWS_SID, $user->id, time(), time(), true);
    test()->withCredentials()->withCookie(config('session.cookie'), AWS_SID);
}

function awsAdmin(): User
{
    $admin = User::findOrFail(Profile::factory()->admin()->create()->id);
    awsSignIn($admin);

    return $admin;
}

/** A project with `$concepts` published concepts (each with an image) and one requested feedback on the newest. */
function awsProject(int $concepts = 2): Project
{
    $p = Project::factory()->create(['status' => 'CONCEPTS_READY']);
    $newest = null;
    foreach (range(1, $concepts) as $n) {
        $newest = Concept::factory()->status('published')->create(['project_id' => $p->id, 'number' => $n]);
        FileAsset::factory()->forConcept($newest)->create();
    }
    if ($newest !== null) {
        DB::table('revision_requests')->insert(['id' => fake()->uuid(), 'project_id' => $p->id, 'concept_id' => $newest->id, 'status' => 'requested',
            'requested_by' => Profile::factory()->create()->id, 'body' => 'Bolder, please', 'created_at' => now(), 'updated_at' => now()]);
    }

    return $p;
}

/** Signed URLs carry X-Amz-Date/Signature from the native clock: compare everything but the query string. */
function awsUnsigned(array $snapshot): array
{
    array_walk_recursive($snapshot, function (&$v, $k) {
        if (in_array($k, ['imageUrl', 'url'], true) && is_string($v)) {
            $v = strtok($v, '?');
        }
    });

    return $snapshot;
}

it('returns {snapshot}: the same body the snapshot query builds for the admin (Next getProjectSnapshot)', function () {
    $admin = awsAdmin();
    $p = awsProject();
    $body = $this->getJson("/api/admin/projects/{$p->id}")->assertOk()->json();
    // Next's key list, copied from apps/web/src/lib/project-snapshot.ts:304-335 (getProjectSnapshot's return), so this is
    // pinned to Next and not only to ProjectSnapshot::for. Next's asIso() gives undefined for a missing timestamp, so JSON
    // drops the key: this fixture has no messages and no read state, so latestMessageAt is absent and readState is {}.
    expect(array_keys($body['snapshot']))->toEqualCanonicalizing([
        'projectId', 'status', 'overviewStatus', 'statusLabel', 'primaryCta', 'timeline', 'packageCode', 'clientContact', 'createdAt', 'updatedAt', 'entitlements', 'entitlementUsage', 'concepts', 'latestConcepts', 'revisionRequests', 'latestRevisionRequests', 'messages', 'latestBrief', 'hasBriefDraft', 'finalZip', 'latestOrder', 'stuck', 'stuckReason', 'recentAuditEventsCount', 'readState', 'latestConceptAt', 'hasNewMessages', 'hasNewConcepts',
    ])
        ->and($body['snapshot']['readState'])->toBe([]);
    expect(array_keys($body))->toBe(['snapshot'])
        ->and(awsUnsigned($body['snapshot']))->toBe(awsUnsigned(json_decode(json_encode(ProjectSnapshot::for($p, $admin->id)), true)))
        ->and($body['snapshot'])->toMatchArray(['projectId' => $p->id, 'status' => 'CONCEPTS_READY'])
        ->and(array_column($body['snapshot']['concepts'], 'number'))->toBe([2, 1])
        ->and($body['snapshot']['revisionRequests'][0])->toMatchArray(['status' => 'requested', 'body' => 'Bolder, please']);
});

it('reads any project, not only ones the admin is a member of', function () {
    awsAdmin();
    $p = awsProject(0);
    expect(ClientMembership::query()->where('client_id', $p->client_id)->count())->toBe(0);
    $this->getJson("/api/admin/projects/{$p->id}")->assertOk()->assertJsonPath('snapshot.projectId', $p->id);
});

it('gives each concept image a stable imageKey across polls while the signed URL may change (DV-12)', function () {
    awsAdmin();
    $p = awsProject();
    $first = $this->getJson("/api/admin/projects/{$p->id}")->assertOk()->json('snapshot.concepts');
    $this->travel(2)->seconds();
    $second = $this->getJson("/api/admin/projects/{$p->id}")->assertOk()->json('snapshot.concepts');
    expect($first[0])->toHaveKeys(['imageKey', 'imageUrl'])
        ->and(array_column($second, 'imageKey'))->toBe(array_column($first, 'imageKey'))
        ->and($first[0]['imageKey'])->not->toBe($first[1]['imageKey']);
});

it('answers 401 signed out and 403 for a customer, in the standard error shape', function () {
    $p = awsProject(0);
    $this->getJson("/api/admin/projects/{$p->id}")->assertStatus(401)->assertJsonPath('error.code', 'UNAUTHORIZED');
    $member = ClientMembership::factory()->create(['client_id' => $p->client_id, 'role' => 'owner'])->profile->user;
    awsSignIn($member);
    $this->getJson("/api/admin/projects/{$p->id}")->assertStatus(403)->assertJsonPath('error.code', 'FORBIDDEN');
});

it('answers 404 PROJECT_NOT_FOUND for an unknown or malformed id', function (string $id) {
    awsAdmin();
    $this->getJson("/api/admin/projects/{$id}")->assertStatus(404)
        ->assertExactJson(['error' => ['message' => 'Project not found', 'code' => 'PROJECT_NOT_FOUND', 'details' => ['nextStep' => 'Check the project link.']]]);
})->with(['unknown' => '00000000-0000-4000-8000-0000000000ff', 'malformed' => 'not-a-uuid']);

it('does not grow its queries with the number of concepts or requests', function () {
    awsAdmin();
    $count = function (Project $p): int {
        DB::flushQueryLog();
        DB::enableQueryLog();
        test()->getJson("/api/admin/projects/{$p->id}")->assertOk();
        // Session and sign-in lookups are the auth layer's; count the snapshot's own queries.
        $n = count(array_filter(DB::getQueryLog(), fn ($q) => ! preg_match('/"(sessions|users)"/', $q['query']) && ! str_contains($q['query'], 'from "profiles" where "profiles"."id" = ?')));
        DB::disableQueryLog();

        return $n;
    };
    $count(awsProject(1)); // warm-up: the first request pays one-off lookups
    expect($count(awsProject(5)))->toBe($count(awsProject(1)));
});

it('renders the workspace page with the same snapshot for an admin; 403 for a customer; 404 for an unknown project', function () {
    $admin = awsAdmin();
    $p = awsProject(1);
    $this->get("/admin/projects/{$p->id}")->assertOk()->assertInertia(fn (Assert $page) => $page->component('Admin/Project')
        ->where('projectId', $p->id)->where('snapshot.projectId', $p->id)->where('snapshot.concepts.0.imageKey', ProjectSnapshot::for($p, $admin->id)['concepts'][0]['imageKey'])
        ->has('user.email'));
    $this->get('/admin/projects/00000000-0000-4000-8000-0000000000ff')->assertNotFound();
    awsSignIn(ClientMembership::factory()->create(['client_id' => $p->client_id, 'role' => 'owner'])->profile->user);
    $this->get("/admin/projects/{$p->id}")->assertForbidden();
});
