# Story 7.1: Admin queue (D-01, FR35)

Status: in-progress. **API half done; UI half open.**

## API half (done)
- `GET /api/admin/projects` (`routes/admin.php`, middleware `web` + `admin`): 401 `UNAUTHORIZED`, 403 `FORBIDDEN` (`nextStep: Use an admin account.`).
- Default body is Next's: `{projects:[{id,status,packageCode,clientName,latestOrder,stuck,stuckReason}]}`, newest first, exact trimmed `?status=`.
- `?view=queue` (additive): `{sections:{needs-action,in-progress,delivered}, counts, unreadMessages}`. Items carry display/overview status, name, client contact, `pendingFeedbackCount`, `hasNewMessages`, `hasNewConcepts`, stuck, `chips`, `urgency`, `latestActivityAt`, `href`. Sorted by urgency (feedback x100, unread +60, new concepts +20, stuck +50), ties by latest activity. Needs-action = pending feedback or unread messages, else by status.
- Code: `app/Queries/AdminQueue.php`, `app/Http/Controllers/Api/Admin/ProjectListController.php`. Fixed query count (tested).
- Tests: `tests/Feature/AdminQueueApiTest.php`.

## Differences from Next
- Next's API route is a flat list only; sectioning/urgency is computed in `app/admin/page.tsx`. The `?view=queue` view is additive so the list contract stays identical.
- **Search:** there is no Next API for it. `GET /api/admin/projects` takes only `?status=` (exact), and `app/admin/page.tsx` has no search code (grep), so any text search is UI-side filtering of the loaded list. Not implemented in the API.
- **`?view=queue` is an addition**, not a Next endpoint. It encodes Next's rules: section = needs-action if `pendingFeedbackCount > 0 || hasNewMessages`, else by status (`src/lib/admin-dashboard.ts:3-4` status sets, `:6-10` `getSectionKey`, `:18-21` `deriveProjectBadgeState`); urgency score = feedback x100 (`src/app/admin/page.tsx:97`), unread +60 (`:98`), new concepts +20 (`:99`), stuck +50 (`:100-101`), sorted by score (`compareByUrgency`, `:105`).
- Parity: `admin-projects.spec.ts` needs no Laravel page object (it calls the API through `s.admin.get`); `admin.queue()` stays a stub for the UI half. Passes on Laravel (3 passed, `laravel-stack.mjs "@admin&@api" --only "D-01 projects list"`).
- Tracked: the 3 `ConceptApiTest` failures seen on the first full run did not recur (see report); cause unproven.
- **Concept activity (critic round 1, fixed):** a concept's activity is `max(created_at, updated_at)` as in Next's `computeLatestConceptActivityAt` (`lib/concept-activity.ts`, used at `app/admin/page.tsx:152-168`), then max with the latest comment. It drives `hasNewConcepts`, the +20 score, the concepts chip and `latestActivityAt`.
- **Precision boundary:** Laravel columns are microsecond/millisecond (`concept_comments.created_at` is `timestamp(3)`), Next/Prisma compares JS millisecond Dates. A read-state within the same millisecond but different microsecond could compare differently; `latestActivityAt` is emitted at millisecond (`...Z`) like other dates.

## UI half (open)
Queue screen, and the Laravel parity page object `admin.queue()` (`tests/parity/pages/laravel/admin.ts`, still a stub).
