// Story 7.2: the admin workspace overview's pure logic (resources/js/lib/admin-project.ts). @unit. Run: npm run test:unit
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
    conceptImage,
    orderStatusLabel,
    outstandingRequests,
    overviewState,
    packageLabel,
    parseSnapshot,
    pendingByConcept,
    pendingCues,
    pendingFeedbackForLatest,
    reasonError,
    reprocessMessage,
    statusActionFallback,
    statusActions,
    statusTarget,
    workspaceTitle,
    type AdminRevisionRequest,
    type AdminSnapshot,
} from '../../resources/js/lib/admin-project.ts';

const req = (id: string, conceptId: string | null, status: string, createdAt: string): AdminRevisionRequest => ({
    id, status, body: id, createdAt, concept: conceptId ? { id: conceptId, number: Number(conceptId.slice(1)) } : null, user: { id: 'u', email: 'a@x.test', fullName: null },
});
const usage = { limit: 2, consumed: 1, reserved: 0, remaining: 1 };
const snap = (o: Partial<AdminSnapshot> = {}): AdminSnapshot => ({
    projectId: 'abcdef12-0000-4000-8000-000000000000', status: 'CONCEPTS_READY', overviewStatus: null, packageCode: 'professional', timeline: [],
    clientContact: null, createdAt: '', updatedAt: '', entitlementUsage: { concepts: usage, revisions: usage },
    concepts: [{ id: 'c2', number: 2, status: 'published', revisionVersion: 1 }, { id: 'c1', number: 1, status: 'published', revisionVersion: 1 }],
    revisionRequests: [], latestBrief: null, latestOrder: null, stuck: false, stuckReason: null, ...o,
});

describe('admin workspace logic', () => {
    test('parseSnapshot accepts {snapshot} and rejects anything else', () => {
        const s = snap();
        assert.equal(parseSnapshot({ snapshot: s }), s);
        assert.equal(parseSnapshot({ error: { message: 'x' } }), null);
        assert.equal(parseSnapshot({ snapshot: { projectId: 'x' } }), null);
        assert.equal(parseSnapshot(null), null);
    });

    test('title is "Brand · #short" or "Project #short"', () => {
        assert.equal(workspaceTitle('abcdef12-zz', snap({ latestBrief: { answers: { brandName: ' Northvale ' } } })), 'Northvale · #abcdef12');
        assert.equal(workspaceTitle('abcdef12-zz', snap()), 'Project #abcdef12');
    });

    test('overview status falls back to the project status', () => {
        assert.equal(overviewState(snap()), 'CONCEPTS_READY');
        assert.equal(overviewState(snap({ overviewStatus: 'APPROVED' })), 'APPROVED');
    });

    test('pending feedback counts only requested feedback on the newest concept (Next getPendingFeedbackCountForLatestConcept)', () => {
        const s = snap({ revisionRequests: [req('a', 'c2', 'requested', '2'), req('b', 'c2', 'in_progress', '1'), req('c', 'c1', 'requested', '1')] });
        assert.equal(pendingFeedbackForLatest(s), 1);
        assert.equal(pendingFeedbackForLatest(snap({ concepts: [] })), 0);
    });

    test('outstanding requests drop delivered ones, oldest first; counted per concept', () => {
        const s = snap({ revisionRequests: [req('new', 'c2', 'requested', '2026-11-03'), req('done', 'c2', 'delivered', '2026-11-01'), req('old', 'c1', 'in_progress', '2026-11-02'), req('none', null, 'requested', '2026-11-04')] });
        assert.deepEqual(outstandingRequests(s).map((r) => r.id), ['old', 'new', 'none']);
        assert.deepEqual(pendingByConcept(s), { c2: 1, c1: 1 });
    });

    test('pending cues in urgency order, each as words', () => {
        const s = snap({ revisionRequests: [req('a', 'c2', 'requested', '1'), req('b', 'c1', 'requested', '2')], hasNewMessages: true, hasNewConcepts: true, stuck: true, stuckReason: 'Order status is PENDING.' });
        assert.deepEqual(pendingCues(s).map((c) => c.key), ['feedback', 'revisions', 'messages', 'concepts', 'stuck']);
        assert.equal(pendingCues(s)[0]?.text, 'Latest concept has 1 pending feedback request');
        assert.equal(pendingCues(s)[1]?.text, '2 revision requests not yet delivered');
        assert.equal(pendingCues(s)[4]?.text, 'Stuck: Order status is PENDING.');
        assert.deepEqual(pendingCues(snap()), []);
    });

    test('labels: order status, package', () => {
        assert.equal(orderStatusLabel('NEEDS_CONTACT'), 'Needs contact');
        assert.equal(orderStatusLabel(null), 'None');
        assert.equal(packageLabel('professional'), 'Professional');
        assert.equal(packageLabel(''), 'Not set');
    });

    test('concept image needs both a URL and an imageKey (DV-12)', () => {
        assert.deepEqual(conceptImage({ id: 'c', number: 1, status: 'published', revisionVersion: 1, imageUrl: 'https://img.test/a?sig=1', imageKey: 'k' }), { url: 'https://img.test/a?sig=1', imageKey: 'k' });
        assert.equal(conceptImage({ id: 'c', number: 1, status: 'published', revisionVersion: 1, imageUrl: null }), null);
    });

    test('reprocess message says the customer is emailed once (DV-6)', () => {
        assert.match(reprocessMessage({ ok: true, deduped: false }), /customer has been emailed/);
        assert.match(reprocessMessage({ ok: true, deduped: true }), /no email was sent twice/);
        assert.equal(reprocessMessage({ ok: false, message: 'Checkout session not found' }), 'Checkout session not found');
    });
});

describe('status actions (story 7.3)', () => {
    test('offers hold and cancel in flow states, hold only once delivered, resume and cancel on hold, nothing when closed', () => {
        assert.deepEqual(statusActions('CONCEPTS_READY'), ['hold', 'cancel']);
        assert.deepEqual(statusActions('AWAITING_BRIEF'), ['hold', 'cancel']);
        assert.deepEqual(statusActions('DELIVERED'), ['hold']);
        assert.deepEqual(statusActions('ON_HOLD'), ['resume', 'cancel']);
        assert.deepEqual(statusActions('CANCELLED'), []);
        assert.deepEqual(statusActions('REFUNDED'), []);
        assert.deepEqual(statusActions('SOMETHING_ELSE'), []);
        assert.deepEqual(statusActions('concepts_ready'), []);
    });
    test('maps each action to the endpoint status', () => {
        assert.equal(statusTarget('hold'), 'ON_HOLD');
        assert.equal(statusTarget('cancel'), 'CANCELLED');
        assert.equal(statusTarget('resume'), 'RESUME');
    });
    test('requires a reason of 1-500 characters after trimming, counted as the server counts', () => {
        assert.equal(reasonError('   '), 'Enter a reason.');
        assert.equal(reasonError(`  ${'a'.repeat(500)}  `), null);
        assert.equal(reasonError('a'.repeat(501)), 'Keep the reason to 500 characters or fewer.');
        assert.equal(reasonError('😀'.repeat(250)), null);
        assert.equal(reasonError('😀'.repeat(251)), 'Keep the reason to 500 characters or fewer.');
    });
    test('falls back to a plain sentence per action', () => {
        assert.equal(statusActionFallback('resume'), 'Cannot safely resume project');
        assert.equal(statusActionFallback('hold'), 'Cannot put the project on hold');
        assert.equal(statusActionFallback('cancel'), 'Cannot cancel the project');
    });
});
