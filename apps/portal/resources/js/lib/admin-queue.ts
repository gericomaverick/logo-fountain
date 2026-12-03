// Story 7.1 UI (A-01, UX J6): the pure logic behind the admin Queue page. Framework-free so tests/js runs it.
// The API (GET /api/admin/projects?view=queue) already sections, orders and hrefs the rows; this only filters
// (Next's API has no search), words the reasons and picks "the top item".

export type QueueChip = { kind: 'feedback'; count: number } | { kind: 'messages' } | { kind: 'concepts' } | { kind: 'stuck'; reason: string | null };

export type QueueItem = {
    id: string;
    status: string;
    overviewStatus: string;
    packageCode: string;
    name: string | null;
    clientName: string | null;
    clientContact: { name: string; email: string } | null;
    pendingFeedbackCount: number;
    hasNewMessages: boolean;
    hasNewConcepts: boolean;
    stuck: boolean;
    stuckReason: string | null;
    chips: QueueChip[];
    href: string;
    latestActivityAt: string | null;
};

export type QueueSectionKey = 'needs-action' | 'in-progress' | 'delivered';
export type QueueData = {
    sections: Record<QueueSectionKey, QueueItem[]>;
    counts: Record<QueueSectionKey, number>;
    unreadMessages: number;
};

export const SECTION_ORDER: ReadonlyArray<{ key: QueueSectionKey; title: string }> = [
    { key: 'needs-action', title: 'Needs action' },
    { key: 'in-progress', title: 'In progress' },
    { key: 'delivered', title: 'Done' },
];

/** Narrow an unknown response body to QueueData, or null when it isn't one. */
export function parseQueue(body: unknown): QueueData | null {
    if (typeof body !== 'object' || body === null) return null;
    const b = body as Record<string, unknown>;
    const s = b['sections'];
    if (typeof s !== 'object' || s === null) return null;
    const sections = {} as Record<QueueSectionKey, QueueItem[]>;
    for (const { key } of SECTION_ORDER) {
        const list = (s as Record<string, unknown>)[key];
        if (!Array.isArray(list)) return null;
        sections[key] = list as QueueItem[];
    }
    const counts = { 'needs-action': sections['needs-action'].length, 'in-progress': sections['in-progress'].length, delivered: sections.delivered.length };
    return { sections, counts, unreadMessages: typeof b['unreadMessages'] === 'number' ? b['unreadMessages'] : 0 };
}

/** Next's admin title (lib/project-display-name.ts): brand, a dot, then # and the first 8 characters of the id; or "Project" and the same. */
export function itemTitle(item: Pick<QueueItem, 'name' | 'id'>): string {
    const shortId = item.id.slice(0, 8);
    const brand = item.name?.trim() ?? '';
    return brand ? `${brand} · #${shortId}` : `Project #${shortId}`;
}

/** Client name, then the primary contact as "name (email)", or the email alone when the two are equal (Next page.tsx:170). */
export function clientLine(item: Pick<QueueItem, 'clientName' | 'clientContact'>): string {
    const parts = [item.clientName ?? 'Unknown client'];
    const c = item.clientContact;
    if (c) parts.push(c.name === c.email ? c.email : `${c.name} (${c.email})`);
    return parts.join(' · ');
}

/** Next's relativeTime (components/ui.tsx:92). */
export function relativeTime(date: Date, now: Date = new Date()): string {
    const seconds = Math.round((date.getTime() - now.getTime()) / 1000);
    const steps: Array<[Intl.RelativeTimeFormatUnit, number]> = [
        ['year', 31_536_000],
        ['month', 2_592_000],
        ['week', 604_800],
        ['day', 86_400],
        ['hour', 3_600],
        ['minute', 60],
    ];
    const fmt = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
    for (const [unit, size] of steps) {
        if (Math.abs(seconds) >= size) return fmt.format(Math.round(seconds / size), unit);
    }
    return 'just now';
}

/** Case-insensitive match on title, client name, client email and package. Empty query matches everything. */
export function matchesSearch(item: QueueItem, query: string): boolean {
    const q = query.trim().toLowerCase();
    if (q === '') return true;
    return [item.name, item.clientName, item.clientContact?.name, item.clientContact?.email, item.packageCode].some((v) => (v ?? '').toLowerCase().includes(q));
}

/** `status` is the API's display `status` (not `overviewStatus`, which the row label shows), or 'all'. */
export function filterQueue(data: QueueData, query: string, status: string): QueueData {
    const sections = {} as Record<QueueSectionKey, QueueItem[]>;
    for (const { key } of SECTION_ORDER) {
        sections[key] = data.sections[key].filter((i) => (status === 'all' || i.status === status) && matchesSearch(i, query));
    }
    return {
        sections,
        counts: { 'needs-action': sections['needs-action'].length, 'in-progress': sections['in-progress'].length, delivered: sections.delivered.length },
        unreadMessages: data.unreadMessages,
    };
}

/** The statuses worth filtering on, with the words the admin sees. */
export const STATUS_FILTER: ReadonlyArray<{ value: string; label: string }> = [
    { value: 'all', label: 'All statuses' },
    { value: 'AWAITING_BRIEF', label: 'Awaiting brief' },
    { value: 'BRIEF_SUBMITTED', label: 'Brief submitted' },
    { value: 'IN_DESIGN', label: 'In design' },
    { value: 'CONCEPTS_READY', label: 'Concepts ready' },
    { value: 'REVISIONS_IN_PROGRESS', label: 'Revisions in progress' },
    { value: 'AWAITING_APPROVAL', label: 'Awaiting approval' },
    { value: 'FINAL_FILES_READY', label: 'Final files ready' },
    { value: 'DELIVERED', label: 'Delivered' },
    { value: 'ON_HOLD', label: 'On hold' },
    { value: 'CANCELLED', label: 'Cancelled' },
    { value: 'REFUNDED', label: 'Refunded' },
];

/** Next's getProjectStatusLabel: the eleven states plus the overview-only APPROVED. */
export function statusLabel(status: string): string {
    if (status === 'APPROVED') return 'Approved';
    return STATUS_FILTER.find((s) => s.value === status && s.value !== 'all')?.label ?? status;
}

/** The reason chip's text. Never colour alone. */
export function chipLabel(chip: QueueChip): string {
    switch (chip.kind) {
        case 'feedback':
            return `${chip.count} pending feedback`;
        case 'messages':
            return 'New message';
        case 'concepts':
            return 'New concepts';
        case 'stuck':
            return 'Stuck order';
    }
}

/** The first row of the first section that has one (the API orders by urgency), or null. Needs action wins. */
export function topItem(data: QueueData): QueueItem | null {
    for (const { key } of SECTION_ORDER) {
        const first = data.sections[key][0];
        if (first) return first;
    }
    return null;
}

/** The first row needing action only, for the primary action. */
export function topNeedsAction(data: QueueData): QueueItem | null {
    return data.sections['needs-action'][0] ?? null;
}
