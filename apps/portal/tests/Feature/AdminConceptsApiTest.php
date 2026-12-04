<?php

use App\Actions\Concepts\UploadConcept;
use App\Exceptions\ApiException;
use App\Models\ClientMembership;
use App\Models\Concept;
use App\Models\Profile;
use App\Models\Project;
use App\Models\ProjectEntitlement;
use App\Support\Audit;
use App\Support\Storage\PrivateStorage;
use Aws\CommandInterface;
use Aws\Exception\AwsException;
use Aws\Result;
use Aws\S3\S3Client;
use GuzzleHttp\Promise\Create;
use Illuminate\Database\Events\TransactionCommitted;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Support\MailFixtures;
use Tests\Support\SessionRows;
use Tests\Support\StorageTestClient as T;
use Tests\Support\TruncatesDatabaseAsOwner;

uses(TruncatesDatabaseAsOwner::class);

// Story 7.5a (D-05 upload, D-10, X-13, X-19, FR39): GET and POST /api/admin/projects/{id}/concepts. Compared with the
// Next route `api/admin/projects/[id]/concepts/route.ts` and its `route.test.ts` (validation order, codes and messages,
// replay, mismatch, recovery); the Next test mocks Prisma, so the receipt, entitlement, audit and N-04 checks are ours.
// Storage is a mock S3 client (no network): each put/delete is recorded in $GLOBALS['acStorage'].

beforeEach(function () {
    config(['session.driver' => 'database', 'queue.default' => 'database', 'mail.default' => 'array', 'mail.from.address' => 'from@example.test',
        'portal.public_site_url' => 'https://portal.example.test']);
    $GLOBALS['acStorage'] = [];
    $GLOBALS['acDeleteFails'] = false;
    unset($GLOBALS['acOnPut']);
    app()->instance(PrivateStorage::class, new PrivateStorage(new S3Client(T::options(function (CommandInterface $cmd) {
        $GLOBALS['acStorage'][] = [$cmd->getName(), $cmd['Key'] ?? null];
        if ($cmd->getName() === 'PutObject' && isset($GLOBALS['acOnPut'])) {
            ($GLOBALS['acOnPut'])();
        }
        if ($cmd->getName() === 'DeleteObject' && $GLOBALS['acDeleteFails']) {
            return Create::rejectionFor(new AwsException('denied', $cmd, ['code' => 'AccessDenied']));
        }

        return Create::promiseFor(new Result([]));
    })), 'concepts-bkt', 'finals-bkt'));
    test()->withHeaders(['Origin' => 'https://portal.example.test']);
});

afterEach(fn () => DB::disconnect());

function acSignIn($user): void
{
    $sid = substr(hash('sha256', $user->id.microtime()), 0, 40);
    SessionRows::insert($sid, $user->id, time(), time(), true);
    test()->flushSession();
    test()->withCredentials()->withCookie(config('session.cookie'), $sid);
}

function acPng(): string
{
    $chunk = fn (string $type, string $data) => pack('N', strlen($data)).$type.$data.pack('N', crc32($type.$data));

    return "\x89PNG\r\n\x1a\n".$chunk('IHDR', pack('NN', 1, 1)."\x08\x06\x00\x00\x00").$chunk('IDAT', (string) gzcompress("\x00\xff\x00\x00\xff")).$chunk('IEND', '');
}

function acFile(string $bytes = '', string $name = 'mark.png', string $mime = 'image/png'): UploadedFile
{
    $path = tempnam(sys_get_temp_dir(), 'ac-');
    file_put_contents($path, $bytes === '' ? acPng() : $bytes);

    return new UploadedFile($path, $name, $mime, null, true);
}

/** @return array{0: Project, 1: Profile} an IN_DESIGN project with a concepts entitlement and a client member, plus a signed-in admin */
function acProject(string $status = 'IN_DESIGN', ?int $limit = 3, int $consumed = 0): array
{
    $project = Project::factory()->create(['status' => $status]);
    ProjectEntitlement::create(['project_id' => $project->id, 'key' => 'concepts', 'limit_int' => $limit, 'consumed_int' => $consumed, 'reserved_int' => 0]);
    ClientMembership::factory()->create(['client_id' => $project->client_id, 'role' => 'owner']);
    $admin = Profile::factory()->admin()->create();
    acSignIn($admin->user);

    return [$project, $admin];
}

function acKey(): string
{
    return (string) Str::uuid();
}

function acPost(Project|string $project, array $data)
{
    $id = $project instanceof Project ? $project->id : $project;

    return test()->post("/api/admin/projects/{$id}/concepts", $data, ['Accept' => 'application/json']);
}

it('validates in Next\'s order: FILE_REQUIRED, REQUEST_KEY_REQUIRED, then the image checks', function () {
    [$project] = acProject();
    expect(acPost($project, ['requestKey' => acKey()])->assertStatus(400)->json('error'))->toMatchArray(['code' => 'FILE_REQUIRED', 'message' => 'Image file is required']);
    expect(acPost($project, ['file' => acFile(), 'requestKey' => 'not-a-uuid'])->assertStatus(400)->json('error.code'))->toBe('REQUEST_KEY_REQUIRED');
    expect(acPost($project, ['file' => acFile(), 'requestKey' => '00000000-0000-1000-8000-000000000000'])->json('error.code'))->toBe('REQUEST_KEY_REQUIRED');
    expect(acPost($project, ['file' => acFile('%PDF-1.4', 'a.pdf', 'application/pdf'), 'requestKey' => acKey()])->assertStatus(400)->json('error.code'))->toBe('INVALID_FILE_TYPE');
    expect(acPost($project, ['file' => acFile('not a png at all', 'a.png'), 'requestKey' => acKey()])->assertStatus(400)->json('error.code'))->toBe('FILE_SIGNATURE_MISMATCH');
    expect(DB::table('concepts')->count())->toBe(0)->and($GLOBALS['acStorage'])->toBe([]);
});

it('refuses an unknown project (404), a wrong phase (409) and a missing or exhausted entitlement (400), storing nothing', function () {
    [$project] = acProject('AWAITING_APPROVAL');
    expect(acPost('00000000-0000-4000-8000-00000000dead', ['file' => acFile(), 'requestKey' => acKey()])->assertStatus(404)->json('error.code'))->toBe('PROJECT_NOT_FOUND');
    expect(acPost($project, ['file' => acFile(), 'requestKey' => acKey()])->assertStatus(409)->json('error'))
        ->toMatchArray(['code' => 'INVALID_PROJECT_STATUS_TRANSITION', 'message' => 'Project state does not allow publication']);
    [$full] = acProject('IN_DESIGN', 2, 2);
    expect(acPost($full, ['file' => acFile(), 'requestKey' => acKey()])->assertStatus(400)->json('error'))
        ->toMatchArray(['code' => 'CONCEPT_ENTITLEMENT_EXHAUSTED', 'message' => 'Concept entitlement exhausted', 'details' => ['nextStep' => 'Set an appropriate concept entitlement with an audited override before publishing.']]);
    $none = Project::factory()->create(['status' => 'BRIEF_SUBMITTED']);
    expect(acPost($none, ['file' => acFile(), 'requestKey' => acKey()])->assertStatus(400)->json('error'))
        ->toMatchArray(['code' => 'CONCEPTS_ENTITLEMENT_MISSING', 'message' => 'Concept entitlement not configured']);
    expect(DB::table('concepts')->count())->toBe(0)->and($GLOBALS['acStorage'])->toBe([]);
});

it('publishes a new concept at once: CONCEPTS_READY, entitlement consumed, file asset, audits, receipt, N-04 once', function () {
    [$project, $admin] = acProject();
    Concept::factory()->status('draft')->create(['project_id' => $project->id, 'number' => 1]);
    $res = acPost($project, ['file' => acFile(), 'requestKey' => acKey(), 'notes' => '  First round  '])->assertOk()->json();
    expect(array_keys($res))->toBe(['ok', 'concept', 'projectStatus'])
        ->and($res['concept'])->toMatchArray(['number' => 2, 'status' => 'published', 'notes' => 'First round'])
        ->and($res['projectStatus'])->toBe('CONCEPTS_READY');
    $id = $res['concept']['id'];
    $asset = DB::table('file_assets')->where('path', 'like', "{$project->id}/{$id}/%")->sole();
    expect($asset->kind)->toBe('concept')->and($asset->path)->toMatch("#^{$project->id}/{$id}/v1\\.[0-9a-f-]{36}\\.png$#")
        ->and($GLOBALS['acStorage'])->toBe([['PutObject', $asset->path]])
        ->and(DB::table('projects')->where('id', $project->id)->value('status'))->toBe('CONCEPTS_READY')
        ->and((int) DB::table('project_entitlements')->where('project_id', $project->id)->value('consumed_int'))->toBe(1);
    foreach (['entitlement_consumed', 'state_changed', 'concept_uploaded', 'concept_upload_request', 'email_sent:client_concept_ready:'.$id] as $type) {
        expect(DB::table('audit_events')->where('project_id', $project->id)->where('type', $type)->count())->toBe(1, $type);
    }
    expect(DB::table('audit_events')->where('type', 'concept_upload_request')->value('actor_id'))->toBe($admin->id)
        ->and(DB::table('messages')->where('project_id', $project->id)->value('body'))->toBe('Concept 2 is ready for review.')
        ->and(MailFixtures::jobs())->toBe(1);
});

it('a second upload while CONCEPTS_READY keeps the state and takes the next number', function () {
    [$project] = acProject('CONCEPTS_READY');
    Concept::factory()->status('published')->create(['project_id' => $project->id, 'number' => 1]);
    $res = acPost($project, ['file' => acFile(), 'requestKey' => acKey()])->assertOk()->json();
    expect($res['concept']['number'])->toBe(2)->and($res['projectStatus'])->toBe('CONCEPTS_READY')
        ->and(DB::table('audit_events')->where('type', 'state_changed')->count())->toBe(0);
});

it('replays a requestKey with the stored result and no new side effects; different content is 409 REQUEST_KEY_MISMATCH', function () {
    [$project] = acProject();
    $key = acKey();
    $first = acPost($project, ['file' => acFile(), 'requestKey' => $key, 'notes' => 'n'])->assertOk()->json();
    $again = acPost($project, ['file' => acFile(), 'requestKey' => $key, 'notes' => 'n'])->assertOk()->json();
    expect($again)->toEqual([...$first, 'replayed' => true])
        ->and(DB::table('concepts')->count())->toBe(1)->and(MailFixtures::jobs())->toBe(1)->and($GLOBALS['acStorage'])->toHaveCount(1)
        ->and((int) DB::table('project_entitlements')->value('consumed_int'))->toBe(1);
    expect(acPost($project, ['file' => acFile(), 'requestKey' => $key, 'notes' => 'other'])->assertStatus(409)->json('error'))
        ->toMatchArray(['code' => 'REQUEST_KEY_MISMATCH', 'message' => 'Request key was already used for different upload content/action']);
    expect(DB::table('concepts')->count())->toBe(1);
});

it('a same-key race loser (receipt appears before its transaction) replays: one concept, one N-04, its own object deleted', function () {
    [$project, $admin] = acProject();
    $key = acKey();
    $bytes = acPng();
    $tmp = tempnam(sys_get_temp_dir(), 'acr');
    file_put_contents($tmp, $bytes);
    // The winner commits between the loser's early receipt check and its lock: seeded when the loser's object is stored.
    $GLOBALS['acOnPut'] = function () use ($project, $admin, $key, $tmp) {
        $concept = Concept::factory()->status('published')->create(['project_id' => $project->id, 'number' => 1]);
        $digest = UploadConcept::digest([$project->id, 'concept', null, null, null, null, 'image/png'], $tmp);
        Audit::record('concept_upload_request', $project->id, $admin->id, ['requestKey' => $key, 'digest' => $digest,
            'result' => ['concept' => ['id' => $concept->id, 'number' => 1, 'status' => 'published', 'notes' => null], 'projectStatus' => 'CONCEPTS_READY']]);
        unset($GLOBALS['acOnPut']);
    };
    $res = acPost($project, ['file' => acFile($bytes), 'requestKey' => $key])->assertOk()->json();
    @unlink($tmp);
    expect($res['replayed'] ?? null)->toBeTrue()->and($res['concept']['number'])->toBe(1)
        ->and(DB::table('concepts')->count())->toBe(1)->and(MailFixtures::jobs())->toBe(0)
        ->and(DB::table('audit_events')->where('type', 'like', 'email_sent:%')->count())->toBe(0)
        ->and(array_column($GLOBALS['acStorage'], 0))->toBe(['PutObject', 'DeleteObject'])
        ->and((int) DB::table('project_entitlements')->value('consumed_int'))->toBe(0);
});

it('recovers a commit whose answer failed: the receipt is read back and returned as recovered', function () {
    [$project] = acProject();
    $thrown = false;
    Event::listen(TransactionCommitted::class, function () use (&$thrown) {
        if (! $thrown && DB::table('audit_events')->where('type', 'concept_upload_request')->exists()) {
            $thrown = true;
            throw new RuntimeException('connection lost after COMMIT');
        }
    });
    $res = acPost($project, ['file' => acFile(), 'requestKey' => acKey()])->assertOk()->json();
    expect($thrown)->toBeTrue()->and($res['recovered'] ?? null)->toBeTrue()->and($res['concept']['number'])->toBe(1)
        ->and(DB::table('concepts')->count())->toBe(1)->and($GLOBALS['acStorage'])->toHaveCount(1);
});

it('an ambiguous failure without a receipt is 409 CONCEPT_PUBLICATION_UNCONFIRMED and keeps the object', function () {
    [$project] = acProject();
    Concept::creating(fn () => throw new RuntimeException('socket closed'));
    $res = acPost($project, ['file' => acFile(), 'requestKey' => $key = acKey()])->assertStatus(409)->json('error');
    expect($res['code'])->toBe('CONCEPT_PUBLICATION_UNCONFIRMED')->and($res['message'])->toBe('Publication outcome is unconfirmed; retry with the same requestKey')
        ->and($res['details']['requestKey'])->toBe($key)->and($res['details']['uploadedObjectRetained'])->toBeTrue()
        ->and($GLOBALS['acStorage'])->toHaveCount(1)->and(DB::table('concepts')->count())->toBe(0)->and(MailFixtures::jobs())->toBe(0);
});

it('an explicit abort inside the transaction deletes the new object; a failed delete is 500 CONCEPT_UPLOAD_CLEANUP_FAILED', function () {
    [$project] = acProject();
    Concept::creating(fn () => throw new ApiException('Concept entitlement exhausted', 400, 'CONCEPT_ENTITLEMENT_EXHAUSTED'));
    expect(acPost($project, ['file' => acFile(), 'requestKey' => acKey()])->assertStatus(400)->json('error.code'))->toBe('CONCEPT_ENTITLEMENT_EXHAUSTED')
        ->and(array_column($GLOBALS['acStorage'], 0))->toBe(['PutObject', 'DeleteObject'])
        ->and($GLOBALS['acStorage'][1][1])->toBe($GLOBALS['acStorage'][0][1]);
    $GLOBALS['acDeleteFails'] = true;
    $res = acPost($project, ['file' => acFile(), 'requestKey' => acKey()])->assertStatus(500)->json('error');
    expect($res['code'])->toBe('CONCEPT_UPLOAD_CLEANUP_FAILED')->and($res['details']['uploadedObjectRetained'])->toBeTrue();
});

it('lists every concept with its version and pending feedback; an unknown project is an empty list', function () {
    [$project] = acProject('CONCEPTS_READY');
    acPost($project, ['file' => acFile(), 'requestKey' => acKey()])->assertOk();
    Concept::factory()->status('archived')->create(['project_id' => $project->id, 'number' => 2]);
    $body = $this->getJson("/api/admin/projects/{$project->id}/concepts")->assertOk()->json();
    expect(array_keys($body))->toBe(['concepts', 'projectStatus', 'conceptlessPendingRevisionCount', 'pendingRevisionRequests'])
        ->and(array_column($body['concepts'], 'number'))->toBe([1, 2])
        ->and(array_column($body['concepts'], 'status'))->toBe(['published', 'archived'])
        ->and($body['concepts'][0]['revisionVersion'])->toBe(1)
        ->and($body['concepts'][0]['imageUrl'])->toStartWith('https://')
        ->and($body['projectStatus'])->toBe('CONCEPTS_READY');
    expect($this->getJson('/api/admin/projects/00000000-0000-4000-8000-00000000dead/concepts')->assertOk()->json())
        ->toBe(['concepts' => [], 'projectStatus' => null, 'conceptlessPendingRevisionCount' => 0, 'pendingRevisionRequests' => []]);
});

it('is admin only: a client gets 403 on GET and POST', function () {
    $project = Project::factory()->create(['status' => 'IN_DESIGN']);
    acSignIn(ClientMembership::factory()->create(['client_id' => $project->client_id, 'role' => 'owner'])->profile->user);
    $this->getJson("/api/admin/projects/{$project->id}/concepts")->assertForbidden();
    acPost($project, ['file' => acFile(), 'requestKey' => acKey()])->assertForbidden();
    expect($GLOBALS['acStorage'])->toBe([]);
});

it('renders the Concepts manager page for an admin, titled by brand; 404 for an unknown or malformed id', function () {
    [$project] = acProject();
    $this->get("/admin/projects/{$project->id}/concepts")->assertOk()->assertInertia(fn (Assert $page) => $page->component('Admin/Concepts')
        ->where('projectId', $project->id)->where('title', 'Project #'.substr($project->id, 0, 8))->has('user.name')->missing('concepts'));
    $this->get('/admin/projects/00000000-0000-4000-8000-0000000000ff/concepts')->assertNotFound();
    $this->get('/admin/projects/nope/concepts')->assertNotFound();
});

it('forbids the Concepts manager page to a client and redirects a signed-out visitor', function () {
    $project = Project::factory()->create(['status' => 'IN_DESIGN']);
    $this->get("/admin/projects/{$project->id}/concepts")->assertRedirect();
    acSignIn(ClientMembership::factory()->create(['client_id' => $project->client_id, 'role' => 'owner'])->profile->user);
    $this->get("/admin/projects/{$project->id}/concepts")->assertForbidden();
});
