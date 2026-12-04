<?php

namespace App\Support;

/**
 * The fixed list of legacy API error codes (architecture §4.2, §6), mirrored by resources/js/lib/errors.ts.
 * Values are byte-for-byte the Next.js codes; the parity contract tests assert on them.
 * One constant per entry, sorted, value = name, so parallel stories merge cleanly.
 */
final class ErrorCodes
{
    public const AUTH_FAILED = 'AUTH_FAILED';

    /** 503: production auth without a trusted client address (A-17, `lib/auth/http.ts:16`). */
    public const AUTH_UNAVAILABLE = 'AUTH_UNAVAILABLE';

    /** 404 (400 on revision requests): a concept that doesn't exist or isn't client-visible (DV-7, ADR-020). */
    /** 500: Stripe refused or failed to create the Checkout Session (K-01, `checkout/start/route.ts:67-70`). */
    public const CHECKOUT_SESSION_FAILED = 'CHECKOUT_SESSION_FAILED';

    /** 500: Stripe returned a session with no hosted URL (K-01, `checkout/start/route.ts:64`). */
    public const CHECKOUT_URL_MISSING = 'CHECKOUT_URL_MISSING';

    public const CONCEPT_NOT_FOUND = 'CONCEPT_NOT_FOUND';

    /** Story 6.8 (C-10, C-11). */
    public const INVALID_BODY = 'INVALID_BODY';

    /** Story 6.9 (C-12). */
    public const INVALID_CONCEPT_ID = 'INVALID_CONCEPT_ID';

    public const INVALID_COMMENT_BODY = 'INVALID_COMMENT_BODY';

    public const INVALID_PROJECT_STATUS_TRANSITION = 'INVALID_PROJECT_STATUS_TRANSITION';

    public const NO_REVISIONS_REMAINING = 'NO_REVISIONS_REMAINING';

    public const FORBIDDEN = 'FORBIDDEN';

    /** 400: every failed sign-in (A-01, `login/route.ts:7`). */
    public const INVALID_CREDENTIALS = 'INVALID_CREDENTIALS';

    /** 400: forgot-password without a plausible address (`forgot-password/route.ts:9`). */
    public const INVALID_EMAIL = 'INVALID_EMAIL';

    public const INVALID_KIND = 'INVALID_KIND';

    public const INVALID_ADDON_KEY = 'INVALID_ADDON_KEY';

    public const INVALID_UPGRADE_PATH = 'INVALID_UPGRADE_PATH';

    public const UNSUPPORTED_UPGRADE_PATH = 'UNSUPPORTED_UPGRADE_PATH';

    public const PRICE_NOT_CONFIGURED = 'PRICE_NOT_CONFIGURED';

    public const INVALID_JSON = 'INVALID_JSON';

    public const INVALID_FIRST_NAME = 'INVALID_FIRST_NAME';

    public const INVALID_LAST_NAME = 'INVALID_LAST_NAME';

    /** Story 5.4 (K-02/K-03): checkout status and send-link. */
    /** Story 5.6 (K-12, DV-23): admin reprocess. */
    public const CHECKOUT_SESSION_NOT_FOUND = 'CHECKOUT_SESSION_NOT_FOUND';

    public const STRIPE_UNAVAILABLE = 'STRIPE_UNAVAILABLE';

    public const CHECKOUT_SESSION_NOT_PAID = 'CHECKOUT_SESSION_NOT_PAID';

    public const MISSING_SESSION_ID = 'MISSING_SESSION_ID';

    public const NOT_FULFILLED = 'NOT_FULFILLED';

    public const MISSING_EMAIL = 'MISSING_EMAIL';

    public const EMAIL_UNAVAILABLE = 'EMAIL_UNAVAILABLE';

    public const AUTH_EMAIL_SEND_FAILED = 'AUTH_EMAIL_SEND_FAILED';

    /** 403: a mutation without canonical Origin/Referer provenance (X-01, `lib/request-origin.ts:103`). */
    public const INVALID_ORIGIN = 'INVALID_ORIGIN';

    /** 400: `package_code` is not one of the allowlisted codes (K-01, `checkout/start/route.ts:20-24`). */
    public const INVALID_PACKAGE = 'INVALID_PACKAGE';

    public const PAYLOAD_TOO_LARGE = 'PAYLOAD_TOO_LARGE';

    /** 404: not a member of the project's client (`lib/auth/require.ts:49-61`); never a 403. */
    public const PROJECT_NOT_FOUND = 'PROJECT_NOT_FOUND';

    /** Story 6.5/6.6 (C-06, C-07): brief draft and submit. */
    public const INVALID_MESSAGE_BODY = 'INVALID_MESSAGE_BODY';

    public const INVALID_AREA = 'INVALID_AREA';

    public const INVALID_BRIEF_PAYLOAD = 'INVALID_BRIEF_PAYLOAD';

    public const INVALID_BRIEF_DRAFT_PAYLOAD = 'INVALID_BRIEF_DRAFT_PAYLOAD';

    public const BRIEF_LOCKED = 'BRIEF_LOCKED';

    public const BRIEF_CONFLICT = 'BRIEF_CONFLICT';

    /** 503: the canonical origin can't be derived (X-04, `lib/request-origin.ts:97`). */
    public const PUBLIC_SITE_URL_REQUIRED = 'PUBLIC_SITE_URL_REQUIRED';

    public const RATE_LIMITED = 'RATE_LIMITED';

    public const FINAL_ZIP_NOT_AVAILABLE = 'FINAL_ZIP_NOT_AVAILABLE';

    public const FINAL_DOWNLOAD_CONFLICT = 'FINAL_DOWNLOAD_CONFLICT';

    public const STATUS_CHANGE_CONFLICT = 'STATUS_CHANGE_CONFLICT';

    public const UNAUTHORIZED = 'UNAUTHORIZED';

    public const WEAK_PASSWORD = 'WEAK_PASSWORD';

    public const SESSION_VERIFICATION_UNAVAILABLE = 'SESSION_VERIFICATION_UNAVAILABLE';

    /** Story 7.3 (D-03, `admin/projects/[id]/status/route.ts`). */
    public const DOMAIN_ACTION_REQUIRED = 'DOMAIN_ACTION_REQUIRED';

    public const INVALID_HOLD_RESUME = 'INVALID_HOLD_RESUME';

    /** 409: the serializable transaction could not commit (Prisma P2034/P2028 in Next). */
    public const LIFECYCLE_CONFLICT = 'LIFECYCLE_CONFLICT';

    public const MISSING_STATUS = 'MISSING_STATUS';

    public const REASON_REQUIRED = 'REASON_REQUIRED';

    /** Story 7.5a (D-05 upload, X-13): `admin/projects/[id]/concepts/route.ts` POST. */
    public const FILE_REQUIRED = 'FILE_REQUIRED';

    public const REQUEST_KEY_REQUIRED = 'REQUEST_KEY_REQUIRED';

    public const REQUEST_KEY_MISMATCH = 'REQUEST_KEY_MISMATCH';

    public const CONCEPTS_ENTITLEMENT_MISSING = 'CONCEPTS_ENTITLEMENT_MISSING';

    public const CONCEPT_ENTITLEMENT_EXHAUSTED = 'CONCEPT_ENTITLEMENT_EXHAUSTED';

    public const CONCEPT_PUBLICATION_CONFLICT = 'CONCEPT_PUBLICATION_CONFLICT';

    public const CONCEPT_PUBLICATION_UNCONFIRMED = 'CONCEPT_PUBLICATION_UNCONFIRMED';

    public const CONCEPT_UPLOAD_CLEANUP_FAILED = 'CONCEPT_UPLOAD_CLEANUP_FAILED';
}
