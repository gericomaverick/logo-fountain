# Handoff: Laravel migration

## Now (overwrite this section at the end of every session)

- **Updated:** 2026-11-22
- **Machine:** the work moved to the **owner's Mac**. Docker is OrbStack (`export PATH="$HOME/.orbstack/bin:$PATH"`). Baseline re-verified here (table below). The `_bmad/bmm`/`core` symlinks dangle (no BMAD install on the Mac): follow the story files and `templates/`. Governance logs are now `docs/governance/{DECISIONS,RISKS,ASSUMPTIONS}.md`.
- **Phase:** Epics 0 and 1 done. **Epic 2 is handed to Workbench** (the owner's agent harness, `~/Code/workbench`) as a trial: brief `briefs/workbench-epic-2.md`; Workbench profile `~/Code/workbench/projects/logo-fountain.json` + `logo-fountain.setup.sh` (each builder gets its own portal stack `lf-wbN`, ports 18080+N etc.; tested end to end: `bin/test` 318/318 in a builder copy).
- **Status (2026-11-22):** **Epics 2 and 3 are merged to main and done** (stories 2.1-2.7, 3.1-3.4 `done`; Epic 3 fast-forwarded from `workbench/epic-3-integrate` `4ad0df2`). All Epic 3 owner questions decided (3.1 Q1-Q6, 3.4 Q1-Q4, the 3.2/3.3 items, mail palette until 4.4, 256M test memory limit). **Next:** Epic 4 (auth); it needs the Next parity stack installed on this Mac for its Conversion stories. The Phase and Epic 2 lines below are history.
- **2.1** is at **`review`** on branch `workbench/schema` (Workbench builder "schema"; base main `129a599`): 22-table schema migrations, `php artisan db:grants`, admin-flag trigger, email checks, `pgsql_limits` validator, owner-migrating test harness. `bin/test` 403/403 on a fresh `lf-wb1` volume (Concurrency suite 33). CI not yet run on the branch (needs a PR or a manual dispatch). Record: story 2.1 → Conversion record. 2.2–2.7 backlog.
- **2.6** is at **`review`** on `workbench/2-6-seed` (Workbench builder "2-6-seed"; base `workbench/2-2-models` `39f9bbb`): `php artisan parity:seed <scenario>` seeds all 18 scenarios through the owner role in one transaction, behind a fail-closed guard; shared facts SQL `tests/parity/fixtures/seed-facts/`; parity overlay creates the marker. `bin/test` 516 passed on `lf-wb7`. Laravel half only. Record: `stories/2-6-laravel-seed-scenarios.md`.
- **Running:** nothing from 2.6 (`lf-wb7` removed with `down -v`). The owner's stack `lf-portal` is up (port 8080).
- **Next:** the owner starts Workbench (`cd ~/Code/workbench && npm start`, choose Logo Fountain) and points the lead at the brief. Workbench delivers 2.1 → 2.2–2.5 → 2.6/2.7 on stacked `workbench/*` branches; the owner merges in order. **If Workbench isn't used,** a Claude Code session runs the same brief with its own sub-agents.
- **Blockers (owner):**
  - **Disk:** 21 GB free after clearing Table Trove's Xcode build output (2026-11-21). Two builder stacks may run (brief §5: more than 10 GB). The Next parity stack (`npm ci` in `apps/web` and `tests/parity`, plus its images) should now fit, which unblocks 2.6's Next-side comparison; re-check `df -h` first.
  - **Push works** (fixed 2026-11-21): `gh` is signed in as gericomaverick, and this repo's `origin` is HTTPS with a **repo-local** credential helper. The global git config is untouched; the owner's work SSH key (`~/.ssh/id_ed25519`) stays the default for `github.com`.
- **Dated follow-up:** from 2026-11-23, bump Inertia to ^3.7 / `@inertiajs/react` 3.11.0 (update AGENTS.md §4 and `project-context.md`). Not in Workbench's brief.
- **Epic 5 owner items:** Epic 5 (`workbench/epic-5-integrate`) is based on Epic 4's integration branch (`workbench/4-integrate`), so **merge Epic 4 first**. DV-19 to DV-26 and the Epic 4 open questions Q1-Q5 are **decided (owner, 2026-11-23)** as built (DV-25: keep the alert; DV-26: audit row kept). Approve the 5.4 browser baselines (`checkout-success.spec.ts`, generated not approved). Approve the fourth advisory lock `fulfil_side_effects:{sessionId}` (DECISIONS 2026-11-23). Not run: Next parity (L4), live Stripe.
- **Epic 2 owner items:** merge the stacked `workbench/*` branches in order (2.1 `workbench/schema` → 2.2 `workbench/2-2-models` → 2.3–2.5 → 2.6 `workbench/2-6-seed` / 2.7), hand-merging `apps/portal/compose.yaml` x-php volumes (2.3 `rules` + 2.6 `scenarios`/`seed-facts`) and the AGENTS.md §8 lines; **run the 2.6 Next seed comparison** (the loop in the 2.6 record, *Open items*; needs the Next parity stack); correct the scenario count in `epics.md:115` (13 → 18). Check each story's status in `sprint-status.yaml` before merging: only branches at `review` are ready.
- **Owner items (open):** banner copy (`resources/js/lib/status.ts` `BANNER_COPY`); Sfizia EULA (WOFF2); NFR-P2 throttling (RISKS 2026-11-20); key-screen approval and the one-project shortcut (before Epics 6/7); empty-state turnaround copy; brief reference uploads; launch date.
- **Run the suites:** **Portal:** `cd apps/portal && docker compose up -d && bin/test && bin/ui-test && bin/browser-test`. **Parity on Next:** `cd tests/parity && npm ci && npm run infra:up && node scripts/next-stack.mjs ["<gate>"]` (needs disk). **Parity on Laravel:** `node tests/parity/scripts/laravel-stack.mjs "<gate>" [--only <regex>]`.

## Verify the baseline

Run these before starting. Record the results here when they change.

```bash
cd apps/web
npm run typecheck && npm run lint && npm run test      # 2026-11-18: 107 files (4 skipped), 722 passed / 20 skipped
npm run test:e2e                                        # last recorded: 5–6 Playwright tests passing
```

| Date | Next unit | Next E2E | Parity (Next) | Parity (Laravel) | Notes |
|---|---|---|---|---|---|
| 2026-11-21 (Mac) | not run (no `node_modules`; disk) | n/a | not run (disk) | not run | **Portal on the Mac, main `53077a6`:** `bin/test` Pest 318 passed (959 assertions); `bin/ui-test` 217/217; `bin/browser-test` 260 passed, 8 skipped (phone-only). Builder copy `lf-wb1`: Pest 318/318, `/up` 200 |
| 2026-11-19 | **107 files passed, 4 skipped; 1013 passed, 20 skipped.** typecheck ✓ (after fixing the 0.4 test typing), lint ✓ | not re-run (superseded by the parity suite) | **Baseline: 3 consecutive green full runs, 727 passed + 1 skipped each (12.0–12.3 min), 0 unexpected failures; the 32 `@deviation` tests failed as expected. `@disruptive` ×3: 1/1/1 passed.** | n/a | Story 0.9. Command: `next-stack.mjs --repeat 3 -- --grep-invert "@disruptive\|@stripe-live-test"` |
| 2026-11-18 | **107 files (103 passed, 4 skipped opt-in PG); 722 passed, 20 skipped.** typecheck ✓, lint ✓ (0 warnings) | not re-run (Playwright needs a dev server) | n/a (suite not built) | n/a | Re-verified for readiness m24. Earlier "95 files / 614" in TODO.md is stale |

## Session log (newest first, one line each)
- 2026-12-03: **Story 7.3** on `workbench/epic-7-3-status`: `POST /api/admin/projects/{id}/status` (D-03: hold, cancel, resume; serializable + lock + version guard + `state_changed` audit) and an Actions panel in the workspace (ConfirmDialog with a required reason); `admin.changeStatus` page object. `bin/test` exit 0, 2326 passed (1 existing SafeNextTest warning); `bin/ui-test` exit 0; browser admin-status + admin-workspace 22 passed. Parity on Laravel `@state --only D-03`: 4 passed, 6 failed only on the missing 7.10 audit route (listed in the story record). Not run: Next side, earlier gates, full browser suite. Story 7.3 review; D-03 In progress.
- 2026-12-04: **Story 7.5a** on `workbench/epic-7-5a-concept-upload`: admin concept upload API (`UploadConcept`: receipt in audit_events, advisory lock, digest, ambiguous-commit recovery, N-04 once), GET list, minimal `/admin/projects/{id}/concepts` page; parity page object's SIMULATED concepts POST removed, `uploadConcept`/`concepts` implemented; laravel-stack now starts seaweedfs. `bin/test` 2346 passed (1 warning), `bin/ui-test` exit 0, browser 10/10. Parity: D-05 3/6 (rest wait on 7.10 audit route), J12 passes, J14 stops at 7.6 deleteConcept. Not run: Next side. Story 7.5a review.
- 2026-12-04: **Story 7.4** on `workbench/epic-7-4-brief`: `/admin/projects/{id}/brief` (`AdminProjectBriefPageController`, `Admin/Brief` page reusing `BriefDocument`; admin middleware, 404 unknown id, empty state) and the Brief tab on the admin workspace. `bin/test` 2331 passed (1 warning), `bin/ui-test` exit 0, browser admin-brief + admin-workspace pass desktop and phone with axe. Parity on Laravel `@admin&@api --only D-04`: 1/1 passed; `@admin&@ui` has no D-04 title (No tests found). Not run: Next side, journeys j12–j18, full browser suite. Story 7.4 review; D-04 In progress.
- 2026-12-03: **Story 7.2** on `workbench/epic-7-2-workspace`: `GET /api/admin/projects/{id}` (D-02) and `/admin/projects/{id}` workspace overview + properties, 2 s poll, Reprocess when stuck (DV-6 copy); `admin.openProject/projectStatus/allowances` page objects. `bin/test` 2289 passed (1 existing SafeNextTest warning); `bin/ui-test` clean (272 unit); browser admin-workspace/admin-queue/ui-shells 80 passed. Parity on Laravel: J12 passes on Laravel with Messages/Concepts opening SIMULATED (page object posts read-state; no Laravel screen yet) (1 passed; 7.10/7.5a remove the simulation), `@admin --only D-02` 2 passed. Not run: Next side, full gates, full browser suite. Story 7.2 review; D-01/D-02 In progress (not Verified).
- 2026-12-03: **Story 7.1 UI half** on `workbench/epic-7-1-queue-ui`: `/admin` Queue page, admin `/dashboard` redirect, `admin.queue()` page object. `bin/test` 2281 passed; `bin/ui-test` clean; `admin-queue.spec.ts` 14 passed (own stack 18087). Critic round 1 fixes: admin title with short id, client line, relative activity, APPROVED label. `bin/ui-test` clean; `admin-queue.spec.ts` 14 passed (18087). Parity J12 run on Laravel: passes `admin.queue()` assertions, stops at `openProject` (7.2). Story 7.1 in-progress; inventory D-01 UI half built, not Verified. Client-record-missing: API inner join, FK cascades on delete, so unreachable; UI warns if clientName is null.
- 2026-12-03: **Story 7.1 API half** on `workbench/epic-7-1-queue-api` (D-01 `GET /api/admin/projects`, additive `?view=queue`). `bin/test` clean (2276 passed, 7395 assertions, 1 warning); parity `@admin&@api --only "D-01 projects list"` 3 passed on Laravel. UI half (queue screen, `admin.queue()`) open; inventory D-01 stays In progress.
- 2026-11-23: **Epic 5 integrated** on `workbench/epic-5-integrate` (from `workbench/5-b-upsell` e5e0932, merged `workbench/4-integrate` 361fd02). Gate on `lf-wb4` (removed with `down -v`): Pint, Larastan, Pest 2127 passed (6269 assertions, 1 warning), `test:unit` 227 pass, typecheck and lint clean, browser `checkout-success` + `auth-screens` 36 passed. Fixes: DV-26 drops `adminSessionId`; `Pages/Checkout/Success.tsx` lint purity error (timer, not `Date.now`). Not run: Next parity, live Stripe, full browser suite.
- 2026-11-22: Epic 3 integrated on `workbench/epic-3-integrate` (3-1-store, 3-2-uploads, 3-4-images; stories 3.1-3.4 all `review`). `bin/test` (Pint, Larastan 9, Pest): 1664 passed, 1 failed (4567 assertions): `RateLimitsRaceTest` checkout mode, `retryAfterSeconds` 901 > 900, a real defect in `RateLimits::consumeAllOrNothing` (clock read before the row locks, so a denied waiter could report a window longer than the cap), now fixed (clock raised to the latest window start after the locks); the test is unchanged. **Re-run after the fix (integrator, own stack): Pest 1665 passed, 0 failed (4577 assertions).** Vitest `npm run test:unit`: 221 passed, 0 failed (design-lint now clean). Integration fixes: `UploadCorpus` now streams the 10 MiB image cases (corpus peak 28 MB; the whole suite peaks ~135 MB, so `bin/test` runs Pest with `-d memory_limit=256M`, not in phpunit.xml); mail layout reads its original palette from `MailTheme` (rendering unchanged; tokens come in 4.4). Not run: parity, browser, CI.

- 2026-11-22: **Epic 2 integrated** on `workbench/epic-2-integrate` (from `workbench/schema` `4e323ee`; merged 2-2-models, 2-4-tx, 2-3-state, 2-5-limits, 2-6-seed, 2-7-mail, `--no-ff`). One `bin/test` on `lf-wb9` (stack removed with `down -v`): Pint clean, check-agents-guide ok, Larastan level 9 `[OK] No errors`, Pest **1299 passed (3715 assertions)**. Integration fix: `tests/Arch/RateLimitsTest.php` allows `Models/AuthRateLimit.php` (2.2 model pins the limits connection). Owner decisions marked decided; ADR-029 added. Not run: Next parity, `bin/ui-test`, `bin/browser-test`, CI.
- 2026-11-22: **Workbench builder "2-6-seed": story 2.6 → review** on `workbench/2-6-seed` (stacked on `workbench/2-2-models`). `parity:seed` + guard, shared seed-facts SQL, parity-marker overlay service, `seed.ts` Laravel branch; `bin/test` 516 passed; Next comparison left to the owner; stack `lf-wb7` removed.
- 2026-11-22: **Workbench's first Epic 2 run reviewed for tokens.** It used 41M tokens in about 3 hours, 95% of the cost on Opus. Results: 2.1–2.6 at review on `workbench/*` branches, 2.7 has a story file only, 2.4 is waiting on the owner about timeouts and retries. Workbench `72da5ae` fixes this: routing, a limit of 3 agents busy and 1 on Opus, output caps, per-role reading, pointer briefs, cache-write accounting. Brief §3a added.
- 2026-11-22: **Workbench builder "2-2-models": story 2.2 → review** on `workbench/2-2-models` (stacked on `workbench/schema`). 20 models, `ProjectPolicy`/`ConceptPolicy`, client concept scope + arch test; `bin/test` 463 passed; stack `lf-wb3` removed.
- 2026-11-22: **Workbench builder "2-3-state": story 2.3 → review** on `workbench/2-3-state` (stacked on `workbench/schema` `4e323ee`). `App\Domain\ProjectState` enum + `ProjectTransitions`/`ProjectTimeline`/`ProjectStatus`, all 606 shared-fixture cases via a read-only compose mount; `bin/test` 1033 passed on `lf-wb5` (removed after the gates). See story 2.3 Conversion record.
- 2026-11-22: **Workbench builder "2-5-limits": story 2.5 → review** on `workbench/2-5-limits` (from `workbench/schema` `4e323ee`). `RateLimits` on `pgsql_limits` (auth + checkout modes, two-connection guard), ledger #79 ported; `bin/test` 450 passed after critic 4430 fixes (checkout create-or-lock race, SKIP LOCKED prune); stack removed after the gates. Owner: ADR-009 *Consequences* note not made (accepted ADR). See story 2.5 Conversion record.
- 2026-11-21: **Workbench builder "schema": story 2.1 → review** on `workbench/schema` (was `workbench/2.1`). Migrations, `db:grants`, DB guards, harness; `bin/test` 403 passed; stack `lf-wb1` removed after the gates. See story 2.1 Conversion record.
- 2026-11-21: **"schema": critic review fixes for 2.1** (still `review`): AGENTS §2 migrate row adds `db:grants`; admin-flag trigger hardened against a temporary `pg_class` (deviation from Next, DECISIONS) + `RuntimeRoleTest` asserts no `TEMP`; AC 7 code corrected to `23001`; ASSUMPTIONS narrowed; O-06 notes the Epic 9 deploy step. `bin/test` 403 passed (1161 assertions), split 370 + 33. CI not dispatched (owner's call); `composer.json` `setup` still migrates without `db:grants` (open item).

- 2026-11-21: **Moved to the owner's Mac; Epic 2 handed to Workbench.** OrbStack installed (a full disk had corrupted the first builds); portal baseline matches (318/217/260). Story 2.1 decisions: Laravel conventions (owner). Fixed Linux paths (`_bmad/*.json|yaml`, protocol, RESUME). Workbench profile and builder-stack setup rewritten for the portal and tested; brief `briefs/workbench-epic-2.md`. Push fixed: `gh` signed in as gericomaverick, `origin` HTTPS, repo-local credential helper (global git config untouched).

- 2026-11-21: **Story 2.1 created (ready-for-dev).** `stories/2-1-schema-migrations-and-roles.md`: 22-table checklist from the Next SQL, trigger/checks/grants, `db:grants`, owner-migrating test harness, 10 open questions with recommendations.

- 2026-11-20: **Story 1.9 merged; Epic 1 done.** Shells (TabNav as a nav of links, More overflow on phones), design lint (pixel font size, gradients), ESLint 9, CI `ui` and `lighthouse` jobs. First CI run: the `ui` axe check flaked on a fading dialog, so every axe run now waits for animations (`b353a1c`, 280/280 over 10 repeats). All portal jobs green.

- 2026-11-20: CI green on the 1.8c merge (portal: laravel-ci + audit; parity: next + laravel). Launched 1.9, the last Epic 1 story.

- 2026-11-20: **Story 1.8c merged** (route, route-test and contrast conflicts kept both sides). Card/Panel, Tabs (Radix 1.2.1), concept card/gallery/viewer, PrivateImage, FileCard, UploadDropzone (Next's real limits), Thread, DataTable, PropertiesPanel, `usePolling` (backoff, hidden-tab pause). Merged main: Pest 317, ui-test 215/215, browser 208/208.

- 2026-11-20: **Story 1.8b merged.** TurnBanner (11 states + 3 celebrations), StatusPill, StageTracker (Next's `buildTimeline`, 84/84 fixture), AllowanceMeter, EmptyState, Skeleton; `/dev/ui/status`. Merged main: Pest 316, ui-test 150/150, browser 144/144. **Owner:** review the banner copy (`resources/js/lib/status.ts` `BANNER_COPY`).

- 2026-11-20: parity.yml skips docs-only pushes and cancels superseded runs (`9221417`). Card/Panel and Tabs added to 1.8c (`1b12199`). Launched 1.8b and 1.8c in parallel, each with its own catalogue sub-page so the baselines don't clash. Parity on the 1.4 merge: next and laravel both green.

- 2026-11-20: **Story 1.8a merged** (routes conflict: both dev routes in one local/testing block; the production test now also checks `/dev/client-address` is absent). 16 primitives (Radix for Dialog/Sheet/Menu/Select only), `/dev/ui` catalogue, lazy page chunks, 32 baselines. Merged main: Pest 315, ui-test 98/98, browser 96/96.

- 2026-11-20: **Story 1.4 merged.** Global origin guard, `/api/*` out of CSRF, arch tests, `laravel-stack.mjs`, a `laravel` job in parity.yml (X-01 cells 180/180; `converted-tags.txt` empty until endpoints exist). On merge: TrustedClientAddress moved before the guard (`72909a1`). Also fixed: 1.5's invalid YAML step name (`ae8314d`). Merged main: Pest 313 passed. The arch test found Laravel's local-disk `serve` route; turned off.

- 2026-11-20: **Story 1.5 merged.** Full client-address port (7/7 Next cases, Node `isIP`/`trim` parity), `TrustProxies` removed (verified: it trusts `*` on `*.on-forge.com`), dev nginx overwrites `CF-Connecting-IP`. Merged main: Pest 238 passed, ui-test 55/55.

- 2026-11-20: Launched 1.4, 1.5 and 1.8a in parallel worktrees. CI green on GitHub (parity + portal, `afc3317`).

- 2026-11-20: `gh` is installed and authed (gericomaverick), so the parent can watch CI. First GitHub runs: `parity.yml` 10/11 green (1 J11 redirect race); `portal.yml` audit failed (no `.env`, so APP_ENV=production and the 1.3 boot validator refused). Fixed in `afc3317`; portal.yml now green (laravel-ci + audit).

- 2026-11-20: **Story 1.7 merged** (README/TestCase conflicts resolved). Tokens light/dark, no-flash theme, self-hosted Inter/Geist Mono/Sfizia (woff2), DisplayTitle, design lint. Also fixed: `@viteReactRefresh` was missing (no page had ever rendered in dev), Vite port for parallel stacks. Merged main: Pest 192, ui-test 55/55, browser 18/18. **All five parallel stories are merged.**

- 2026-11-20: **Story 1.1b merged.** `portal.yml` (laravel-ci, audit, log grep), `security:check`, digest pins. On merge: the 1.3 env scan false-positived on 1.1b's regex string; narrowed it (still catches `'x'.env()`). Per-project php image tag; `expose_php=Off`, `server_tokens off`. Merged main: Pest 190 passed. First `portal.yml` GitHub run unchecked.

- 2026-11-20: **Story 1.6 merged** (ErrorCodes conflict resolved as the union of both lists). Security headers, error envelope, `auth.json` boundary, log scrubber. Merged main: Pest 180 passed. Parity smoke is blocked until `/login` exists (Epic 4).

- 2026-11-20: Cleanup (owner OK): removed 13 Epic 0 worktrees and 26 `story/*` / `worktree-agent-*` branches, each checked with `git cherry` (0.2 and 0.6a are in main as `7079975` / `094dfd1`). Untouched: `workbench/*`, `design/*`, `logo-fountain-test`.

- 2026-11-20: **Story 1.3 merged.** Canonical origin, `RequireCanonicalOrigin` (503 `PUBLIC_SITE_URL_REQUIRED`), `EnsureAuthAvailable` (503 `AUTH_UNAVAILABLE`), production boot fails on a shared DB role, `proxy:preflight`. Merged main: Pest 126 passed. Follow-ups: 1.4 (Origin/Referer), 1.5 (full client-address table), Epic 4 (middleware order), Epic 9 (preflight in deploy), 5.1 (price IDs).

- 2026-11-20: **Story 1.2 merged.** `apps/portal/AGENTS.md` (every §5 rule, the DoD variants, how to run things), `project-context.md`, and the `bin/check-agents-guide` drift check in `bin/test`.

- 2026-11-20: Launched 1.1b, 1.2, 1.3, 1.6 and 1.7 in parallel worktrees. Compose ports are configurable (`8586e63`).

- 2026-11-20: **Story 1.1a done** (`7d34116`, `.gitkeep` fix). Fresh clone: `/up` 200; Pint, Larastan 9 and Pest 5/5 pass. Framework pinned ^13.40 (advisory on 13.39); Inertia on the 3.5.2/3.9.1 fallbacks until 2026-11-23. Replaced the skeleton's Boost AGENTS/CLAUDE files. CI workflow pushed (`422cfc7`).

- 2026-11-19: **Epic 0 done.** Baseline: 3 consecutive green runs (727/727/727). apps/web typecheck fixed (0.4 test typing). The CI workflow awaits the owner's OK to push.

- 2026-11-19: The lease fix cut a full run from 41 to 12.6 min (726 pass, 1 fail). The J4 image-cache flake was fixed (`ddd85fd`, 5/5 green). **Baseline restarted** (scratchpad `baseline4.log`).

- 2026-11-19: The baseline failed twice at the end of the queue (9 DB lease timeouts per run). Fixed: lease fixture timeout (`6178dea`); idle workers holding file-scoped shared leases (`bed6ea2`). **Baseline restarted** (scratchpad `baseline3.log`; same commands as below).

- 2026-11-19: Dry run 708 pass / 14 fail. Root causes fixed (`db9801f`): blocking spawn froze the webhook forwarder, unbounded networkidle waits, the J4 F-15 race. **3-run baseline started in the background** (log: session scratchpad `baseline.log`; if the session restarts, re-run with `node scripts/next-stack.mjs --repeat 3 -- --grep-invert "@disruptive|@stripe-live-test"`, then `"@disruptive" --repeat 3 -- --workers=1`).

- 2026-11-19: Added `RESUME.md` (restart checklist) and a repo-root `CLAUDE.md` pointer.

- 2026-11-19: The owner accepted the architecture: all 28 ADRs → Accepted.

- 2026-11-19: 0.9: FIFO DB lock queue (30 min timeout), J13 race fix, dev warm-up. Full-suite dry run in progress.

- 2026-11-19: 0.8e merged. DV-15 tests written. Coverage 108/108 rows, 15/15 DVs (strict).

- 2026-11-19: Owner approved DV-15 (F-16 webhook hopeless-retry fix) and confirmed DV-14.

- 2026-11-19: 0.9 started. `npm run coverage` (`tests/parity/scripts/coverage.mjs`) gives 104/108 rows and 5/14 DV rows. 19 Laravel-only destinations are in `fixtures/laravel-only-destinations.json`. Open: K-13 and the DVs (0.8e), and D-04, D-10, X-16 (0.9 tests).

- 2026-11-19: 0.8d merged. All 18 journeys are green on Next. 4 new scenarios (draft-concept, finals-ready-no-approval, stale-hold, admin-queue).

- 2026-11-19: 0.8c merged (journeys 7–11). All customer journeys J1–J11 are green on Next.

- 2026-11-19: 0.8b merged (journeys 3–6). Sub-agent branch pushes are denied by permissions, so work goes via main.

- 2026-11-19: 0.8b/c/d cut off by the usage limit again, then resumed with instructions to push their story branches as they go.

- 2026-11-19: 0.8a merged. One DB lock for all specs; combined 12-worker run 433 passed, 0 failed.

- 2026-11-19: 0.7d merged (all 0.7 contract suites done). The DV-7 wording now uses the route's own missing-concept response.

- 2026-11-19: 0.7d and 0.8a were cut off by an account usage limit, then resumed after it reset.

- 2026-11-19: 0.7b merged. **F-17: admin replies return 500 in Next** (trigger blocks the `isAdmin` upsert) → DV-14 fix in Laravel.

- 2026-11-19: 0.5 merged. F-16 raised (webhook retries forever on some failures; owner decision before 5.5).

- 2026-11-19: 0.7a merged. 4 auth corrections added to `brownfield/auth-and-security.md`. Gotcha: `next dev --webpack` is needed in worktrees.

- 2026-11-19: 0.7c merged. 6 Next-vs-doc corrections added to `brownfield/api-admin.md`.

- 2026-11-19: 0.6a merged (267 upload cases, 268 Next tests; Laravel ZIP cap differences recorded).

- 2026-11-19: All 5 running agents (0.5, 0.6a, 0.7a, 0.7b, 0.7c) were cut off by an account usage limit and resumed after it reset. If any story looks half-done, check its worktree under `.claude/worktrees/`.

- 2026-11-19: 0.2 merged (offline stack; SeaweedFS conditional PUT verified).

- 2026-11-18: 0.6b merged (rule fixtures, 933 cases).
- 2026-11-18: 0.4 done (seed verified: login, snapshot, tenancy 404).
- 2026-11-18: 0.3 done (Next seams a–c, inert unless PARITY_MODE=1).
- 2026-11-18: 0.1 done (parity scaffold, smoke green on Next). Next agent-nudge workaround.

- 2026-11-18: Readiness fixes applied. Epics v2. Sprint plan. Baseline re-verified (722 tests).

- 2026-11-18: PRD validation fixes. Epics and stories (74). Readiness check delegated.

- 2026-11-18: Hosting/backup/Cloudflare decisions. Architecture plus 28 ADRs. DV-13.

- 2026-11-18: Product brief and UX spec drafted. Design directions page. F-15/DV-12. Research delegated.

- 2026-11-18: Findings ruled → DV- deviations. Redesign added to scope (UX phase, behavioural parity, page objects).

- 2026-11-18: Phase 0 deep scan of apps/web, `brownfield/` docs, test-port ledger, inventory v2, findings F-1…F-14.

- 2026-11-18: Owner resolved D1–D8. Plan bumped to v0.2.

- 2026-11-18: Migration plan v0.1 drafted in `docs/laravel-migration/`.
