import { Head, router } from '@inertiajs/react';
import { Images } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { AllowanceMeter } from '@/Components/ui/AllowanceMeter';
import { Button } from '@/Components/ui/Button';
import { Card, Panel } from '@/Components/ui/Card';
import { EmptyState } from '@/Components/ui/EmptyState';
import { Field } from '@/Components/ui/Field';
import { InlineAlert } from '@/Components/ui/InlineAlert';
import { Input } from '@/Components/ui/Input';
import { PollingStatus } from '@/Components/ui/PollingStatus';
import { PrivateImage } from '@/Components/ui/PrivateImage';
import { PropertiesPanel } from '@/Components/ui/PropertiesPanel';
import { StageTracker } from '@/Components/ui/StageTracker';
import { usePolling } from '@/hooks/usePolling';
import { AdminShell } from '@/Layouts/AdminShell';
import {
    conceptImage,
    formatDateTime,
    orderStatusLabel,
    outstandingRequests,
    overviewState,
    packageLabel,
    parseSnapshot,
    pendingByConcept,
    pendingCues,
    reprocessMessage,
    workspaceTitle,
    type AdminSnapshot,
    type ReprocessResult,
} from '@/lib/admin-project';
import { statusLabel } from '@/lib/admin-queue';
import { logoutAndVerifySession } from '@/lib/auth';
import { apiError } from '@/lib/concepts';
import { POLL_INTERVALS } from '@/lib/polling';

/**
 * Story 7.2 (D-02, FR36, FR58; UX §14 "Admin Overview", J6/J7): the project workspace overview. Read-only plus Reprocess.
 * Status and next step, what's pending (feedback, outstanding revisions, unread thread cues, stuck), concepts with
 * their pending counts, the timeline; the properties column holds client, package, allowances and order/payment
 * with Reprocess when the checkout is stuck. Polls GET /api/admin/projects/{id} every 2 s (same body as the first
 * render); <PrivateImage> keeps each signed URL until its imageKey changes or it nears expiry (DV-12), so nothing
 * re-downloads. Section tabs list only screens that exist (Concepts, Messages, Brief, Files, Audit come with 7.3+).
 */
type Props = { projectId: string; snapshot: AdminSnapshot; user: { name: string; email: string } };

const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

export default function Project({ projectId, snapshot: initial, user }: Props) {
    const polling = usePolling<AdminSnapshot>({
        interval: POLL_INTERVALS.adminProject,
        initialData: initial,
        key: projectId,
        fetch: async (signal) => {
            const res = await fetch(`/api/admin/projects/${projectId}`, { signal, cache: 'no-store', headers: { Accept: 'application/json' }, credentials: 'same-origin' });
            const parsed = res.ok ? parseSnapshot(await res.json()) : null;
            if (!parsed) throw new Error(`snapshot ${res.status}`);
            return parsed;
        },
    });
    const snap = polling.data ?? initial;
    const title = workspaceTitle(projectId, snap);
    const userMenu = {
        user,
        accountHref: '/account',
        onSignOut: () => void logoutAndVerifySession().then(() => router.visit('/login')).catch(() => undefined),
    };

    return (
        <AdminShell
            area="queue"
            areaHrefs={{ queue: '/admin', health: '/admin/health' }}
            userMenu={userMenu}
            project={{ name: title, current: 'overview', hrefs: { overview: `/admin/projects/${projectId}` } }}
            properties={<Properties snap={snap} onReprocessed={polling.refresh} />}
        >
            <Head title={title} />
            <div className="flex flex-col gap-2">
                <h1 className="text-2xl font-semibold text-fg">{title}</h1>
                <p className="text-sm text-fg-2" data-overview-status data-status={snap.status}>
                    {statusLabel(overviewState(snap))}
                    {snap.primaryCta ? <span className="text-fg-3"> · Next: {snap.primaryCta}</span> : null}
                </p>
            </div>
            <PollingStatus reconnecting={polling.reconnecting} announcement={polling.announcement} refresh={polling.refresh} />
            <Pending snap={snap} />
            <Concepts snap={snap} />
            <Panel title="Progress">
                <StageTracker timeline={snap.timeline} label="Project progress" />
            </Panel>
        </AdminShell>
    );
}

function Pending({ snap }: { snap: AdminSnapshot }) {
    const cues = pendingCues(snap);
    const open = outstandingRequests(snap);
    return (
        <Panel title="What’s pending" id="pending">
            {cues.length === 0 ? (
                <p className="text-sm text-fg-2" data-empty="pending">
                    Nothing is waiting on you.
                </p>
            ) : (
                <ul aria-label="Waiting on you" className="flex flex-col gap-1 text-sm">
                    {cues.map((c) => (
                        <li key={c.key} data-cue={c.key}>
                            {c.text}
                        </li>
                    ))}
                </ul>
            )}
            {open.length > 0 ? (
                <div className="mt-4 flex flex-col gap-2">
                    <h3 className="text-base font-semibold">Outstanding revision requests</h3>
                    <ul aria-label="Outstanding revision requests" className="flex flex-col divide-y divide-divider">
                        {open.map((r) => (
                            <li key={r.id} className="flex flex-col gap-1 py-2 text-sm" data-request={r.id}>
                                <p className="text-fg-2">
                                    {r.concept ? `Concept ${r.concept.number}` : 'No concept'} · {r.user.fullName ?? r.user.email ?? 'Unknown client'} ·{' '}
                                    <time dateTime={r.createdAt}>{formatDateTime(r.createdAt)}</time>
                                </p>
                                <p className="whitespace-pre-wrap text-fg">{r.body}</p>
                            </li>
                        ))}
                    </ul>
                </div>
            ) : null}
        </Panel>
    );
}

function Concepts({ snap }: { snap: AdminSnapshot }) {
    const pending = pendingByConcept(snap);
    return (
        <Panel title={`Concepts (${snap.concepts.length})`}>
            {snap.concepts.length === 0 ? (
                <EmptyState as="h3" icon={Images} title="No concepts yet">
                    Published concepts appear here once the client can see them.
                </EmptyState>
            ) : (
                <ul aria-label="Concepts" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {snap.concepts.map((c) => {
                        const image = conceptImage(c);
                        const n = pending[c.id] ?? 0;
                        return (
                            <li key={c.id} className="flex" data-concept={c.number}>
                                <Card as="article" padding="none">
                                    <PrivateImage image={image} alt={`Concept ${c.number}, version ${c.revisionVersion}`} className="border-b border-divider" />
                                    <div className="flex flex-col gap-1 p-4 text-sm">
                                        <h3 className="text-base font-semibold">Concept {c.number}</h3>
                                        <p className="text-fg-2">
                                            Version {c.revisionVersion} · {c.status === 'approved' ? 'Approved' : 'Published'}
                                        </p>
                                        {n > 0 ? <p className="text-warning">{n} pending revision {n === 1 ? 'request' : 'requests'}</p> : null}
                                    </div>
                                </Card>
                            </li>
                        );
                    })}
                </ul>
            )}
        </Panel>
    );
}

function Properties({ snap, onReprocessed }: { snap: AdminSnapshot; onReprocessed: () => void }) {
    const contact = snap.clientContact;
    const order = snap.latestOrder;
    return (
        <>
            <PropertiesPanel
                title="Properties"
                properties={[
                    { key: 'status', label: 'Status', value: statusLabel(overviewState(snap)) },
                    { key: 'client', label: 'Client', value: contact ? (contact.fullName && contact.fullName !== contact.email ? `${contact.fullName} (${contact.email ?? 'no email'})` : (contact.email ?? 'No email')) : 'No client contact' },
                    { key: 'package', label: 'Package', value: packageLabel(snap.packageCode) },
                    { key: 'created', label: 'Created', value: formatDateTime(snap.createdAt) ?? '—' },
                    { key: 'updated', label: 'Updated', value: formatDateTime(snap.updatedAt) ?? '—' },
                    { key: 'project', label: 'Project id', value: snap.projectId, mono: true },
                ]}
            />
            <Panel title="Allowances" level={2}>
                <div className="flex flex-col gap-4">
                    <AllowanceMeter label="Concepts" noun={{ one: 'concept', many: 'concepts' }} usage={snap.entitlementUsage.concepts} />
                    <AllowanceMeter label="Revisions" noun={{ one: 'revision', many: 'revisions' }} usage={snap.entitlementUsage.revisions} />
                </div>
            </Panel>
            <Panel title="Payment" level={2} id="payment">
                {order ? (
                    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                        <dt className="text-fg-2">Order status</dt>
                        <dd data-order-status>{orderStatusLabel(order.status)}</dd>
                        <dt className="text-fg-2">Ordered</dt>
                        <dd>{formatDateTime(order.createdAt) ?? '—'}</dd>
                        <dt className="text-fg-2">Checkout session</dt>
                        <dd className="font-mono break-all">{order.stripeCheckoutSessionId ?? 'None'}</dd>
                    </dl>
                ) : (
                    <p className="text-sm text-fg-2">No order on this project.</p>
                )}
                {snap.stuck ? <Reprocess snap={snap} onDone={onReprocessed} /> : null}
            </Panel>
        </>
    );
}

function Reprocess({ snap, onDone }: { snap: AdminSnapshot; onDone: () => void }) {
    const [sessionId, setSessionId] = useState(snap.latestOrder?.stripeCheckoutSessionId ?? '');
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState<ReprocessResult | null>(null);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!sessionId.trim() || busy) return;
        setBusy(true);
        setResult(null);
        try {
            const res = await fetch('/api/admin/checkout/reprocess', { method: 'POST', headers: JSON_HEADERS, credentials: 'same-origin', body: JSON.stringify({ session_id: sessionId.trim() }) });
            const body = await res.json().catch(() => null);
            setResult(res.ok ? { ok: true, deduped: Boolean((body as { deduped?: boolean } | null)?.deduped) } : { ok: false, message: apiError(body, 'Reprocess failed. Try again.') });
            if (res.ok) onDone();
        } catch {
            setResult({ ok: false, message: 'Reprocess failed. Check your connection and try again.' });
        }
        setBusy(false);
    };

    return (
        <form className="mt-4 flex flex-col gap-3" onSubmit={(e) => void submit(e)} aria-label="Reprocess checkout">
            <InlineAlert tone="danger" title="Stuck checkout">
                {snap.stuckReason ?? 'Needs manual intervention.'}
            </InlineAlert>
            <p className="text-sm text-fg-2">
                Reprocess runs the same steps as Stripe’s webhook for this Checkout Session: it fulfils the order once and also emails the customer their sign-in link (and the
                team the new-project email). A session that was already fulfilled is not emailed again.
            </p>
            <Field label="Checkout session id">
                <Input value={sessionId} placeholder="cs_test_..." onChange={(e) => setSessionId(e.target.value)} />
            </Field>
            <Button type="submit" variant="primary" loading={busy} loadingLabel="Reprocessing…" disabledReason={sessionId.trim() ? null : 'Enter the Checkout Session id first.'}>
                Reprocess checkout session
            </Button>
            {result ? (
                <InlineAlert tone={result.ok ? 'success' : 'danger'} announce>
                    {reprocessMessage(result)}
                </InlineAlert>
            ) : null}
        </form>
    );
}
