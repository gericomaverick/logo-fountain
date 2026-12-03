// Story 7.2 (D-02, FR36): the admin workspace overview's pure logic. The snapshot is Next's getProjectSnapshot body,
// served by GET /api/admin/projects/{id} (App\Queries\ProjectSnapshot), the same as the page's first render.
// No value imports: tests/js runs this file under plain node (type imports are stripped).
import type { SignedImage } from '@/lib/media';
import type { EntitlementUsage, TimelineItem } from '@/lib/status';

export type AdminConcept = { id: string; number: number; status: string; revisionVersion: number; imageUrl?: string | null; imageKey?: string };
export type AdminRevisionRequest = {
    id: string;
    status: string;
    body: string;
    createdAt: string;
    concept: { id: string; number: number } | null;
    user: { id: string; email: string | null; fullName: string | null };
};
export type AdminSnapshot = {
    projectId: string;
    status: string;
    overviewStatus?: string | null;
    primaryCta?: string | null;
    packageCode: string;
    timeline: TimelineItem[];
    clientContact: { fullName: string | null; email: string | null } | null;
    createdAt: string;
    updatedAt: string;
    entitlementUsage: { concepts: EntitlementUsage; revisions: EntitlementUsage };
    concepts: AdminConcept[];
    revisionRequests: AdminRevisionRequest[];
    latestBrief: { answers?: { brandName?: string } } | null;
    latestOrder: { id: string; status: string; stripeCheckoutSessionId: string | null; createdAt: string } | null;
    stuck: boolean;
    stuckReason: string | null;
    hasNewMessages?: boolean;
    hasNewConcepts?: boolean;
};

/** A body from the API, or null when it isn't a snapshot (the poll then counts a failure). */
export function parseSnapshot(body: unknown): AdminSnapshot | null {
    const s = (body as { snapshot?: unknown } | null)?.snapshot as Partial<AdminSnapshot> | undefined;
    return s && typeof s.projectId === 'string' && typeof s.status === 'string' && Array.isArray(s.concepts) && Array.isArray(s.revisionRequests) ? (s as AdminSnapshot) : null;
}

/** The queue's title rule: brand, a middle dot and the short id, or "Project" and the short id before a brief names it. */
export function workspaceTitle(projectId: string, snapshot: Pick<AdminSnapshot, 'latestBrief'>): string {
    const brand = snapshot.latestBrief?.answers?.brandName?.trim() ?? '';
    const shortId = projectId.slice(0, 8);
    return brand ? `${brand} · #${shortId}` : `Project #${shortId}`;
}

/** Next's overviewStatus fallback (page.tsx:302); the page labels it with admin-queue's statusLabel. */
export function overviewState(snapshot: Pick<AdminSnapshot, 'overviewStatus' | 'status'>): string {
    return snapshot.overviewStatus ?? snapshot.status;
}

/** Next's getPendingFeedbackCountForLatestConcept: requested feedback on the newest concept (concepts come newest first). */
export function pendingFeedbackForLatest(snapshot: Pick<AdminSnapshot, 'concepts' | 'revisionRequests'>): number {
    const latest = snapshot.concepts[0]?.id;
    if (!latest) return 0;
    return snapshot.revisionRequests.filter((r) => r.concept?.id === latest && r.status === 'requested').length;
}

/** Revision requests not yet delivered (page.tsx:304), oldest first so the longest wait reads first. */
export function outstandingRequests(snapshot: Pick<AdminSnapshot, 'revisionRequests'>): AdminRevisionRequest[] {
    return snapshot.revisionRequests.filter((r) => r.status !== 'delivered').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Undelivered requests per concept id (the concept card's "n pending revision requests"). */
export function pendingByConcept(snapshot: Pick<AdminSnapshot, 'revisionRequests'>): Record<string, number> {
    const out: Record<string, number> = {};
    for (const r of snapshot.revisionRequests) if (r.status !== 'delivered' && r.concept) out[r.concept.id] = (out[r.concept.id] ?? 0) + 1;
    return out;
}

export type PendingCue = { key: 'feedback' | 'revisions' | 'messages' | 'concepts' | 'stuck'; text: string };

/**
 * What's waiting on the admin, in the queue's urgency order (feedback, unread, stuck). "messages" and "concepts" are the
 * thread cues: which conversation has activity the admin hasn't seen (the client thread, or concept feedback/updates).
 */
export function pendingCues(snapshot: AdminSnapshot): PendingCue[] {
    const cues: PendingCue[] = [];
    const feedback = pendingFeedbackForLatest(snapshot);
    if (feedback > 0) cues.push({ key: 'feedback', text: `Latest concept has ${feedback} pending feedback ${feedback === 1 ? 'request' : 'requests'}` });
    const open = outstandingRequests(snapshot).length;
    if (open > 0) cues.push({ key: 'revisions', text: `${open} revision ${open === 1 ? 'request' : 'requests'} not yet delivered` });
    if (snapshot.hasNewMessages) cues.push({ key: 'messages', text: 'Unread client message in the project thread' });
    if (snapshot.hasNewConcepts) cues.push({ key: 'concepts', text: 'New concept activity you haven’t seen' });
    if (snapshot.stuck) cues.push({ key: 'stuck', text: `Stuck: ${snapshot.stuckReason ?? 'Needs manual intervention.'}` });
    return cues;
}

/** "NEEDS_CONTACT" → "Needs contact" (Next lower-cases and capitalises, page.tsx:540). */
export function orderStatusLabel(status: string | null | undefined): string {
    if (!status) return 'None';
    const text = status.toLowerCase().replace(/_/g, ' ');
    return text.charAt(0).toUpperCase() + text.slice(1);
}

export function packageLabel(code: string): string {
    return code ? code.charAt(0).toUpperCase() + code.slice(1) : 'Not set';
}

/** en-GB date and time, or null. */
export function formatDateTime(iso: string | null | undefined): string | null {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }).format(d);
}

export function conceptImage(concept: AdminConcept): SignedImage | null {
    // lib/concepts' signed(): both or nothing, so <PrivateImage> can key on imageKey (DV-12).
    return concept.imageUrl && concept.imageKey ? { url: concept.imageUrl, imageKey: concept.imageKey } : null;
}

export type ReprocessResult = { ok: true; deduped: boolean } | { ok: false; message: string };

/** The reprocess response as one line for the toast or the alert (DV-6: the customer and admin emails go out once). */
export function reprocessMessage(result: ReprocessResult): string {
    if (!result.ok) return result.message;
    return result.deduped
        ? 'That checkout was already fulfilled. Access is checked and no email was sent twice.'
        : 'Checkout reprocessed. The project is set up and the customer has been emailed.';
}

// Story 7.3 (D-03, X-07): hold, cancel and resume. Mirrors App\Domain\ProjectState's transitions for the three
// targets the status endpoint accepts; the server stays the authority (409 INVALID_HOLD_RESUME on anything else).
export type StatusAction = 'hold' | 'cancel' | 'resume';

const FLOW_STATES = ['AWAITING_BRIEF', 'BRIEF_SUBMITTED', 'IN_DESIGN', 'CONCEPTS_READY', 'REVISIONS_IN_PROGRESS', 'AWAITING_APPROVAL', 'FINAL_FILES_READY', 'DELIVERED'];

/** The status actions offered for a project status, in display order. */
export function statusActions(status: string): StatusAction[] {
    if (status === 'ON_HOLD') return ['resume', 'cancel'];
    if (!FLOW_STATES.includes(status)) return [];
    return status === 'DELIVERED' ? ['hold'] : ['hold', 'cancel'];
}

/** The request body's `status` for an action. */
export function statusTarget(action: StatusAction): 'ON_HOLD' | 'CANCELLED' | 'RESUME' {
    return action === 'hold' ? 'ON_HOLD' : action === 'cancel' ? 'CANCELLED' : 'RESUME';
}

export const REASON_MAX = 500;

/** The reason field's error, or null when it can be sent: 1-500 characters after trimming (the server counts UTF-16 units, as JS does). */
export function reasonError(reason: string): string | null {
    const trimmed = reason.trim();
    if (!trimmed) return 'Enter a reason.';
    if (trimmed.length > REASON_MAX) return `Keep the reason to ${REASON_MAX} characters or fewer.`;
    return null;
}

/** The fallback when a failed status change returns no readable error (Next: "Cannot safely resume project"). */
export function statusActionFallback(action: StatusAction): string {
    return action === 'resume' ? 'Cannot safely resume project' : action === 'hold' ? 'Cannot put the project on hold' : 'Cannot cancel the project';
}
