<?php

use App\Models\Concept;
use App\Models\Profile;
use App\Models\Project;
use App\Support\DatabaseRoles;
use Illuminate\Support\Facades\DB;
use Tests\Support\RaceChildren;
use Tests\Support\TruncatesDatabaseAsOwner;

// Story 7.3 (D-03, X-07): parallel admin status changes on one project are serialised: a change that is no longer
// legal is refused (409 INVALID_HOLD_RESUME, STATUS_CHANGE_CONFLICT or LIFECYCLE_CONFLICT) and only real changes are audited.
uses(TruncatesDatabaseAsOwner::class);

afterEach(function () {
    DB::disconnect(DatabaseRoles::RUNTIME);
    DB::disconnect(DatabaseRoles::MIGRATE);
});

it('serialises a parallel hold and cancel: each winner bumps the version once and is audited once', function () {
    $project = Project::factory()->create(['status' => 'CONCEPTS_READY']);
    Concept::factory()->status('published')->create(['project_id' => $project->id, 'number' => 1]);
    $admin = Profile::factory()->admin()->create();

    $children = RaceChildren::runMixed([
        ['status', [$project->id, $admin->id, 'ON_HOLD', 'Pause']],
        ['status', [$project->id, $admin->id, 'CANCELLED', 'Stop']],
    ]);

    // Hold then cancel is a legal sequence (ON_HOLD -> CANCELLED), cancel then hold is not (CANCELLED is terminal).
    $won = array_values(array_filter($children, fn (array $c) => $c['won']));
    $lost = array_values(array_filter($children, fn (array $c) => ! $c['won']));
    $status = DB::table('projects')->where('id', $project->id)->value('status');
    expect($won)->not->toBeEmpty()
        ->and((int) DB::table('projects')->where('id', $project->id)->value('version'))->toBe(count($won))
        ->and(DB::table('audit_events')->where('project_id', $project->id)->where('type', 'state_changed')->count())->toBe(count($won));
    if (count($won) === 2) {
        expect($status)->toBe('CANCELLED');
    } else {
        expect($lost[0]['code'])->toBeIn(['INVALID_HOLD_RESUME', 'STATUS_CHANGE_CONFLICT', 'LIFECYCLE_CONFLICT'])
            ->and($status)->toBeIn(['ON_HOLD', 'CANCELLED']);
    }
})->group('pg-race');

it('lets exactly one of two parallel cancels win', function () {
    $project = Project::factory()->create(['status' => 'CONCEPTS_READY']);
    $admin = Profile::factory()->admin()->create();

    $children = RaceChildren::runMixed([
        ['status', [$project->id, $admin->id, 'CANCELLED', 'First']],
        ['status', [$project->id, $admin->id, 'CANCELLED', 'Second']],
    ]);

    expect(array_filter($children, fn (array $c) => $c['won']))->toHaveCount(1)
        ->and(DB::table('projects')->where('id', $project->id)->value('status'))->toBe('CANCELLED')
        ->and((int) DB::table('projects')->where('id', $project->id)->value('version'))->toBe(1)
        ->and(DB::table('audit_events')->where('project_id', $project->id)->where('type', 'state_changed')->count())->toBe(1);
})->group('pg-race');

it('lets exactly one of two parallel holds win', function () {
    $project = Project::factory()->create(['status' => 'CONCEPTS_READY']);
    $admin = Profile::factory()->admin()->create();

    $children = RaceChildren::runMixed([
        ['status', [$project->id, $admin->id, 'ON_HOLD', 'First']],
        ['status', [$project->id, $admin->id, 'ON_HOLD', 'Second']],
    ]);

    expect(array_filter($children, fn (array $c) => $c['won']))->toHaveCount(1)
        ->and(DB::table('projects')->where('id', $project->id)->value('status'))->toBe('ON_HOLD')
        ->and((int) DB::table('projects')->where('id', $project->id)->value('version'))->toBe(1)
        ->and(DB::table('audit_events')->where('project_id', $project->id)->where('type', 'state_changed')->count())->toBe(1);
})->group('pg-race');
