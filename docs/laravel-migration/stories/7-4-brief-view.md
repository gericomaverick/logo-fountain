# Story 7.4: Brief view (D-04, FR38)

Status: review. Page, tab and tests built. Not Verified: no `@ui` parity title exists for D-04 and the Next side was not re-run.

## Inventory scope
D-04 (`01-feature-inventory.md:89`), FR38. Gate: `@admin&@ui` (brief), in practice the one `@admin&@api` title.

## Next.js source read
`apps/web/src/app/admin/projects/[id]/brief/page.tsx`, `components/brief-document.tsx`; parity `journeys/contract/admin-brief-and-system-messages.spec.ts:4` (200 with answers for admin, redirect to /login anonymous, non-200 for a client).

## Laravel implementation
- `app/Http/Controllers/Pages/AdminProjectBriefPageController.php`: `admin` middleware, `ProjectShowController::find` (404 unknown/malformed), props `projectId`, `latestBrief` (from `ProjectSnapshot`), `user`.
- `resources/js/Pages/Admin/Brief.tsx`: version and date line, `BriefDocument` (shared with the customer page), empty state "No brief yet". Brief tab added in `Pages/Admin/Project.tsx` hrefs.
- Dev fixture `/dev/admin-brief` (`?brief=0` empty).

## Tests
- Pest `tests/Feature/AdminProjectBriefPageTest.php` (render and props, empty, 404, signed-out redirect, customer 403 with no brief text); `DevUiRouteTest` updated.
- Playwright `tests/browser/admin-brief.spec.ts` (desktop + phone, axe); `admin-workspace.spec.ts` tab count 1 to 2.
- Parity on Laravel: `@admin&@api --only D-04` 1/1 passed; `@admin&@ui --only D-04` "No tests found".

## Not run
Next side, journeys j12–j18, full browser suite. Visual check none (function only).
