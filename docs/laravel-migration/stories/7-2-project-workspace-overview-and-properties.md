# Story 7.2: Project workspace overview and properties (D-02, FR36)

Status: review. API, page, and parity page object built. On Laravel, J12 (with Messages/Concepts opening SIMULATED by the page object, see Gotchas), the D-02 contract and the DV-UX/D-02 deviation pass. Not Verified: the Next side and the earlier gates were not re-run (see Test evidence).

## Inventory scope
- D-02 (`GET /api/admin/projects/[id]` and `/admin/projects/[id]` overview). It also finishes J12 for D-01 (`admin.openProject`).
- DV-6: the Reprocess copy says it emails the customer. DV-12: concept images carry `imageKey`.

## Next.js source read
- `apps/web/src/app/api/admin/projects/[id]/route.ts`: returns `{snapshot}` from `getProjectSnapshot`, with 404 `PROJECT_NOT_FOUND`.
- `apps/web/src/app/admin/projects/[id]/page.tsx`: summary cards, pending feedback, thread-choice cues, and the properties.
- `apps/web/src/app/admin/projects/[id]/messages/page.tsx:59`: read-state `POST` on load.

## Behaviour notes
- **API:** returns the admin's `ProjectSnapshot::for($project, $adminId)`, the same query as the customer snapshot. Admins read any project; `ProjectPolicy::view` already allows this.
- **Errors:** an unknown or malformed id gives 404 `PROJECT_NOT_FOUND`, "Project not found", `{nextStep:"Check the project link."}`. Signed out gives 401 `UNAUTHORIZED`; a customer gets 403 `FORBIDDEN` (`admin` middleware).
- **Page props:** the page receives the same snapshot (`ProjectShowController::find` + `ProjectSnapshot::for`). It then polls the API every 2 s (`POLL_INTERVALS.adminProject`). `PrivateImage` keeps the `src` while `imageKey` is unchanged, so the re-signed URLs on each poll cause no reload.

## Laravel implementation
- **API:** `app/Http/Controllers/Api/Admin/ProjectShowController.php`, route `admin.projects.show` in `routes/admin.php`.
- **Page:** `app/Http/Controllers/Pages/AdminProjectPageController.php`, route `admin.project` in `routes/web.php`. It renders `resources/js/Pages/Admin/Project.tsx`; the pure logic is in `resources/js/lib/admin-project.ts`.
- **Main column:**
  - title "Brand · #short";
  - overview status with "Next: <primary CTA>";
  - Pending panel: cues for feedback on the latest concept, undelivered revisions, unread messages, new concepts and a stuck order, plus the outstanding revision requests list;
  - concept cards with image and per-concept pending count;
  - progress `StageTracker`.
- **Properties column:**
  - `PropertiesPanel`: status, client, package, created, updated, project id;
  - allowances (two `AllowanceMeter`s);
  - payment: order status and checkout session.
- **Reprocess form:** shown only when the order is stuck (`snap.stuck`), which keeps it the single primary action. It is prefilled with the session id, and its DV-6 copy says it also emails the customer. It posts to the existing `/api/admin/checkout/reprocess`; the result goes to an `InlineAlert`, and the poll refreshes on success.
- **`Layouts/AdminShell`:** `project.hrefs` is now a `Partial`, and a tab is rendered only for a section with an href. Only Overview has one so far, so there are no links to screens that don't exist.
- **Dev fixture:** `/dev/admin-project` (`?stuck=1`, `?empty=1`) for the browser spec.

## Deviations from Next.js
| Behaviour | Next.js | Laravel | Why | Decision ref |
|---|---|---|---|---|
| Quick-action grid | Links to Concepts, Messages, Brief, Files, Audit | Overview tab only; other sections appear as stories 7.3-7.10 build them | No links to screens that don't exist (brief) | story brief |
| Reprocess on overview | "Webhook recovery" section on the overview only when `snapshot.stuck` (`apps/web/src/app/admin/projects/[id]/page.tsx:510-521`), plus a "Stuck: …" banner (`:358-362`). Session id field starts empty, with the latest order's session shown as a hint (`:515`); secondary button; copy "Use Stripe Checkout session id to retry idempotent fulfillment." | Same place and same rule (only when stuck). Differences: session id prefilled from the latest order; DV-6 copy (says the customer is emailed); Reprocess is the view's primary button | ux-design §14 J7, DV-6 | DV-6 |
| Malformed project id | Probably 500 (`findUnique` on a `@db.Uuid` column throws; `toRouteErrorResponse` re-throws) | 404 `PROJECT_NOT_FOUND`, same body as an unknown id | A bad link is "not found", not a server error | story 7.2 |
| Billing & invoices card, audit-count link | On the overview (`page.tsx:553+`; D-19 admin view) | Not built | Not in this story's brief; no Epic 7 story lists D-19's admin view yet (see Open items) | story brief |
| Status actions (hold, cancel, resume) | On the overview | Not built | Story 7.3 | epics.md |

## Tests
| Layer | Test file / title | Inventory IDs |
|---|---|---|
| Pest | `tests/Feature/AdminProjectApiTest.php` (8): key set = Next's literal list and body = `ProjectSnapshot`, any project, stable `imageKey`, 401/403, 404 unknown and malformed, fixed query count, page render, 403, 404 | D-02, DV-12 |
| JS unit | `tests/js/admin-project.test.ts` (9) | D-02, DV-6 |
| Browser | `tests/browser/admin-workspace.spec.ts` (7 titles x desktop+phone = 14): content, empty, 2 s poll with no image reload, Reconnecting, Reprocess success/error, one primary + axe | D-02, DV-6, DV-12 |
| Parity | J12 (`admin.openProject`), contract "D-02 project snapshot", deviation "DV-UX/D-02/A-16" | D-01, D-02 |

## Test evidence (2026-12-03, own stack 18087; parity stack at 58400)
- `bin/test`: exit 0, 2289 passed (7471 assertions after review round 1), 1 warning. The warning is the existing `SafeNextTest` fixture case #086 (`Undefined array key "raw"`), which this story doesn't touch.
- `bin/ui-test`: exit 0. Design lint clean, ESLint clean, 272/272 unit tests, tsc clean.
- `bin/browser-test` for `admin-workspace`, `admin-queue` and `ui-shells`: exit 0, 80 passed and 8 skipped (the existing project-specific `@visual` skips in `ui-shells`).
- **Parity on Laravel:**
  - `laravel-stack.mjs "@admin&@ui" --only J12`: 1 passed, with the Messages step SIMULATED (the page object posts read-state; no Laravel Messages screen yet).
  - `laravel-stack.mjs "@admin" --only "D-02"`: 2 passed (the contract and the DV-UX deviation).
- **Not run:**
  - the Next side (`next-stack.mjs`, comparison against `expected-next-failures.txt`);
  - the full `@admin&@ui` / `@admin&@api` gates (J13-J18 need stories 7.3+);
  - the earlier converted gates on Laravel;
  - the full `bin/browser-test`;
  - any visual check (no screenshots taken).

## Gotchas
- **Pest helper names are global:** `apSignIn` clashed with `Checkout/ApproveConceptApiTest.php`. It only showed in the full run, because a single-file run never loads both files. This file uses the prefix `aws`.
- **Unit tests run under plain node:** `tests/js` can't resolve the `@/` alias in value imports, so `lib/admin-project.ts` has no value imports. The page applies `statusLabel` itself.
- **Read-state in parity is SIMULATED:** `admin.openProject(id, "messages" | "concepts")` makes the read-state `POST` itself that Next's admin Messages/Concepts pages make on load (`messages/page.tsx:59`). So J12's last check ("opening messages clears the unread reason") passes on Laravel whatever any screen does. The real screens arrive in 7.10 (Messages) and 7.5a (Concepts), which must drop the stand-in. `"brief"` and `"audit"` still throw, naming their story.
- **`ProjectStateFixtureTest` dataset error under `--filter`:** `->with(ParityFixture::dataset(...))` runs when Pest loads the file, and Pest loads every test file even for `--filter`. So when the app container's `/var/www/parity-fixtures/rules` bind mount is missing or stale (for example, a container created before the mount was added, or from another worktree), any filtered run fails in that file. That's how a `DashboardPageTest` filter hit it. It didn't reproduce here: the mounts point at this worktree, and `--filter DashboardPageTest` gives 9 passed. Fix: `docker compose up -d --force-recreate app`. The error message already says this. No code change.

## Docs updated
- inventory D-01 and D-02;
- ledger #20, #22, #63 (J12 marked SIMULATED for Messages/Concepts);
- sprint-status;
- handoff session log;
- AGENTS.md §5 (AdminShell tabs only for built sections).

## Open items
- Status actions (7.3) and the other sections (7.4-7.10) add their tabs.
- **Remove the simulated read-state step:** J12 passes on Laravel with Messages/Concepts opening SIMULATED (page object posts read-state; no Laravel screen yet). Story 7.10 (Messages) and story 7.5a (Concepts) must replace the `fetch` in `admin.openProject` (`tests/parity/pages/laravel/admin.ts`) with navigation to their real screen and re-run J12. Recorded on inventory D-01/D-02 and in sprint-status comments for 7-5a and 7-10.
- D-19's admin view (Billing & invoices card) and the overview's audit-count link have no Epic 7 story yet.
- Laravel `projectStatus()` reads `data-status`, Next's reads the visible badge label; no current journey lands where they differ.
- The Next-side parity run and the full gates.
- Layout gap: a properties column has no read-only payment primitive, so payment uses a plain `dl` inside a `Panel`, as the existing panels do.
