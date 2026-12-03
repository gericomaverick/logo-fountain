# Story 7.3: Status actions: hold, cancel, resume (D-03, FR37, X-07)

Status: review. The endpoint, the workspace Actions panel and the parity page object are built. On Laravel, 4 of the 10 D-03 parity tests pass. The other 6 stop at the admin audit read (`GET /api/admin/projects/{id}/audit`, or `openProject("audit")` in J13), which story 7.10 builds. Not Verified until 7.10 lands and those 6 are re-run.

## Inventory scope
D-03 (`01-feature-inventory.md:88`), X-07 (hold/resume rules in the state machine), FR37. Gate: `@admin&@api` (status) and `@state&@ui`.

## Next.js source read
`apps/web/src/app/api/admin/projects/[id]/status/route.ts` (+ `route.test.ts`, 6 cases), `lib/project-state-machine.ts`, `admin/projects/[id]/page.tsx:348-374` (the only Next control is "Resume recorded phase", with a `window.prompt` reason). Brownfield `api-admin.md` 19-30.

## Laravel implementation
- `app/Actions/Admin/ChangeProjectStatus.php`: `Db::serializable` (lock or statement timeout → 409 `LIFECYCLE_CONFLICT`), `lockForUpdate` on the project row, RESUME target from the latest `state_changed` audit (it must be the hold, and `heldVersion` must equal the row's `updated_at` when present) plus the domain evidence for that phase. The transition goes through `ProjectTransitions::apply` (refusal → 409 `INVALID_HOLD_RESUME`), the write through `Db::guardedProjectUpdate` (→ 409 `STATUS_CHANGE_CONFLICT`), and the audit through `Audit::record('state_changed', …)` with `previousStatus/nextStatus/reason/source` (+ `heldVersion` on a hold).
- `app/Http/Controllers/Api/Admin/ProjectStatusController.php`, route `admin.projects.status` in `routes/admin.php` (`web`, `admin`; origin check is the global `RequireCanonicalOrigin`). Validation order and messages are Next's: MISSING_STATUS → DOMAIN_ACTION_REQUIRED → REASON_REQUIRED (1-500 UTF-16 units after trim) → 404 PROJECT_NOT_FOUND. New codes in `app/Support/ErrorCodes.php`.
- UI: the `Pages/Admin/Project.tsx` properties column has an "Actions" panel (`#status-actions`). It offers only the legal actions (`statusActions()` in `lib/admin-project.ts`: hold+cancel in flow states, hold only when DELIVERED, resume+cancel on hold, nothing when CANCELLED/REFUNDED). Each action opens a `ConfirmDialog` with a required Reason (`Field` + `Textarea`, counter, 500 max). API errors show in the dialog and the typed reason is kept. On success the poll refreshes. An on-hold notice sits above the overview content.
- Page object `tests/parity/pages/laravel/admin.ts` `changeStatus`: clicks the action in the panel; an action that isn't offered returns `done:false`.

## Deviations from Next.js
- Next's overview has only Resume (prompt). Laravel adds Hold and Cancel controls as UX §14 asks (an Actions menu with a reason). Same endpoint, same rules. No customer-visible text and no email is involved.

## Tests
- `tests/Feature/AdminProjectStatusApiTest.php` (34 cases) covers all 6 Next route cases plus validation order, the 500-unit boundary, 404 order, origin/401/403, a legacy hold without `heldVersion`, and evidence revalidation per phase.
- `tests/Concurrency/StatusRaceTest.php` (`pg-race`, 3 cases, `status` mode in `Children/race.php`). Hold ∥ cancel can both win (hold then cancel is legal); every winner bumps the version once and is audited once. Two holds and two cancels each have exactly one winner.
- `tests/js/admin-project.test.ts` (status actions, targets, reason rules, fallbacks); `tests/browser/admin-status.spec.ts` (4 tests × desktop/phone, axe on the open dialog).

## Test evidence (2026-12-03, own stack lf-epic73 on 18093; parity stack lf-parity-epic73 on 58400)
- `bin/test`: exit 0, 2326 passed (7599 assertions), 1 warning (existing SafeNextTest).
- `bin/ui-test`: exit 0, 0 failed.
- `bin/browser-test admin-status.spec.ts admin-workspace.spec.ts`: 22 passed.
- Parity on Laravel, `node scripts/laravel-stack.mjs "@state" --only "D-03"`. **Passed (4):** J13 "resuming a hold whose phase lost its evidence is refused in the workspace…"; contract "status validation: MISSING_STATUS, DOMAIN_ACTION_REQUIRED, REASON_REQUIRED, 404"; "RESUME restores a seeded hold without heldVersion"; "CANCELLED from DELIVERED is refused with 409 INVALID_HOLD_RESUME". **Failed (6), all on the 7.10 audit dependency:** J13 "the admin holds, resumes and cancels…" (`openProject(audit)` todo); contract "ON_HOLD then RESUME restores…", "RESUME needs a reason and an ON_HOLD project…", "CANCELLED is accepted from an active phase…", "RESUME revalidates the domain evidence…", "RESUME is refused when the project changed after the hold" (404 on `GET …/audit` in `_admin-helpers.ts:89`; some of them read the audit before any status call).
- Not run: the Next side, earlier gates on Laravel, the full browser suite.

## Gotchas
- jsonb reorders keys: compare audit payloads with `toEqual`, not `toBe`.
- Pest test helpers are global functions; the `ps*` prefix clashed with `ProjectSnapshotApiTest`, so this file uses `st*`.

## Docs updated
This record, `sprint-status.yaml`, inventory D-03, ledger row 21, handoff.

## Open items
- Re-run the 6 audit-dependent D-03 parity tests when story 7.10 adds `GET /api/admin/projects/{id}/audit` and the Audit screen. Then D-03 can be marked Verified.
- `Db::guardedProjectUpdate` compares `updated_at` at second resolution; two status writes within one second rely on the `version` guard, not the timestamp.
- `FLOW_STATES` in `resources/js/lib/admin-project.ts` is a client-side copy of `App\Domain\ProjectState`; the server stays the authority (409 INVALID_HOLD_RESUME). Keep the two in step.
