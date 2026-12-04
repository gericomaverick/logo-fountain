<?php

use App\Models\ClientMembership;
use App\Models\Profile;
use App\Models\Project;
use App\Models\ProjectEntitlement;
use App\Support\DatabaseRoles;
use Illuminate\Support\Facades\DB;
use Tests\Support\RaceChildren;
use Tests\Support\TruncatesDatabaseAsOwner;

// Story 7.5a (X-13, X-19, D-05): parallel admin concept uploads through UploadConcept, each in its own process and PG
// connection. Same requestKey: one concept, one N-04, one receipt. Different keys against one remaining concept: one wins,
// the other is refused CONCEPT_ENTITLEMENT_EXHAUSTED and the entitlement is never over-consumed.
uses(TruncatesDatabaseAsOwner::class);

afterEach(function () {
    DB::disconnect(DatabaseRoles::RUNTIME);
    DB::disconnect(DatabaseRoles::MIGRATE);
});

/** @return array{0: Project, 1: string, 2: string} the project, an admin id and a PNG path the children can read */
function curSetup(?int $limit): array
{
    $project = Project::factory()->create(['status' => 'IN_DESIGN']);
    ProjectEntitlement::create(['project_id' => $project->id, 'key' => 'concepts', 'limit_int' => $limit, 'consumed_int' => 0, 'reserved_int' => 0]);
    ClientMembership::factory()->create(['client_id' => $project->client_id, 'role' => 'owner']);
    $chunk = fn (string $type, string $data) => pack('N', strlen($data)).$type.$data.pack('N', crc32($type.$data));
    $path = tempnam(sys_get_temp_dir(), 'cur-');
    file_put_contents($path, "\x89PNG\r\n\x1a\n".$chunk('IHDR', pack('NN', 1, 1)."\x08\x06\x00\x00\x00").$chunk('IEND', ''));

    return [$project, Profile::factory()->admin()->create()->id, $path];
}

$env = ['POSTMARK_FROM' => 'from@example.test'];

it('lets one of two parallel uploads with the same requestKey publish; the other replays it', function () use ($env) {
    [$project, $admin, $path] = curSetup(3);
    $key = (string) Str::uuid();
    $children = RaceChildren::runMixed([['concept-upload', [$project->id, $admin, $key, $path, 'n']], ['concept-upload', [$project->id, $admin, $key, $path, 'n']]], $env);

    expect(array_column($children, 'number'))->toBe([1, 1])
        ->and(DB::table('concepts')->where('project_id', $project->id)->count())->toBe(1)
        ->and((int) DB::table('project_entitlements')->where('project_id', $project->id)->value('consumed_int'))->toBe(1)
        ->and(DB::table('audit_events')->where('type', 'concept_upload_request')->count())->toBe(1)
        ->and(DB::table('audit_events')->where('type', 'like', 'email_sent:client_concept_ready:%')->count())->toBe(1);
})->group('pg-race');

it('lets exactly one of two different uploads take the last concept; the other is CONCEPT_ENTITLEMENT_EXHAUSTED', function () use ($env) {
    [$project, $admin, $path] = curSetup(1);
    $children = RaceChildren::runMixed([
        ['concept-upload', [$project->id, $admin, (string) Str::uuid(), $path, 'a']],
        ['concept-upload', [$project->id, $admin, (string) Str::uuid(), $path, 'b']],
    ], $env);

    $won = array_values(array_filter($children, fn (array $c) => $c['won']));
    $lost = array_values(array_filter($children, fn (array $c) => ! $c['won']));
    expect($won)->toHaveCount(1)->and($lost)->toHaveCount(1)
        ->and($lost[0]['code'])->toBe('CONCEPT_ENTITLEMENT_EXHAUSTED')
        ->and(DB::table('concepts')->where('project_id', $project->id)->count())->toBe(1)
        ->and((int) DB::table('project_entitlements')->where('project_id', $project->id)->value('consumed_int'))->toBe(1)
        ->and(DB::table('projects')->where('id', $project->id)->value('status'))->toBe('CONCEPTS_READY');
})->group('pg-race');

it('numbers two parallel different uploads 1 and 2 when the entitlement allows both', function () use ($env) {
    [$project, $admin, $path] = curSetup(null);
    $children = RaceChildren::runMixed([
        ['concept-upload', [$project->id, $admin, (string) Str::uuid(), $path, 'a']],
        ['concept-upload', [$project->id, $admin, (string) Str::uuid(), $path, 'b']],
    ], $env);
    $numbers = array_column($children, 'number');
    sort($numbers);
    expect($numbers)->toBe([1, 2])
        ->and(DB::table('concepts')->where('project_id', $project->id)->orderBy('number')->pluck('number')->all())->toBe([1, 2])
        ->and(DB::table('audit_events')->where('type', 'like', 'email_sent:client_concept_ready:%')->count())->toBe(2);
})->group('pg-race');
