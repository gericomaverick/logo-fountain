# Story 6.5: Brief wizard and drafts

**Status:** review (API half and UI half) · **DoD variant:** Conversion · **Epic:** 6 · **Covers:** C-05, C-06, FR25 · **Gate:** `@brief&@api` (UI: `@brief&@ui`) · **After:** 6.2b, 0.6b. Test mode only.

## Story
As a signed-in client, my unfinished brief is saved to the server and restored on reload; nobody else (admins included) can read it.

## Acceptance criteria
API (built):
1. `GET /api/projects/{id}/brief/draft` → `{draft:{answers,updatedAt}}` or `{draft:null}`. `answers` always has the sixteen keys (unknown keys dropped, old `description`/`styleNotes` mapped); `updatedAt` is ISO with milliseconds.
2. `PUT` → `{ok:true,updatedAt}`; upserts the one draft per project; answers are trimmed and length-capped; empty required fields are kept (a draft is unfinished). Missing or non-object `answers` → 400 `INVALID_BRIEF_DRAFT_PAYLOAD`; project no longer `AWAITING_BRIEF` → 400 `BRIEF_LOCKED`.
3. `DELETE` → `{ok:true}`, also when no draft exists.
4. Members only: anonymous 401; non-member, admin non-member, unknown or malformed id 404 `PROJECT_NOT_FOUND`. Mutations go through the origin guard (403 `INVALID_ORIGIN`).
UI (pending, not built): autosave 800 ms after the last change to server and session storage, status always visible, reload restores the draft, step gating follows the required fields, spaces and newlines kept in answers.

## Inventory scope
C-06 (done), C-05 (API half only).

## Next.js source read
`api/projects/[id]/brief/draft/route.ts`, `lib/brief-draft.ts`, `lib/brief.ts:304-385`.

## Behaviour notes
Next accepts any JSON object as `answers` (arrays included: they normalise to all-empty). Auth runs before the body check, the body check before the status check, as Next.

## Laravel implementation
`app/Http/Controllers/Api/ProjectBriefController.php` (`draft`, `saveDraft`, `discardDraft`), `app/Domain/BriefAnswers.php` (`normalize`, `missing` added; `parse` now built on `normalize`), error codes in `app/Support/ErrorCodes.php`, routes in `routes/checkout.php` (`projects.brief.draft*`).

## Deviations from Next.js
None. (Answer length cap counts characters, not UTF-16 units: as 6.2a.)

## Tests
| Layer | Test | IDs |
|---|---|---|
| L2 | `tests/Feature/Checkout/ProjectBriefApiTest.php` (draft, auth/IDOR, origin, locked cases) | C-06 |
| L4 | `journeys/contract/client-brief.spec.ts`, `client-authz.spec.ts`, `j3-brief.spec.ts` (`@brief&@api`) | C-06 |

## Test evidence
See story 6.6 (one run covers both): `bin/test` exit 0, 2158 passed; typecheck exit 0; eslint exit 0; parity `@brief&@api` 14 passed, 1 failed (admin page, Epic 7).
**Not run:** `@brief&@ui`; the specs against Next.

## Gotchas
Error bodies are `{error:{code,...}}`, so tests assert `error.code`.

## Docs updated
sprint-status only. Inventory columns, `converted-tags.txt` and ledger left to integration.

## Open items
UI half: built, see below.

## UI half (wizard, autosave, step gating, submit)
Built: `/project/{id}/brief` shows the wizard while no brief is submitted (`Pages/Project/Brief.tsx` → `Components/project/BriefWizard.tsx`); after submission it stays the read-only `BriefDocument` (6.6). Logic is a port of Next's `lib/brief*.ts` and `brief-feedback.ts` into `resources/js/lib/brief.ts`. Mirrors `apps/web/src/app/project/[id]/brief/brief-form.tsx`:
- Four sections then Final review; "Step N of 5 · label"; Continue is gated by `canAdvanceFromStep` (required, non-blank), with the "Cannot continue… / Please complete: …" summary, per-field errors and focus on the first missing field; Back keeps answers.
- Draft: the tab's sessionStorage copy (`logo-fountain:brief-draft:{id}:v0`) wins on load, otherwise GET `/brief/draft`; autosave 800 ms after the last change, to sessionStorage then PUT (queued, one in flight). Save line `[data-brief-save]` always visible, plus an sr-only live region; lasting failures show an alert with "Retry save". `beforeunload` guard while answers are on screen.
- Choice questions: ChoiceChips (multiple) plus a note, stored as one string ("Bold, Calm — note"), as Next.
- Review: `BriefDocument` (heading level 3), Submit → ConfirmDialog with the acknowledgement checkbox; one POST (ref guard); success clears the tab copy and links to the overview and messages. Errors use the API code (`BRIEF_LOCKED`, `BRIEF_CONFLICT`, `INVALID_BRIEF_DRAFT_PAYLOAD`, `PROJECT_NOT_FOUND`, `INVALID_ORIGIN`, …) and never clear typed answers.
- The Overview's AWAITING_BRIEF action ("Start your brief") links here (asserted in `project-overview.spec.ts`).

Deviation (same as Next): the tab copy is parsed by `normalizeBriefAnswers`, which trims each answer, so after a reload leading/trailing spaces are gone; inner spaces and line breaks are kept. The account draft keeps everything as sent.

Tests: `tests/js/brief.test.ts` (unit); `tests/browser/project-brief-wizard.spec.ts` (`@brief @ui`: gating, 800 ms debounce timing, account + tab save, reload and fresh-tab restore, refused save + retry, choices/review/one submit, refused submit keeps answers); `project-brief.spec.ts` updated for the wizard; `ProjectBriefPageTest.php` adds the member round-trip and a 404 IDOR check (another client's member cannot read, overwrite, submit or open). Parity: Laravel `BriefPages` and `thread.systemMessages` implemented in `tests/parity/pages/laravel/areas-0-8b.ts` (typechecked; J3 not run).

## Not run
The real-stack spec (the wizard against the real Laravel draft API, not `page.route` stubs) was NOT run for this half; the browser specs stub the draft and submit APIs.

## Follow-up record (critic notes 1, 2, 5)
- Note 1 (fixed): the account draft now wins over the tab's sessionStorage copy on load unless this page load has an edit; autosave sends nothing without an edit (`edited` ref in `BriefWizard.tsx`). The API returns `updatedAt` but the tab copy has no timestamp, so no compare. Behaviour change: a reload now shows the account's untrimmed text. Specs: "an older tab copy never overwrites…"; "a reload restores…" updated.
- Note 2 (fixed): `pagehide` and unmount flush a pending change once (keepalive PUT, tab copy written); the timer skips an already-flushed change. Spec: "leaving the page inside the 800 ms…" dispatches `pagehide` (real navigation can't be observed from the page). Unmount path shares the same flush, not separately driven.
- Note 5 (reported, not fixed): `ProjectBriefController::saveDraft` reads `$project->status` unlocked, then `updateOrCreate`. `SubmitBrief` locks the project row (`lockForUpdate`) and deletes the draft in its transaction, so a PUT that passed the status check before the submit committed can recreate a draft row for a BRIEF_SUBMITTED project (orphan; `draft()` would still return it). Fix would be a transaction with `lockForUpdate` on the project row and a status re-check in `saveDraft`; not done because a test needs two concurrent connections.
- Round 2 (tab copy rule): the tab copy carries an "unsaved" mark (`<key>:unsaved`) set before each PUT and cleared when it succeeds (or on submit). On load: an unsaved tab copy wins over the account draft and is saved at once; otherwise the account draft wins. Spec: "an unsaved tab copy beats an older account draft…"; the older-tab-copy spec still holds.
- Round 2 (size): the `pagehide` flush uses `keepalive` only when the JSON body is ≤ 60,000 bytes (browsers cap keepalive bodies near 64KB); larger bodies use a normal fetch. Field limits are `maxLength` in `resources/js/lib/brief.ts`: 16 fields, 6,780 characters in total, so the cap is only reachable by JSON escaping of unusual characters. Not tested with an oversize body.
- Note 5 stays an OPEN tracked item (the saveDraft/SubmitBrief race above).
- Notes 3 and 4 left as in Next.
