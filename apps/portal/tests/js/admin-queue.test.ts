// Story 7.1 UI: the admin Queue's pure logic (resources/js/lib/admin-queue.ts). @unit. Run: npm run test:unit
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { chipLabel, filterQueue, parseQueue, topItem, topNeedsAction, type QueueItem } from '../../resources/js/lib/admin-queue.ts';

const item = (id: string, o: Partial<QueueItem> = {}): QueueItem => ({
    id, status: 'IN_DESIGN', overviewStatus: 'IN_DESIGN', packageCode: 'essential', name: id, clientName: 'Client', clientContact: null,
    pendingFeedbackCount: 0, hasNewMessages: false, hasNewConcepts: false, stuck: false, stuckReason: null, chips: [], href: `/admin/projects/${id}`, ...o,
});
const body = {
    sections: {
        'needs-action': [item('Northvale', { status: 'CONCEPTS_READY', clientContact: { name: 'Sam', email: 'sam@x.test' } })],
        'in-progress': [item('Fernhill')],
        delivered: [item('Oldmill', { status: 'CANCELLED' })],
    },
    counts: { 'needs-action': 1, 'in-progress': 1, delivered: 1 },
    unreadMessages: 2,
};

describe('admin queue logic', () => {
    test('parseQueue accepts the API shape and rejects others', () => {
        assert.equal(parseQueue(body)?.unreadMessages, 2);
        assert.equal(parseQueue(null), null);
        assert.equal(parseQueue({ sections: { 'needs-action': [] } }), null);
    });
    test('search matches name, client email and package, case-insensitively', () => {
        const d = parseQueue(body)!;
        assert.equal(filterQueue(d, 'NORTH', 'all').counts['needs-action'], 1);
        assert.equal(filterQueue(d, 'sam@x', 'all').counts['needs-action'], 1);
        assert.equal(filterQueue(d, 'essential', 'all').counts['in-progress'], 1);
        assert.equal(filterQueue(d, 'nothing', 'all').counts.delivered, 0);
    });
    test('status filter is exact and combines with search', () => {
        const d = parseQueue(body)!;
        assert.equal(filterQueue(d, '', 'CANCELLED').counts.delivered, 1);
        assert.equal(filterQueue(d, '', 'CANCELLED').counts['needs-action'], 0);
        assert.equal(filterQueue(d, 'north', 'CANCELLED').counts.delivered, 0);
    });
    test('top item is the first needing action; topItem falls through', () => {
        const d = parseQueue(body)!;
        assert.equal(topNeedsAction(d)?.id, 'Northvale');
        const none = filterQueue(d, '', 'CANCELLED');
        assert.equal(topNeedsAction(none), null);
        assert.equal(topItem(none)?.id, 'Oldmill');
    });
    test('chip labels are words', () => {
        assert.equal(chipLabel({ kind: 'feedback', count: 2 }), '2 pending feedback');
        assert.equal(chipLabel({ kind: 'stuck', reason: null }), 'Stuck order');
    });
});
