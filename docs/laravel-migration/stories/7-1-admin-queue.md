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
- Text search is not implemented (Next's route has none; the page-level search is UI work).

## UI half (open)
Queue screen, and the Laravel parity page object `admin.queue()` (`tests/parity/pages/laravel/admin.ts`, still a stub).
