# Story 7.5a: Upload a new concept (D-05 upload, D-10, X-13, X-19, FR39, DV-12)

Status: review. New-concept upload API, receipt and the minimal Concepts manager page are built. Not Verified: 3 of the 6 7.5a parity contract titles stop at `GET …/audit` (story 7.10), J14 stops at `deleteConcept` (story 7.6), and the Next side was not re-run.

## Inventory scope
D-05 upload half (`01-feature-inventory.md:90`), D-10 (`:95`), X-13 (`:144`), X-19 (`:149`), DV-12 (imageKey on the admin list), FR39. Replace (7.5b), revision (7.5c), publish and delete (7.6) are out of scope: those modes return 501.

## Next.js source read
`apps/web/src/app/api/admin/projects/[id]/concepts/route.ts` (replay 182, tx lock and receipt 248-256, recovery 332, error mapping ~350-372), `lib/concept-upload-request.ts`, `lib/concept-upload-key.ts`, `app/admin/projects/[id]/concepts/page.tsx`; parity `journeys/contract/admin-concepts.spec.ts`, `journeys/j14-admin-concepts.spec.ts`, `pages/next/admin.ts:147-192`.

## Laravel implementation
- `app/Actions/Concepts/UploadConcept.php`: validation in Next's order and codes; digest `sha256(json[projectId, uploadMode, conceptId, conceptNumber, notes, assetNotes, contentType] + bytes)`; the receipt is an `audit_events` row `concept_upload_request` (no new table); `Locks::` advisory lock on the request key; the object is uploaded before the transaction (uuid key, `IfNoneMatch:*`); `publish` reads number/phase/version under the projects row `lockForUpdate`, consumes the entitlement with a conditional UPDATE, numbers max+1; N-04 through `LifecycleMail::sendOnce`; `Audit` for `concept_uploaded` and `entitlement_consumed`. An ApiException abort deletes the object; an ambiguous commit keeps it and answers 409 `CONCEPT_PUBLICATION_UNCONFIRMED`, and a retry recovers the committed receipt.
- `app/Http/Controllers/Api/Admin/ConceptsController.php` (GET list, POST upload), `app/Queries/AdminConcepts.php` (signed image + `imageKey`, version, pending feedback count), error codes in `ErrorCodes`.
- `app/Http/Controllers/Pages/AdminProjectConceptsPageController.php` + `resources/js/Pages/Admin/Concepts.tsx`: h1 "Concepts manager", upload form (file, Notes, "Upload concept", XHR progress), list via `ConceptGallery`, read-state "concepts" POST on load; AdminShell Concepts tab. `resources/js/lib/concept-upload-key.ts`: UUID v4 per content in sessionStorage, so a retry after a lost answer re-sends the same key.
- Docker PHP upload limits 100M (matches nginx). Dev fixture `/dev/admin-concepts`.
- 7.4 follow-ups: `/dev/admin-brief` fixture sends all 16 keys; `admin-brief.spec.ts` asserts 16 `dt` and the four section headings; ledger row 57 says "reuse only".

## Parity page object
`tests/parity/pages/laravel/admin.ts`: the SIMULATED concepts read-state POST in `openProject` is gone (it now opens the real Concepts manager, whose load POSTs read-state); `uploadConcept` (incl. `loseResponse`) and `concepts()` implemented. Messages stays SIMULATED until 7.10.
`tests/parity/scripts/laravel-stack.mjs`: also starts `seaweedfs` (the parity Laravel stack never started it, so every object upload failed with "Could not resolve host: seaweedfs").

## Critic round 1
- Blocker fixed: `publish` flags a receipt found inside the lock (`replayed`); the loser skips N-04, deletes its own unreferenced object (best effort) and returns `replayed: true`. Pest test forces that path deterministically (receipt seeded when the loser's object is stored).

## Open items
- The Concepts page controller builds a full `ProjectSnapshot` only for the brand name.
- `admin-concepts.spec.ts` stubs HTTP; the real flow is covered by parity J12/J14.

## Tests
- Pest: `tests/Feature/AdminConceptsApiTest.php` (12), `tests/Concurrency/ConceptUploadRaceTest.php` (3, `pg-race`: same key → one concept/receipt/N-04; limit 1 → one wins, other `CONCEPT_ENTITLEMENT_EXHAUSTED`; unlimited → 1 and 2).
- JS: `tests/js/concept-upload-key.test.ts`. Browser: `tests/browser/admin-concepts.spec.ts` (3, desktop + phone, axe).

## Results (2026-12-04)
- `bin/test` exit 0: 2346 passed (1 warning, SafeNextTest, pre-existing). `bin/ui-test` exit 0 (unit 278 pass, 0 fail). `bin/browser-test admin-concepts + admin-brief`: 10/10.
- Parity Laravel `@admin&@api --only` the 6 7.5a titles: 3 passed (both list titles, refusals); 3 failed only at `GET /api/admin/projects/{id}/audit` (404, route is story 7.10), every assertion before it passed.
- `@uploads&@api`: 11 failed: the 3 above; replace/revision titles (501, 7.5b/7.5c); finals titles (`/finals` 404, 7.8a).
- `@admin&@ui --only "J12 |J14 "`: J12 passed with the real Concepts page; J14 passes the lost-answer/retry/second-upload steps and fails at line 42 `admin.deleteConcept` (story 7.6).
- No `@pg-race` parity spec exists; the race tests are the Pest group above.

## Not run
Next side of any gate; full browser suite; journeys other than J12/J14.
