<?php

use App\Models\Concept;
use App\Models\FileAsset;
use App\Models\Profile;
use App\Models\Project;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Tests\Support\SessionRows;
use Tests\Support\TruncatesDatabaseAsOwner;

uses(TruncatesDatabaseAsOwner::class);

// Story 7.1 (D-01, API half): GET /api/admin/projects, the Next list body, plus `?view=queue` (sections, urgency, chips, unread).
const AQ_SID = 'aqdefghijabcdefghijabcdefghijabcdefghij1';

beforeEach(fn () => config(['session.driver' => 'database']));

function aqSignIn(User $user): void
{
    DB::table('sessions')->where('id', AQ_SID)->delete();
    SessionRows::insert(AQ_SID, $user->id, time(), time(), true);
    test()->withCredentials()->withCookie(config('session.cookie'), AQ_SID);
}

function aqAdmin(): User
{
    $admin = User::findOrFail(Profile::factory()->admin()->create()->id);
    aqSignIn($admin);

    return $admin;
}

function aqOrder(Project $p, string $status, string $at = '2026-01-01 00:00:00', ?string $session = null): string
{
    $id = fake()->uuid();
    DB::table('project_orders')->insert(['id' => $id, 'project_id' => $p->id, 'client_id' => $p->client_id, 'status' => $status, 'currency' => 'gbp',
        'total_cents' => 100, 'stripe_checkout_session_id' => $session ?? 'cs_'.$id, 'created_at' => $at, 'updated_at' => $at]);

    return $id;
}

/** A fulfilled-order project in `$status`, created `$daysAgo` days ago. */
function aqProject(string $status, int $daysAgo = 0): Project
{
    $p = Project::factory()->create(['status' => $status]);
    aqOrder($p, 'FULFILLED');
    DB::table('projects')->where('id', $p->id)->update(['created_at' => now()->subDays($daysAgo), 'updated_at' => now()->subDays($daysAgo)]);

    return $p;
}

function aqMessage(Project $p, string $kind = 'user', ?string $at = null): void
{
    $thread = DB::table('message_threads')->where('project_id', $p->id)->value('id') ?? tap(fake()->uuid(), fn ($id) => DB::table('message_threads')
        ->insert(['id' => $id, 'project_id' => $p->id, 'created_at' => now(), 'updated_at' => now()]));
    DB::table('messages')->insert(['id' => fake()->uuid(), 'thread_id' => $thread, 'project_id' => $p->id, 'sender_id' => Profile::factory()->create()->id,
        'kind' => $kind, 'body' => 'hi', 'created_at' => $at ?? now()]);
}

function aqFeedback(Project $p, int $n, string $status = 'requested'): void
{
    $c = Concept::query()->where('project_id', $p->id)->first() ?? Concept::factory()->create(['project_id' => $p->id, 'number' => 1]);
    for ($i = 0; $i < $n; $i++) {
        DB::table('revision_requests')->insert(['id' => fake()->uuid(), 'project_id' => $p->id, 'concept_id' => $c->id, 'status' => $status,
            'requested_by' => Profile::factory()->create()->id, 'body' => 'x', 'created_at' => now(), 'updated_at' => now()]);
    }
}

function aqIds(array $items): array
{
    return array_column($items, 'id');
}

it('is 401 without a session and 403 for a non-admin, in the standard error shape', function () {
    $this->getJson('/api/admin/projects')->assertStatus(401)->assertJsonPath('error.code', 'UNAUTHORIZED');
    aqSignIn(User::factory()->create());
    $this->getJson('/api/admin/projects')->assertStatus(403)->assertJsonPath('error.code', 'FORBIDDEN')->assertJsonPath('error.details.nextStep', 'Use an admin account.');
    $this->getJson('/api/admin/projects?view=queue')->assertStatus(403);
});

it('lists every project newest first with its latest order and stuck flags (Next body)', function () {
    aqAdmin();
    $old = aqProject('CONCEPTS_READY', 2);
    $new = aqProject('AWAITING_BRIEF', 0);
    aqOrder($new, 'PENDING', '2026-02-01 00:00:00', 'cs_latest');
    $bare = Project::factory()->create(['status' => 'AWAITING_BRIEF']);
    DB::table('projects')->where('id', $bare->id)->update(['created_at' => now()->subDay()]);

    $res = $this->getJson('/api/admin/projects')->assertOk();
    expect(aqIds($res->json('projects')))->toBe([$new->id, $bare->id, $old->id]);
    $res->assertJsonPath('projects.0.latestOrder.status', 'PENDING')
        ->assertJsonPath('projects.0.latestOrder.stripeCheckoutSessionId', 'cs_latest')
        ->assertJsonPath('projects.0.stuck', true)->assertJsonPath('projects.0.stuckReason', 'Order status is PENDING.')
        ->assertJsonPath('projects.1.latestOrder', null)
        ->assertJsonPath('projects.1.stuckReason', 'Missing order record (webhook likely never fulfilled).')
        ->assertJsonPath('projects.2.stuck', false)->assertJsonPath('projects.2.stuckReason', null);
    expect(array_keys($res->json('projects.2')))->toBe(['id', 'status', 'packageCode', 'clientName', 'latestOrder', 'stuck', 'stuckReason']);
    expect(array_keys($res->json('projects.2.latestOrder')))->toBe(['id', 'status', 'stripeCheckoutSessionId', 'createdAt']);
    expect($res->json('projects.2.latestOrder.createdAt'))->toMatch('/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/');
    aqOrder($bare, 'NEEDS_CONTACT');
    $this->getJson('/api/admin/projects')->assertJsonPath('projects.1.stuckReason', 'Order needs contact (no purchaser email provisioned).');
});

it('filters by exact, trimmed status and is empty with no projects', function () {
    aqAdmin();
    $this->getJson('/api/admin/projects')->assertExactJson(['projects' => []]);
    $ready = aqProject('CONCEPTS_READY');
    aqProject('AWAITING_BRIEF');

    expect(aqIds($this->getJson('/api/admin/projects?status=CONCEPTS_READY')->json('projects')))->toBe([$ready->id]);
    expect(aqIds($this->getJson('/api/admin/projects?status=%20CONCEPTS_READY%20')->json('projects')))->toBe([$ready->id]);
    $this->getJson('/api/admin/projects?status=CONCEPTS')->assertExactJson(['projects' => []]);
    $this->getJson('/api/admin/projects?status=ON_HOLD')->assertExactJson(['projects' => []]);
    expect($this->getJson('/api/admin/projects?status=')->json('projects'))->toHaveCount(2);
});

it('sections the queue: needs-action statuses, in-progress, delivered, and an empty queue', function () {
    aqAdmin();
    $this->getJson('/api/admin/projects?view=queue')->assertOk()->assertExactJson([
        'sections' => ['needs-action' => [], 'in-progress' => [], 'delivered' => []],
        'counts' => ['needs-action' => 0, 'in-progress' => 0, 'delivered' => 0], 'unreadMessages' => 0,
    ]);
    $by = [];
    foreach (['BRIEF_SUBMITTED', 'CONCEPTS_READY', 'ON_HOLD', 'AWAITING_BRIEF', 'REVISIONS_IN_PROGRESS', 'DELIVERED', 'CANCELLED', 'REFUNDED'] as $s) {
        $by[$s] = aqProject($s)->id;
    }
    // A DELIVERED project only displays as delivered with an approved concept and a final file (else AWAITING_APPROVAL).
    Concept::factory()->create(['project_id' => $by['DELIVERED'], 'number' => 1, 'status' => 'approved']);
    FileAsset::factory()->create(['project_id' => $by['DELIVERED'], 'kind' => 'final_zip']);
    $q = $this->getJson('/api/admin/projects?view=queue')->assertOk();
    expect(aqIds($q->json('sections.needs-action')))->toEqualCanonicalizing([$by['BRIEF_SUBMITTED'], $by['CONCEPTS_READY'], $by['ON_HOLD']]);
    expect(aqIds($q->json('sections.in-progress')))->toEqualCanonicalizing([$by['AWAITING_BRIEF'], $by['REVISIONS_IN_PROGRESS']]);
    expect(aqIds($q->json('sections.delivered')))->toEqualCanonicalizing([$by['DELIVERED'], $by['CANCELLED'], $by['REFUNDED']]);
    $q->assertJsonPath('counts', ['needs-action' => 3, 'in-progress' => 2, 'delivered' => 3]);
});

it('moves a project with pending feedback or unread messages into needs-action, with reason chips and unread counts', function () {
    $admin = aqAdmin();
    $fb = aqProject('AWAITING_BRIEF');
    aqFeedback($fb, 2);
    aqFeedback($fb, 1, 'delivered');
    $msg = aqProject('AWAITING_BRIEF');
    aqMessage($msg);
    aqMessage($msg, 'system');
    $quiet = aqProject('AWAITING_BRIEF');
    aqMessage($quiet, 'system');
    $seen = aqProject('CANCELLED');
    aqMessage($seen, 'user', '2026-01-01 00:00:00');
    DB::table('project_read_states')->insert(['id' => fake()->uuid(), 'user_id' => $admin->id, 'project_id' => $seen->id,
        'last_seen_messages_at' => now(), 'created_at' => now(), 'updated_at' => now()]);

    $q = $this->getJson('/api/admin/projects?view=queue')->assertOk();
    $needs = collect($q->json('sections.needs-action'))->keyBy('id');
    expect($needs->keys()->all())->toEqualCanonicalizing([$fb->id, $msg->id]);
    expect($needs[$fb->id]['pendingFeedbackCount'])->toBe(2)
        ->and($needs[$fb->id]['chips'])->toContain(['kind' => 'feedback', 'count' => 2])
        ->and($needs[$fb->id]['href'])->toBe("/admin/projects/{$fb->id}/concepts#pending-feedback")
        ->and($needs[$msg->id]['hasNewMessages'])->toBeTrue()
        ->and($needs[$msg->id]['chips'])->toContain(['kind' => 'messages'])
        ->and($needs[$msg->id]['href'])->toBe("/admin/projects/{$msg->id}");
    expect(aqIds($q->json('sections.in-progress')))->toBe([$quiet->id]);
    expect(aqIds($q->json('sections.delivered')))->toBe([$seen->id]);
    expect($q->json('unreadMessages'))->toBe(1);
    // Unread is per admin: a second admin has not seen the delivered project's message.
    aqSignIn(User::findOrFail(Profile::factory()->admin()->create()->id));
    expect($this->getJson('/api/admin/projects?view=queue')->json('unreadMessages'))->toBe(2);
});

it('orders each section by urgency (feedback, then unread, then stuck), ties by latest activity', function () {
    aqAdmin();
    $unread = aqProject('CONCEPTS_READY', 1);
    aqMessage($unread);
    $feedback = aqProject('CONCEPTS_READY', 5);
    aqFeedback($feedback, 1);
    $stuck = aqProject('CONCEPTS_READY', 0);
    aqOrder($stuck, 'PENDING', '2026-03-01 00:00:00');
    $olderPlain = aqProject('CONCEPTS_READY', 9);
    $newerPlain = aqProject('CONCEPTS_READY', 3);

    $items = $this->getJson('/api/admin/projects?view=queue')->json('sections.needs-action');
    // feedback 100 > unread message 60 > stuck 50 > plain (newer activity first)
    expect(aqIds($items))->toBe([$feedback->id, $unread->id, $stuck->id, $newerPlain->id, $olderPlain->id]);
    expect(array_column($items, 'urgency'))->toBe([100, 60, 50, 0, 0]);
});

it('uses the display status, brand name and primary client contact', function () {
    aqAdmin();
    $p = aqProject('CONCEPTS_READY');
    Concept::factory()->create(['project_id' => $p->id, 'number' => 1, 'status' => 'approved']);
    DB::table('project_briefs')->insert(['id' => fake()->uuid(), 'project_id' => $p->id, 'version' => 1,
        'answers' => json_encode(['brandName' => '  Acme  ']), 'created_by' => Profile::factory()->create()->id, 'created_at' => now()]);
    $item = $this->getJson('/api/admin/projects?view=queue')->json('sections.in-progress.0');
    expect($item['status'])->toBe('AWAITING_APPROVAL')->and($item['overviewStatus'])->toBe('APPROVED')->and($item['name'])->toBe('Acme');
});

it('does not grow its queries with the number of projects', function () {
    aqAdmin();
    foreach (range(1, 2) as $_) {
        $p = aqProject('CONCEPTS_READY');
        aqMessage($p);
        aqFeedback($p, 1);
    }
    $count = function (string $path): int {
        DB::flushQueryLog();
        DB::enableQueryLog();
        test()->getJson($path)->assertOk();
        // Session and sign-in lookups are the auth layer's; count the queue's own queries.
        $n = count(array_filter(DB::getQueryLog(), fn ($q) => ! preg_match('/"(sessions|users|profiles)"/', $q['query'])));
        DB::disableQueryLog();

        return $n;
    };
    $count('/api/admin/projects'); // warm-up: the first request pays one-off lookups
    $count('/api/admin/projects?view=queue');
    $list2 = $count('/api/admin/projects');
    $queue2 = $count('/api/admin/projects?view=queue');
    foreach (range(1, 6) as $_) {
        $p = aqProject('CONCEPTS_READY');
        aqMessage($p);
        aqFeedback($p, 1);
    }
    expect($count('/api/admin/projects'))->toBe($list2)->and($count('/api/admin/projects?view=queue'))->toBe($queue2);
});

function aqComment(Project $p, string $at): void
{
    $c = Concept::query()->where('project_id', $p->id)->firstOrFail();
    DB::table('concept_comments')->insert(['id' => fake()->uuid(), 'project_id' => $p->id, 'concept_id' => $c->id,
        'author_id' => Profile::factory()->create()->id, 'body' => 'c', 'created_at' => $at]);
}

function aqSeen(User $admin, Project $p, array $cols): void
{
    DB::table('project_read_states')->insert(['id' => fake()->uuid(), 'user_id' => $admin->id, 'project_id' => $p->id,
        'created_at' => now(), 'updated_at' => now()] + $cols);
}

it('flags new concepts from created_at, updated_at-only changes and comments, scoring +20 and a concepts chip', function () {
    $admin = aqAdmin();
    $upd = aqProject('AWAITING_BRIEF');
    Concept::factory()->create(['project_id' => $upd->id, 'number' => 1, 'status' => 'published']);
    DB::table('concepts')->where('project_id', $upd->id)->update(['created_at' => '2026-01-01 00:00:00', 'updated_at' => '2026-03-01 00:00:00']);
    aqSeen($admin, $upd, ['last_seen_concepts_at' => '2026-02-01 00:00:00']);
    $old = aqProject('AWAITING_BRIEF');
    Concept::factory()->create(['project_id' => $old->id, 'number' => 1, 'status' => 'published']);
    DB::table('concepts')->where('project_id', $old->id)->update(['created_at' => '2026-01-01 00:00:00', 'updated_at' => '2026-01-01 00:00:00']);
    aqSeen($admin, $old, ['last_seen_concepts_at' => '2026-02-01 00:00:00']);
    $com = aqProject('AWAITING_BRIEF');
    Concept::factory()->create(['project_id' => $com->id, 'number' => 1, 'status' => 'published']);
    DB::table('concepts')->where('project_id', $com->id)->update(['created_at' => '2026-01-01 00:00:00', 'updated_at' => '2026-01-01 00:00:00']);
    DB::table('projects')->where('id', $com->id)->update(['updated_at' => '2026-01-01 00:00:00']);
    aqComment($com, '2026-04-01 00:00:00.123');
    aqSeen($admin, $com, ['last_seen_concepts_at' => '2026-02-01 00:00:00']);

    $items = collect($this->getJson('/api/admin/projects?view=queue')->json('sections.in-progress'))->keyBy('id');
    expect($items[$upd->id]['hasNewConcepts'])->toBeTrue()
        ->and($items[$upd->id]['urgency'])->toBe(20)
        ->and($items[$upd->id]['chips'])->toContain(['kind' => 'concepts'])
        ->and($items[$upd->id]['latestActivityAt'])->toMatch('/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/')
        ->and($items[$old->id]['hasNewConcepts'])->toBeFalse()
        ->and($items[$com->id]['hasNewConcepts'])->toBeTrue()
        ->and($items[$com->id]['latestActivityAt'])->toBe('2026-04-01T00:00:00.123Z');
});

it('treats a read state exactly equal to the latest message as read, and shows the stuck chip', function () {
    $admin = aqAdmin();
    $p = aqProject('AWAITING_BRIEF');
    aqMessage($p, 'user', '2026-01-01 00:00:00');
    aqSeen($admin, $p, ['last_seen_messages_at' => '2026-01-01 00:00:00']);
    $q = $this->getJson('/api/admin/projects?view=queue')->assertOk();
    expect($q->json('unreadMessages'))->toBe(0)
        ->and($q->json('sections.in-progress.0.hasNewMessages'))->toBeFalse();

    $s = aqProject('ORDER_PAID');
    aqOrder($s, 'FAILED', now()->addDay()->toDateTimeString());
    $item = collect($this->getJson('/api/admin/projects?view=queue')->json('sections'))->flatten(1)->firstWhere('id', $s->id);
    expect($item['stuck'])->toBeTrue()->and($item['chips'])->toContain(['kind' => 'stuck', 'reason' => $item['stuckReason']]);
});

it('applies ?status= together with view=queue', function () {
    aqAdmin();
    $a = aqProject('AWAITING_BRIEF');
    aqProject('CANCELLED');
    $q = $this->getJson('/api/admin/projects?view=queue&status=AWAITING_BRIEF')->assertOk();
    expect(collect($q->json('sections'))->flatten(1)->pluck('id')->all())->toBe([$a->id])
        ->and(array_sum($q->json('counts')))->toBe(1);
});
