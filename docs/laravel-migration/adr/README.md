# Architecture decision records

One decision per file. To change a decision, add a new ADR that supersedes it and mark the old one `Superseded by ADR-NNN`; never rewrite history. Detail and rationale live in `../architecture.md` and `../research-technical.md`.

| ADR | Title | Status |
|---|---|---|
| [001](ADR-001-laravel-13-on-php-8-5.md) | Laravel 13 on PHP 8.5 | Accepted |
| [002](ADR-002-inertia-v3-react-19-typescript.md) | Inertia v3 + React 19 + TypeScript | Accepted |
| [003](ADR-003-api-lives-in-the-web-middleware-group.md) | /api/* lives in the web middleware group | Accepted |
| [004](ADR-004-session-guard.md) | Session guard | Accepted |
| [005](ADR-005-7-day-absolute-session-cap-enforced-by-middlewar.md) | 7-day absolute session cap enforced by middleware | Accepted |
| [006](ADR-006-bcrypt-cost-12-with-bcrypt-limit-72.md) | bcrypt cost 12 with BCRYPT_LIMIT=72 | Accepted |
| [007](ADR-007-credential-fence.md) | Credential fence | Accepted |
| [008](ADR-008-strict-origin-referer-middleware-is-the-csrf-con.md) | Strict Origin/Referer middleware is the CSRF control for /api/* | Accepted |
| [009](ADR-009-rate-limits-port-the-postgres-bucket-table.md) | Rate limits port the Postgres bucket table | Accepted |
| [010](ADR-010-trusted-client-ip.md) | Trusted client IP | Accepted |
| [011](ADR-011-lifecycle-concurrency.md) | Lifecycle concurrency | Accepted |
| [012](ADR-012-schema-in-laravel-migrations.md) | Schema in Laravel migrations | Accepted |
| [013](ADR-013-two-db-roles.md) | Two DB roles | Accepted |
| [014](ADR-014-stripe.md) | Stripe | Accepted |
| [015](ADR-015-one-fulfilcheckout-action-plus-one-completefulfi.md) | One FulfilCheckout action plus one CompleteFulfilmentSideEffects action | Accepted |
| [016](ADR-016-r2-through-the-aws-sdk-for-php-v3-directly.md) | R2 through the AWS SDK for PHP v3 directly | Accepted |
| [017](ADR-017-upload-validators-ported-byte-for-byte-to-php.md) | Upload validators ported byte for byte to PHP | Accepted |
| [018](ADR-018-email-has-two-modes.md) | Email has two modes | Accepted |
| [019](ADR-019-queue.md) | Queue | Accepted |
| [020](ADR-020-client-concept-visibility.md) | Client concept visibility | Accepted |
| [021](ADR-021-snapshot-and-concept-payloads-add-a-stable-image.md) | Snapshot and concept payloads add a stable imageKey | Accepted |
| [022](ADR-022-design-system-as-code.md) | Design system as code | Accepted |
| [023](ADR-023-polling-kept.md) | Polling kept | Accepted |
| [024](ADR-024-hosting.md) | Hosting | Accepted |
| [025](ADR-025-backups.md) | Backups | Accepted |
| [026](ADR-026-observability.md) | Observability | Accepted |
| [027](ADR-027-security-headers-middleware.md) | Security headers middleware | Accepted |
| [028](ADR-028-ci.md) | CI | Accepted |
| [029](ADR-029-epic-2-consequences.md) | Epic 2 consequences for ADR-009, ADR-011 and ADR-018 | Accepted |
| [030](ADR-030-heroui-under-core-primitives.md) | HeroUI v3 under Button, Input, Select and Dialog (supersedes ADR-022's Radix Dialog part) | Accepted |
