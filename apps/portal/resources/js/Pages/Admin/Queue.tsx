import { Head, router } from '@inertiajs/react';
import { Inbox } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { Button } from '@/Components/ui/Button';
import { EmptyState } from '@/Components/ui/EmptyState';
import { Field } from '@/Components/ui/Field';
import { InlineAlert } from '@/Components/ui/InlineAlert';
import { Input } from '@/Components/ui/Input';
import { Link } from '@/Components/ui/Link';
import { Select } from '@/Components/ui/Select';
import { Skeleton } from '@/Components/ui/Skeleton';
import { AdminShell } from '@/Layouts/AdminShell';
import {
    chipLabel,
    clientLine,
    filterQueue,
    itemTitle,
    parseQueue,
    relativeTime,
    SECTION_ORDER,
    STATUS_FILTER,
    statusLabel,
    topNeedsAction,
    type QueueData,
    type QueueItem,
} from '@/lib/admin-queue';
import { logoutAndVerifySession } from '@/lib/auth';

/**
 * Story 7.1 UI (A-01, UX §5.2, J6): the admin Queue. Needs action / In progress / Done, each row one link with the
 * reasons it is there as text chips. Loaded from GET /api/admin/projects?view=queue. Next's page doesn't poll, so
 * neither does this one: "Refresh" re-reads. Search and the status filter run in the browser (the API has neither).
 */
type Props = { user: { name: string; email: string } };

const PACKAGE = (code: string) => code.charAt(0).toUpperCase() + code.slice(1);

export default function Queue({ user }: Props) {
    const [data, setData] = useState<QueueData | null>(null);
    const [failed, setFailed] = useState(false);
    const [loading, setLoading] = useState(true);
    const [query, setQuery] = useState('');
    const [status, setStatus] = useState('all');

    const load = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/projects?view=queue', { cache: 'no-store', headers: { Accept: 'application/json' }, credentials: 'same-origin' });
            const parsed = res.ok ? parseQueue(await res.json()) : null;
            if (parsed) {
                setData(parsed);
                setFailed(false);
            } else {
                setFailed(true);
            }
        } catch {
            setFailed(true);
        }
        setLoading(false);
    }, []);

    const refresh = () => {
        setLoading(true);
        void load();
    };

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from an external system; state is set after the await
        void load();
    }, [load]);

    const userMenu = {
        user,
        accountHref: '/account',
        onSignOut: () => void logoutAndVerifySession().then(() => router.visit('/login')).catch(() => undefined),
    };
    const shown = data ? filterQueue(data, query, status) : null;
    const top = shown ? topNeedsAction(shown) : null;
    const total = data ? data.counts['needs-action'] + data.counts['in-progress'] + data.counts.delivered : 0;
    const filtering = query.trim() !== '' || status !== 'all';

    return (
        <AdminShell area="queue" areaHrefs={{ queue: '/admin', health: '/admin/health' }} userMenu={userMenu}>
            <Head title="Queue" />
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl font-semibold text-fg">Queue</h1>
                {top ? (
                    <Link href={top.href} variant="standalone">
                        Open the top item
                    </Link>
                ) : null}
            </div>
            {failed ? (
                <InlineAlert tone="danger" title="The queue didn't load" announce action={<Button loading={loading} loadingLabel="Trying…" onClick={refresh}>Try again</Button>}>
                    Check your connection and try again.
                </InlineAlert>
            ) : null}
            {data ? (
                <>
                    <p className="text-sm text-fg-2" data-unread>
                        {data.unreadMessages === 0 ? 'No unread messages' : `${data.unreadMessages} unread ${data.unreadMessages === 1 ? 'message' : 'messages'}`}
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Search projects">
                            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
                        </Field>
                        <Field label="Status">
                            <Select options={STATUS_FILTER} value={status} onValueChange={setStatus} />
                        </Field>
                    </div>
                    <div className="flex items-center gap-3">
                        <Button size="sm" loading={loading} loadingLabel="Refreshing…" onClick={refresh}>
                            Refresh
                        </Button>
                    </div>
                </>
            ) : null}
            {!data && loading ? <Skeleton variant="list" what="the queue" count={4} /> : null}
            {shown && total === 0 ? (
                <EmptyState title="The queue is empty" icon={Inbox}>
                    There are no projects yet.
                </EmptyState>
            ) : null}
            {shown && total > 0 ? (
                <>
                    <p role="status" className="text-sm text-fg-3" data-results>
                        {filtering ? `${shown.counts['needs-action'] + shown.counts['in-progress'] + shown.counts.delivered} of ${total} projects match` : `${total} projects`}
                    </p>
                    {SECTION_ORDER.map(({ key, title }) => (
                        <section key={key} aria-labelledby={`q-${key}`} className="flex flex-col gap-2">
                            <h2 id={`q-${key}`} className="text-lg font-semibold">
                                {title} <span className="text-fg-3">({shown.counts[key]})</span>
                            </h2>
                            {shown.sections[key].length === 0 ? (
                                <p className="text-sm text-fg-3" data-empty={key}>
                                    {filtering ? 'No projects match.' : key === 'needs-action' ? 'Nothing needs action.' : 'Nothing here.'}
                                </p>
                            ) : (
                                <ul aria-label={title} className="flex flex-col divide-y divide-divider">
                                    {shown.sections[key].map((item) => (
                                        <Row key={item.id} item={item} />
                                    ))}
                                </ul>
                            )}
                        </section>
                    ))}
                </>
            ) : null}
        </AdminShell>
    );
}

function Row({ item }: { item: QueueItem }) {
    return (
        <li className="flex flex-col gap-1 py-3" data-project={item.id}>
            <Link href={item.href} variant="standalone">
                {itemTitle(item)}
            </Link>
            <p className="text-sm text-fg-2">
                {[PACKAGE(item.packageCode), statusLabel(item.overviewStatus)].join(' · ')}
            </p>
            <p className="text-sm text-fg-2" data-client>
                {clientLine(item)}
                {item.clientName === null ? <span className="text-warning"> · client record missing (deleted after the project was created)</span> : null}
            </p>
            {item.latestActivityAt ? (
                <time className="text-sm text-fg-3" dateTime={item.latestActivityAt} title={new Date(item.latestActivityAt).toLocaleString('en-GB')}>
                    {relativeTime(new Date(item.latestActivityAt))}
                </time>
            ) : null}
            {item.chips.length > 0 ? (
                <ul aria-label="Why it's here" className="flex flex-wrap gap-2">
                    {item.chips.map((c) => (
                        <li key={c.kind} className="rounded-full border border-divider px-2 text-xs text-fg-2" data-chip={c.kind}>
                            {chipLabel(c)}
                        </li>
                    ))}
                </ul>
            ) : null}
            {item.stuckReason ? <p className="text-sm text-fg-2" data-stuck-reason>{item.stuckReason}</p> : null}
        </li>
    );
}
