<?php

use App\Models\Concept;
use App\Models\FileAsset;
use App\Models\Profile;
use App\Models\Project;
use App\Models\User;
use App\Queries\ProjectSnapshot;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Tests\Support\SessionRows;
use Tests\Support\TruncatesDatabaseAsOwner;

uses(TruncatesDatabaseAsOwner::class);

// Story 7.3 (D-03, FR37, X-07): POST /api/admin/projects/{id}/status, compared with Next's
// `api/admin/projects/[id]/status/route.ts` (check order, messages, codes, the RESUME evidence rules and the audit).

beforeEach(function () {
    config(['session.driver' => 'database', 'portal.public_site_url' => 'https://portal.example.test']);
    test()->withHeaders(['Origin' => 'https://portal.example.test']);
});

afterEach(fn () => DB::disconnect());

function stSignIn(User $user): void
{
    $sid = substr(hash('sha256', $user->id.microtime()), 0, 40);
    SessionRows::insert($sid, $user->id, time(), time(), true);
    test()->flushSession();
    test()->withCredentials()->withCookie(config('session.cookie'), $sid);
}

function stAdmin(): User
{
    $admin = User::findOrFail(Profile::factory()->admin()->create()->id);
    stSignIn($admin);

    return $admin;
}

/** A CONCEPTS_READY project with its evidence: a brief and a published concept. */
function stProject(string $status = 'CONCEPTS_READY'): Project
{
    $p = Project::factory()->create(['status' => $status]);
    DB::table('project_briefs')->insert(['id' => fake()->uuid(), 'project_id' => $p->id, 'version' => 1,
        'answers' => json_encode(['brandName' => 'Acme']), 'created_by' => Profile::factory()->create()->id, 'created_at' => now()]);
    Concept::factory()->status('published')->create(['project_id' => $p->id, 'number' => 1]);

    return $p;
}

function stPost(string $id, mixed $body)
{
    return test()->postJson("/api/admin/projects/{$id}/status", is_array($body) ? $body : [], is_array($body) ? [] : ['Content-Type' => 'application/json']);
}

function stAudits(Project $p): array
{
    return DB::table('audit_events')->where('project_id', $p->id)->where('type', 'state_changed')->orderBy('created_at')->get()
        ->map(fn ($r) => ['actor' => $r->actor_id, ...json_decode($r->payload, true)])->all();
}

function stStatus(Project $p): string
{
    return (string) DB::table('projects')->where('id', $p->id)->value('status');
}

it('holds with a trimmed reason: the new status, one audit whose heldVersion is the snapshot updatedAt, the version bumped', function () {
    $admin = stAdmin();
    $p = stProject();
    $res = stPost($p->id, ['status' => '  ON_HOLD ', 'reason' => '  Client asked to pause  '])->assertOk()->json();
    expect($res)->toBe(['ok' => true, 'project' => ['id' => $p->id, 'status' => 'ON_HOLD']])
        ->and(stStatus($p))->toBe('ON_HOLD')
        ->and((int) DB::table('projects')->where('id', $p->id)->value('version'))->toBe(1);
    $snapshot = ProjectSnapshot::for(Project::findOrFail($p->id), $admin->id);
    expect(stAudits($p))->toEqual([['actor' => $admin->id, 'previousStatus' => 'CONCEPTS_READY', 'nextStatus' => 'ON_HOLD',
        'reason' => 'Client asked to pause', 'source' => 'constrained_admin_exception', 'heldVersion' => $snapshot['updatedAt']]]);
});

it('resumes the recorded phase (source hold_resume, no heldVersion), then cancels', function () {
    stAdmin();
    $p = stProject();
    stPost($p->id, ['status' => 'ON_HOLD', 'reason' => 'Pause'])->assertOk();
    stPost($p->id, ['status' => 'RESUME', 'reason' => 'Back on'])->assertOk()->assertExactJson(['ok' => true, 'project' => ['id' => $p->id, 'status' => 'CONCEPTS_READY']]);
    stPost($p->id, ['status' => 'CANCELLED', 'reason' => 'Refund agreed'])->assertOk()->assertJsonPath('project.status', 'CANCELLED');
    $audits = stAudits($p);
    expect($audits)->toHaveCount(3)
        ->and(array_diff_key($audits[1], ['actor' => 1]))->toEqual(['previousStatus' => 'ON_HOLD', 'nextStatus' => 'CONCEPTS_READY', 'reason' => 'Back on', 'source' => 'hold_resume'])
        ->and(array_diff_key($audits[2], ['actor' => 1]))->toEqual(['previousStatus' => 'CONCEPTS_READY', 'nextStatus' => 'CANCELLED', 'reason' => 'Refund agreed', 'source' => 'constrained_admin_exception']);
});

it('refuses disallowed transitions with 409 INVALID_HOLD_RESUME and audits nothing', function (string $from, string $target) {
    stAdmin();
    $p = stProject($from);
    stPost($p->id, ['status' => $target, 'reason' => 'Why'])->assertStatus(409)
        ->assertExactJson(['error' => ['message' => 'Recorded phase cannot safely be restored; refresh and review domain evidence', 'code' => 'INVALID_HOLD_RESUME']]);
    expect(stStatus($p))->toBe($from)->and(stAudits($p))->toBe([]);
})->with([
    'resume when not on hold' => ['CONCEPTS_READY', 'RESUME'],
    'hold twice' => ['ON_HOLD', 'ON_HOLD'],
    'hold a cancelled project' => ['CANCELLED', 'ON_HOLD'],
    'cancel a delivered project' => ['DELIVERED', 'CANCELLED'],
    'resume a cancelled project' => ['CANCELLED', 'RESUME'],
]);

it('refuses a resume whose hold is stale, missing, not a hold, or whose evidence is gone', function (Closure $spoil) {
    stAdmin();
    $p = stProject();
    stPost($p->id, ['status' => 'ON_HOLD', 'reason' => 'Pause'])->assertOk();
    $spoil($p);
    stPost($p->id, ['status' => 'RESUME', 'reason' => 'Back'])->assertStatus(409)->assertJsonPath('error.code', 'INVALID_HOLD_RESUME');
    expect(stStatus($p))->toBe('ON_HOLD');
})->with([
    'the project changed after the hold' => [fn (Project $p) => DB::table('projects')->where('id', $p->id)->update(['updated_at' => now()->addSecond()])],
    'no hold audit' => [fn (Project $p) => DB::table('audit_events')->where('project_id', $p->id)->delete()],
    'latest state change is not a hold' => [fn (Project $p) => DB::table('audit_events')->insert(['id' => fake()->uuid(), 'project_id' => $p->id, 'type' => 'state_changed',
        'payload' => json_encode(['previousStatus' => 'IN_DESIGN', 'nextStatus' => 'CONCEPTS_READY']), 'created_at' => now()->addMinute()])],
    'recorded phase may not go on hold' => [fn (Project $p) => DB::table('audit_events')->where('project_id', $p->id)
        ->update(['payload' => DB::raw("jsonb_set(payload, '{previousStatus}', '\"REFUNDED\"')")])],
    'no visible concept' => [fn (Project $p) => DB::table('concepts')->where('project_id', $p->id)->update(['status' => 'deleted'])],
    'no brief' => [fn (Project $p) => DB::table('project_briefs')->where('project_id', $p->id)->delete()],
]);

it('resumes a legacy hold without heldVersion', function () {
    stAdmin();
    $p = stProject('ON_HOLD');
    DB::table('audit_events')->insert(['id' => fake()->uuid(), 'project_id' => $p->id, 'type' => 'state_changed',
        'payload' => json_encode(['previousStatus' => 'CONCEPTS_READY', 'nextStatus' => 'ON_HOLD', 'reason' => 'old'])]);
    stPost($p->id, ['status' => 'RESUME', 'reason' => 'Back'])->assertOk()->assertJsonPath('project.status', 'CONCEPTS_READY');
});

it('revalidates the evidence of later phases', function (string $phase, Closure $evidence, bool $ok) {
    stAdmin();
    $p = stProject('ON_HOLD');
    $evidence($p);
    DB::table('audit_events')->insert(['id' => fake()->uuid(), 'project_id' => $p->id, 'type' => 'state_changed',
        'payload' => json_encode(['previousStatus' => $phase, 'nextStatus' => 'ON_HOLD', 'reason' => 'old'])]);
    stPost($p->id, ['status' => 'RESUME', 'reason' => 'Back'])->assertStatus($ok ? 200 : 409);
    expect(stStatus($p))->toBe($ok ? $phase : 'ON_HOLD');
})->with([
    'revisions without a pending request' => ['REVISIONS_IN_PROGRESS', fn () => null, false],
    'revisions with a pending request' => ['REVISIONS_IN_PROGRESS', fn (Project $p) => DB::table('revision_requests')->insert(['id' => fake()->uuid(), 'project_id' => $p->id,
        'status' => 'requested', 'requested_by' => Profile::factory()->create()->id, 'body' => 'x', 'created_at' => now(), 'updated_at' => now()]), true],
    'approval without an approved concept' => ['AWAITING_APPROVAL', fn () => null, false],
    'approval with an approved concept' => ['AWAITING_APPROVAL', fn (Project $p) => Concept::factory()->status('approved')->create(['project_id' => $p->id, 'number' => 2]), true],
    'final files without a final zip' => ['FINAL_FILES_READY', fn (Project $p) => Concept::factory()->status('approved')->create(['project_id' => $p->id, 'number' => 2]), false],
    'final files with a final zip' => ['FINAL_FILES_READY', function (Project $p) {
        Concept::factory()->status('approved')->create(['project_id' => $p->id, 'number' => 2]);
        FileAsset::factory()->create(['project_id' => $p->id, 'kind' => 'final_zip', 'bucket' => 'finals']);
    }, true],
]);

it('validates the body in Next order with its messages and next steps', function (mixed $body, int $status, string $code, string $message, string $nextStep) {
    stAdmin();
    $p = stProject();
    stPost($p->id, $body)->assertStatus($status)->assertExactJson(['error' => ['message' => $message, 'code' => $code, 'details' => ['nextStep' => $nextStep]]]);
    expect(stStatus($p))->toBe('CONCEPTS_READY');
})->with([
    'no body' => [null, 400, 'MISSING_STATUS', 'Missing status', 'Provide status in request body.'],
    'blank status' => [['status' => '   ', 'reason' => 'x'], 400, 'MISSING_STATUS', 'Missing status', 'Provide status in request body.'],
    'non-string status' => [['status' => 3, 'reason' => 'x'], 400, 'MISSING_STATUS', 'Missing status', 'Provide status in request body.'],
    'domain status' => [['status' => 'DELIVERED', 'reason' => 'x'], 400, 'DOMAIN_ACTION_REQUIRED', 'Lifecycle status must be changed by its domain action',
        'Use concept publication, revision delivery, approval, final publication, or final download.'],
    'lower case' => [['status' => 'on_hold', 'reason' => 'x'], 400, 'DOMAIN_ACTION_REQUIRED', 'Lifecycle status must be changed by its domain action',
        'Use concept publication, revision delivery, approval, final publication, or final download.'],
    'domain check before reason' => [['status' => 'REFUNDED'], 400, 'DOMAIN_ACTION_REQUIRED', 'Lifecycle status must be changed by its domain action',
        'Use concept publication, revision delivery, approval, final publication, or final download.'],
    'no reason' => [['status' => 'ON_HOLD'], 400, 'REASON_REQUIRED', 'A reason is required', 'Provide a specific operational reason.'],
    'blank reason' => [['status' => 'ON_HOLD', 'reason' => " \n "], 400, 'REASON_REQUIRED', 'A reason is required', 'Provide a specific operational reason.'],
    'reason over 500' => [['status' => 'ON_HOLD', 'reason' => str_repeat('a', 501)], 400, 'REASON_REQUIRED', 'A reason is required', 'Provide a specific operational reason.'],
    'reason over 500 UTF-16 units' => [['status' => 'ON_HOLD', 'reason' => str_repeat('😀', 251)], 400, 'REASON_REQUIRED', 'A reason is required', 'Provide a specific operational reason.'],
]);

it('accepts a 500-unit reason after trimming', function () {
    stAdmin();
    $p = stProject();
    stPost($p->id, ['status' => 'ON_HOLD', 'reason' => '  '.str_repeat('😀', 250).'  '])->assertOk();
});

it('answers 404 PROJECT_NOT_FOUND after the body checks', function (string $id) {
    stAdmin();
    stPost($id, ['status' => 'ON_HOLD', 'reason' => 'x'])->assertNotFound()
        ->assertExactJson(['error' => ['message' => 'Project not found', 'code' => 'PROJECT_NOT_FOUND', 'details' => ['nextStep' => 'Check the project link.']]]);
    stPost($id, ['status' => 'DELIVERED', 'reason' => 'x'])->assertStatus(400);
})->with(['not a uuid' => ['nope'], 'unknown uuid' => ['00000000-0000-4000-8000-000000000000']]);

it('checks the origin first, then sign-in, then admin', function () {
    $p = stProject();
    $this->withHeaders(['Origin' => 'https://evil.example'])->postJson("/api/admin/projects/{$p->id}/status", [])->assertForbidden()->assertJsonPath('error.code', 'INVALID_ORIGIN');
    $this->withHeaders(['Origin' => 'https://portal.example.test'])->postJson("/api/admin/projects/{$p->id}/status", ['status' => 'ON_HOLD', 'reason' => 'x'])
        ->assertUnauthorized()->assertJsonPath('error.code', 'UNAUTHORIZED');
    stSignIn(User::findOrFail(Profile::factory()->create()->id));
    stPost($p->id, ['status' => 'ON_HOLD', 'reason' => 'x'])->assertForbidden()->assertJsonPath('error.code', 'FORBIDDEN');
    expect(stStatus($p))->toBe('CONCEPTS_READY')->and(stAudits($p))->toBe([]);
});

it('sends no mail or notification and adds no message on a status change', function () {
    Mail::fake();
    Notification::fake();
    stAdmin();
    $p = stProject();
    $messages = DB::table('messages')->where('project_id', $p->id)->count();
    stPost($p->id, ['status' => 'ON_HOLD', 'reason' => 'Pause'])->assertOk();
    stPost($p->id, ['status' => 'CANCELLED', 'reason' => 'Done'])->assertOk();
    Mail::assertNothingSent();
    Mail::assertNothingQueued();
    Notification::assertNothingSent();
    expect(DB::table('messages')->where('project_id', $p->id)->count())->toBe($messages);
});
