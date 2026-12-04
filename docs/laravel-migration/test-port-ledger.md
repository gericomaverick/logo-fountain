# Test-port ledger

Every existing Next.js test file, the inventory rows it protects, and where its intent lives after the port. Generated 2026-11-18 from `apps/web` (110 files; the counts are `it(`/`test(` occurrences, so `.each` tables count once).

**Rules:** a row is resolved only when its destination tests exist and pass, and the story that resolves it fills in the Laravel test path. "Keep TS (UI)" means the module and its Vitest file move into `apps/portal/resources/js` unchanged and keep running in CI. Every route test also gets **L4 parity contract** coverage, which runs against both apps.

| # | Next.js test file | Tests | Inventory | Destination | Laravel test(s) | Status |
|---|---|---|---|---|---|---|
| 1 | `e2e-golden/auth-golden.spec.ts` | 5 | A-01,A-05,A-06,A-08 | L5 parity | | Not started |
| 2 | `e2e/client-flows.spec.ts` | 4 | C-01,C-03,C-05 | L5 parity | | Not started |
| 3 | `e2e/smoke.spec.ts` | 2 | A-15 | L5 parity @smoke | | Not started |
| 4 | `src/app/admin/projects/[id]/concepts/read-state-regression.test.ts` | 2 | C-15,D-05 | Keep TS (UI) + L4 read-state contract | | Not started |
| 5 | `src/app/api/admin/checkout/reprocess/route.test.ts` | 5 | K-12 | Pest feature (HTTP) + L4 parity contract | tests/Feature/Checkout/ReprocessCheckoutTest.php | Partly ported 5.6 |
| 6 | `src/app/api/admin/health/route.test.ts` | 5 | D-18 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 7 | `src/app/api/admin/projects/[id]/audit/route.test.ts` | 3 | D-16 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 8 | `src/app/api/admin/projects/[id]/concepts/[conceptId]/publish/route.test.ts` | 5 | D-06 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 9 | `src/app/api/admin/projects/[id]/concepts/[conceptId]/route.test.ts` | 8 | D-07 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 10 | `src/app/api/admin/projects/[id]/concepts/route.test.ts` | 15 | D-05,X-13 | Pest feature (HTTP) + L4 parity contract | New-upload cases: tests/Feature/AdminConceptsApiTest.php, tests/Concurrency/ConceptUploadRaceTest.php; replace/revision cases wait on 7.5b/7.5c | Partly ported, story 7.5a (new upload) |
| 11 | `src/app/api/admin/projects/[id]/entitlements/reset/route.test.ts` | 2 | D-14 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 12 | `src/app/api/admin/projects/[id]/entitlements/route.test.ts` | 6 | D-14 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 13 | `src/app/api/admin/projects/[id]/finals/download/route.test.ts` | 6 | D-13 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 14 | `src/app/api/admin/projects/[id]/finals/notify/route.test.ts` | 9 | D-12 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 15 | `src/app/api/admin/projects/[id]/finals/route.test.ts` | 14 | D-11 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 16 | `src/app/api/admin/projects/[id]/invoices/route.test.ts` | 2 | D-19 | Pest feature (HTTP) + L4 parity contract | tests/Feature/Checkout/InvoicesApiTest.php | Partly ported 5.7 |
| 17 | `src/app/api/admin/projects/[id]/reset/route.test.ts` | 4 | D-15 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 18 | `src/app/api/admin/projects/[id]/revision-requests/[rid]/delivered/route.test.ts` | 4 | D-09 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 19 | `src/app/api/admin/projects/[id]/revision-requests/route.test.ts` | 3 | D-08 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 20 | `src/app/api/admin/projects/[id]/route.test.ts` | 4 | D-02 | Pest feature (HTTP) + L4 parity contract | tests/Feature/AdminProjectApiTest.php; parity admin-projects.spec.ts "D-02 project snapshot" (passes on Laravel) | Ported, story 7.2 (Next side not re-run) |
| 21 | `src/app/api/admin/projects/[id]/status/route.test.ts` | 6 | D-03 | Pest feature (HTTP) + L4 parity contract | tests/Feature/AdminProjectStatusApiTest.php (all 6 cases + more); parity admin-status.spec.ts 3/8 pass on Laravel, 5 wait on the 7.10 audit route | Ported, story 7.3 (L4 partial; Next side not re-run) |
| 22 | `src/app/api/admin/projects/route.test.ts` | 4 | D-01 | Pest feature (HTTP) + L4 parity contract | tests/Feature/AdminQueueApiTest.php; parity admin-projects.spec.ts (3 D-01 tests, pass on Laravel) | Partial, story 7.1 (UI built; after 7.2 J12 passes on Laravel with Messages/Concepts opening SIMULATED (page object posts read-state; no Laravel screen yet); 7.10/7.5a remove it) |
| 23 | `src/app/api/auth/forgot-password/route.test.ts` | 3 | A-07 | Pest feature (HTTP) + L4 parity contract | | Ported (story 4.4, request half) |
| 24 | `src/app/api/auth/login/route.test.ts` | 10 | A-01 | Pest feature (HTTP) + L4 parity contract | `tests/Feature/Auth/LoginTest.php`, `LoginRateLimitTest.php`, `LoginTimingTest.php` (story 4.3) | **Ported** (L4 parity contract not run by this story) |
| 25 | `src/app/api/auth/logout/route.test.ts` | 2 | A-02 | Pest feature (HTTP) + L4 parity contract | `tests/Feature/Auth/LogoutTest.php` (story 4.7) | Ported (L4 not run) |
| 26 | `src/app/api/auth/magic-link/route.test.ts` | 3 | A-05 | Pest feature (HTTP) + L4 parity contract | | Ported (story 4.4, request half) |
| 27 | `src/app/api/auth/magic-link/verify/route.test.ts` | 3 | A-05 | Pest feature (HTTP) + L4 parity contract | `tests/Feature/Auth/MagicLinkVerifyTest.php` (story 4.5) | Ported (L4 not run) |
| 28 | `src/app/api/auth/password/route.test.ts` | 4 | A-09 | Pest feature (HTTP) + L4 parity contract | `tests/Feature/Auth/ChangePasswordTest.php` (story 4.7) | Ported (L4 not run) |
| 29 | `src/app/api/auth/reset-password/route.test.ts` | 3 | A-08 | Pest feature (HTTP) + L4 parity contract | `tests/Feature/Auth/ResetPasswordTest.php` (story 4.6) | Ported (L4 not run) |
| 30 | `src/app/api/auth/session/route.test.ts` | 3 | A-03 | Pest feature (HTTP) + L4 parity contract | `tests/Feature/Auth/SessionEndpointTest.php` | Ported in 4.1 (L4 parity not run) |
| 31 | `src/app/api/checkout/magic-link/route.test.ts` | 4 | K-03 | Pest feature (HTTP) + L4 parity contract | | Partly ported (story 5.4): send-link cases in `CheckoutStatusTest.php`; 4 Next cases not mapped one-to-one; L4 not run |
| 32 | `src/app/api/checkout/resend-magic-link/route.test.ts` | 1 | K-04 | Pest feature (HTTP) + L4 parity contract | | Partly ported (story 5.4): `CheckoutEmailLimitTest.php` and send-link cases; the per-destination limit is not tested through the route; L4 not run |
| 33 | `src/app/api/checkout/status/route.test.ts` | 3 | K-02 | Pest feature (HTTP) + L4 parity contract | | Partly ported (story 5.4): `tests/Feature/Checkout/CheckoutStatusTest.php` (7 cases vs Next's 3); L4 not run |
| 34 | `src/app/api/invoices/route.test.ts` | 2 | K-11 | Pest feature (HTTP) + L4 parity contract | tests/Feature/Checkout/InvoicesApiTest.php | Partly ported 5.7 |
| 35 | `src/app/api/profile/route.test.ts` | 4 | C-17 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 36 | `src/app/api/projects/[id]/approve/route.test.ts` | 1 | C-12 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 37 | `src/app/api/projects/[id]/brief/draft/route.test.ts` | 11 | C-06 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 38 | `src/app/api/projects/[id]/brief/route.test.ts` | 4 | C-07 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 39 | `src/app/api/projects/[id]/checkout/session/route.test.ts` | 2 | K-08 | Pest feature (HTTP) + L4 parity contract | tests/Feature/Checkout/UpsellCheckoutStartTest.php | Partly ported 5.5 (L2 only; L4 parity not run) |
| 40 | `src/app/api/projects/[id]/concepts/[conceptId]/assets/route.test.ts` | 4 | C-09 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 41 | `src/app/api/projects/[id]/concepts/[conceptId]/comments/route.test.ts` | 3 | C-10 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 42 | `src/app/api/projects/[id]/concepts/route.test.ts` | 4 | C-08 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 43 | `src/app/api/projects/[id]/entitlements/route.test.ts` | 4 | C-16 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 44 | `src/app/api/projects/[id]/finals/route.test.ts` | 7 | C-13 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 45 | `src/app/api/projects/[id]/invoices/route.test.ts` | 2 | K-11 | Pest feature (HTTP) + L4 parity contract | tests/Feature/Checkout/InvoicesApiTest.php | Partly ported 5.7 |
| 46 | `src/app/api/projects/[id]/messages/route.test.ts` | 2 | C-14 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 47 | `src/app/api/projects/[id]/read-state/route.test.ts` | 3 | C-15 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 48 | `src/app/api/projects/[id]/revision-requests/route.test.ts` | 3 | C-11 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 49 | `src/app/api/projects/[id]/route.test.ts` | 5 | C-02 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 50 | `src/app/api/projects/route.test.ts` | 1 | C-02 | Pest feature (HTTP) + L4 parity contract | | Not started |
| 51 | `src/app/api/route-guards.test.ts` | 7 | X-01 | Pest arch test: every mutating route has OriginGuard middleware + L6 matrix | `tests/Arch/OriginGuardTest.php` (origin half) | **Partly ported** (origin half, story 1.4; the rest with the route stories) |
| 52 | `src/app/api/stripe/webhook/route.test.ts` | 21 | K-05,K-06 | Pest feature (HTTP) + L4 parity contract | tests/Feature/Checkout/WebhookTest.php, WebhookFulfilmentTest.php, tests/Concurrency/WebhookClaimRaceTest.php (L4 not run) | Partly ported 5.2/5.3: signature, ledger, claim, lease fence, classification, DV-15 alert, async retrieve, real fulfilment through the route (about 20 Pest cases for the 21 Next tests; per-test mapping not done, so not marked Ported) |
| 53 | `src/app/project/[id]/brief/brief-feedback.test.ts` | 10 | C-05,C-06 | Keep TS (UI) | | Not started |
| 54 | `src/app/project/[id]/brief/editor-focus.test.ts` | 2 | C-05 | Keep TS (UI) | | Not started |
| 55 | `src/components/allowances.test.ts` | 5 | C-03 | Keep TS (UI) | | Not started |
| 56 | `src/components/auth-shell.test.ts` | 1 | A-01 | Keep TS (UI) | | Not started |
| 57 | `src/components/brief-document.test.ts` | 2 | D-04 | Keep TS (UI) | BriefDocument is the shared customer component (stories 6.5/6.6); admin page reuses it, covered by tests/Feature/AdminProjectBriefPageTest.php + tests/browser/admin-brief.spec.ts | Reuse only (no new port): story 7.4 reuses the 6.5/6.6 component and its tests |
| 58 | `src/components/brief-field-input.test.ts` | 3 | C-05 | Keep TS (UI) | | Not started |
| 59 | `src/components/brief-progress.test.ts` | 2 | C-05 | Keep TS (UI) | | Not started |
| 60 | `src/components/header-nav.test.ts` | 4 | A-02,C-19 | Keep TS (UI) | | Not started |
| 61 | `src/lib/__tests__/safe-performance-measure.test.ts` | 3 | C-19 | Keep TS (UI) | | Not started |
| 62 | `src/lib/admin-audit.test.ts` | 3 | D-16 | Keep TS (UI) | | Not started |
| 63 | `src/lib/admin-dashboard.test.ts` | 4 | D-01 | Keep TS (UI) + Pest for controller sort | API half: AdminQueueApiTest | Partial, story 7.1 (after 7.2 J12 passes on Laravel with Messages/Concepts opening SIMULATED (page object posts read-state; no Laravel screen yet); 7.10/7.5a remove it; sort: AdminQueueApiTest; filter/chips: tests/js/admin-queue.test.ts + tests/browser/admin-queue.spec.ts) |
| 64 | `src/lib/admin-final-publication.test.ts` | 6 | D-11,D-12 | Keep TS (UI) | | Not started |
| 65 | `src/lib/admin-override-inputs.test.ts` | 2 | D-14 | Keep TS (UI) | | Not started |
| 66 | `src/lib/auth.postgres.integration.test.ts` | 12 | A-01…A-11 | L3 Pest real-PG (1:1) | `tests/Concurrency/AdminFlagTriggerTest.php`, `RuntimeRoleTest.php` (last test, runtime half: can't promote, can't read bootstrap state); `CredentialRaceTest.php`, `AuthProofsTest.php` (story 4.2: cases 4, 5, 6) | **Partly ported** (story 2.1; 4.2 cases 4-6 (rollback seam in 4.6); 4.3 case 11 (login: `LoginTest`); 4.5 case 3 (`MagicLinkSingleUseTest`); 4.6 case 7 (`ResetRollbackTest`); the bootstrap-CLI half → 4.9a, the rest with the auth stories) |
| 67 | `src/lib/auth/client-address.test.ts` | 7 | X-05 | Pest unit | `tests/Unit/ClientAddressTest.php` (#1–5, #7), `tests/Feature/ClientAddressPreflightTest.php` (#6) | **Ported** (7/7, story 1.5) |
| 68 | `src/lib/auth/client.test.ts` | 2 | A-05 | Keep TS (UI) | | Not started |
| 69 | `src/lib/auth/http.test.ts` | 3 | A-01…A-09 | Pest feature (auth wrapper) | | Not started |
| 70 | `src/lib/auth/logout.test.ts` | 5 | A-02 | Keep TS (UI) | | Not started |
| 71 | `src/lib/auth/safe-next.test.ts` | 4 | A-13 | Pest unit + keep TS (shared fixture) | | Not started |
| 72 | `src/lib/auth/validation.test.ts` | 6 | A-07…A-09 | Keep TS (UI) + Pest rule | `PasswordRulesTest` (4.6), `ChangePasswordTest` (4.7 change cases) | Ported |
| 73 | `src/lib/brief-choices.test.ts` | 25 | C-05 | Keep TS (UI) | | Not started |
| 74 | `src/lib/brief-draft.test.ts` | 5 | C-06 | Keep TS (UI) | | Not started |
| 75 | `src/lib/brief-submission-confirmation.test.ts` | 6 | C-07 | Keep TS (UI) | | Not started |
| 76 | `src/lib/brief-wizard.test.ts` | 5 | C-05 | Keep TS (UI) | | Not started |
| 77 | `src/lib/brief.test.ts` | 3 | C-05,C-07 | Pest unit + keep TS (shared fixture) | | Not started |
| 78 | `src/lib/chat-messages.test.ts` | 14 | C-14 | Keep TS (UI) | | Not started |
| 79 | `src/lib/checkout-auth-email-rate-limit.test.ts` | 3 | K-04,X-06 | Pest unit (shared-store limiter) | `tests/Feature/Support/CheckoutEmailLimitTest.php` (#1–3, Next's values; L2 on PostgreSQL, the store is under test) | **Ported** (3/3, story 2.5) |
| 80 | `src/lib/checkout-fulfillment.test.ts` | 6 | K-06,K-09 | Pest feature | tests/Feature/Checkout/FulfilCheckoutTest.php (K-06 half) and UpsellFulfilmentTest.php (K-09 half) | Partly ported 5.3, 5.5 |
| 81 | `src/lib/checkout-success.test.ts` | 2 | K-02 | Keep TS (UI) | | Not started |
| 82 | `src/lib/client-invoices.test.ts` | 4 | K-11 | Pest unit (Stripe fakes) | tests/Feature/Checkout/InvoiceResolverTest.php | Partly ported 5.7 |
| 83 | `src/lib/concept-activity.test.ts` | 2 | C-15 | Pest unit + keep TS | | Not started |
| 84 | `src/lib/concept-entitlement.test.ts` | 4 | K-14,D-05 | Pest feature | | Not started |
| 85 | `src/lib/concept-thread.test.ts` | 2 | C-10 | Keep TS (UI) | | Not started |
| 86 | `src/lib/concept-upload-request.test.ts` | 2 | D-05,X-13 | Pest unit | | Not started |
| 87 | `src/lib/database-target.test.ts` | 5 | O-06 | Pest unit | | Not started |
| 88 | `src/lib/email-branding.test.ts` | 5 | N-14 | Pest unit (mail view) | | Not started |
| 89 | `src/lib/entitlements.test.ts` | 3 | K-07 | Pest unit | | Not started |
| 90 | `src/lib/final-approval.test.ts` | 2 | C-12 | Keep TS (UI) | | Not started |
| 91 | `src/lib/final-deliverable-access.test.ts` | 2 | C-13 | Pest unit | | Not started |
| 92 | `src/lib/final-deliverable-filename.test.ts` | 2 | C-13,X-11 | Pest unit | `tests/Unit/Support/Storage/FinalDeliverableFilenameTest.php` (2 ported + UTC edge) | Done (3.1) |
| 93 | `src/lib/local-dev-extra-project.test.ts` | 1 | O-02 | Pest (seed command) | | Not started |
| 94 | `src/lib/local-dev-seed.test.ts` | 1 | O-02 | Pest (seed command) | | Not started |
| 95 | `src/lib/magic-link-email.test.ts` | 3 | K-03,A-11 | Pest feature | | Not started |
| 96 | `src/lib/postgres.integration.test.ts` | 6 | K-05,K-06,X-09 | L3 Pest real-PG (1:1) | `tests/Concurrency/RuntimeRoleTest.php` (tests 1–2); `tests/Concurrency/LocksTest.php` "converges advisory-locked receipts…" (test 4, lock half); `tests/Feature/Support/AuditTest.php` "leaves no row when the surrounding transaction rolls back" (test 5, audit half) | **Partly ported** (2/6 plus the 2.4 halves of tests 4–5, stories 2.1, 2.4; receipt-reader halves of 4–5 → 7.5a, entitlement half of 5 and test 3 → 7.x, test 6 → 5.x) |
| 97 | `src/lib/project-display-name.test.ts` | 5 | C-01,K-11 | Pest unit + keep TS | | Not started |
| 98 | `src/lib/project-hub.test.ts` | 12 | C-03,C-04 | Keep TS (UI) | `tests/js/upsell.test.ts` (offer rules, schedule, copy), `tests/browser/project-overview.spec.ts` | Partly built (6.2b-6.4); not a full port |
| 99 | `src/lib/project-journey.test.ts` | 10 | C-03 | Keep TS (UI) | | Not started |
| 100 | `src/lib/project-lifecycle-email.test.ts` | 10 | N-04…N-12 | Pest feature (Mail::fake + marker dedupe) | `tests/Feature/Mail/*` (29 tests; queue faked for dedupe, real `jobs` for after-commit) | Built (2.7) |
| 101 | `src/lib/project-overview.test.ts` | 9 | C-03 | Keep TS (UI) | `tests/js/upsell.test.ts` (offer rules, schedule, copy), `tests/browser/project-overview.spec.ts` | Partly built (6.2b-6.4); not a full port |
| 102 | `src/lib/project-snapshot.test.ts` | 3 | C-02,C-03 | Pest feature + L4 snapshot contract | | Not started |
| 103 | `src/lib/project-state-machine.test.ts` | 6 | X-07 | Pest unit + keep TS (shared fixture) | `tests/Unit/Domain/ProjectStateFixtureTest.php` (all `state-machine.json` cases), `tests/Unit/Domain/ProjectStateEdgeTest.php` (X-07, 2.3); TS half: Next's Vitest `shared-rule-fixtures.test.ts` over the same `state-machine.json` (0.6b) | **Ported** (story 2.3) |
| 104 | `src/lib/project-status.test.ts` | 10 | X-07,C-03 | Pest unit | `tests/Unit/Domain/ProjectStatusFixtureTest.php` (all `display-status.json` cases), `ProjectStateEdgeTest.php` pass-through (2.3) | **Ported** (story 2.3) |
| 105 | `src/lib/request-origin.test.ts` | 15 | X-01,X-04 | Pest unit + feature | `tests/Unit/CanonicalOriginTest.php` (X-04, 1.3), `tests/Feature/OriginGuardTest.php` (X-01, 1.4) | **Ported** (stories 1.3 + 1.4) |
| 106 | `src/lib/storage/r2.test.ts` | 10 | X-10,X-11 | Pest unit (S3 mock) + L3 SeaweedFS | `PrivateStorageTest`, `DownloadDispositionTest`, `SignedUrlExpiryTest`, `ObjectKeyTest`, `PrivateStorageSeaweedTest`, `ObjectStoreCollisionRaceTest` (3.1). The file has 8 `it` blocks: 7 ported; "fresh immutable final paths" (`:34`) is caller path-building (7.8a), not the store; the ledger's 10 = 8 + dataset expansion | Done (3.1), minus `:34` → 7.8a |
| 107 | `src/lib/system-messages.test.ts` | 2 | N-15 | Pest feature | | Not started |
| 108 | `src/lib/upload-validation.test.ts` | 12 | X-12 | Pest unit + shared golden corpus | | Resolved for the unit/corpus level (HTTP path still open under X-12, 7.8a): images in story 3.2 (`ConceptImageValidatorTest`, `ConceptImageCorpusTest`), ZIP in 3.3 (`FinalZipValidatorTest`, `FinalZipCorpusTest`) |
| 109 | `src/lib/webhook-error-classification.test.ts` | 2 | K-05 | Pest unit | tests/Feature/Checkout/WebhookTest.php (classifier dataset) | Ported 5.2 |
| 110 | `src/lib/zip-validation.test.ts` | 8 | X-12 | Pest unit + shared golden corpus | | Resolved for the unit/corpus level (HTTP path still open under X-12, 7.8a): story 3.3 (`FinalZipValidatorTest`, `FinalZipCorpusTest`) |

Total: 110 files, 560 counted test declarations (Vitest reports 614 executed tests including `.each` expansions).
