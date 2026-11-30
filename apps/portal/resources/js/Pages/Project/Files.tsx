import { Head, router } from '@inertiajs/react';
import { Download } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { Button } from '@/Components/ui/Button';
import { Panel } from '@/Components/ui/Card';
import { EmptyState } from '@/Components/ui/EmptyState';
import { InlineAlert } from '@/Components/ui/InlineAlert';
import { Skeleton } from '@/Components/ui/Skeleton';
import { CustomerShell, type CustomerSection } from '@/Layouts/CustomerShell';
import { logoutAndVerifySession } from '@/lib/auth';
import { apiError } from '@/lib/concepts';
import { finalsError } from '@/lib/finals';
import { formatDate } from '@/lib/media';

/**
 * Story 6.11 UI half (C-13, K-11; UX §14): the Files tab. Final files first (name, date, one Download), then this project's invoices and receipts.
 * Download is POST /api/projects/{id}/finals; the signed URL is used once to start the download and never shown or stored. Opening the page
 * does not change project state; only the download does (FINAL_FILES_READY becomes DELIVERED on the server).
 */
type Props = {
    projectId: string;
    snapshot: { hasNewConcepts?: boolean; hasNewMessages?: boolean; latestBrief?: { answers?: { brandName?: string } } | null };
    finalFiles: { createdAt: string | null } | null;
    user: { id: string; name: string; email: string };
};

type Invoice = { id: string; amountCents: number; currency: string; date: string | null; status: string; documentLabel?: string; downloadUrl: string | null };

const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

function money(cents: number, currency: string): string {
    try {
        return new Intl.NumberFormat('en-GB', { style: 'currency', currency: currency.toUpperCase() }).format(cents / 100);
    } catch {
        return `${(cents / 100).toFixed(2)} ${currency.toUpperCase()}`;
    }
}

export default function Files({ projectId, snapshot, finalFiles, user }: Props) {
    const base = `/project/${projectId}`;
    const guard = useRef(false);
    const [downloading, setDownloading] = useState(false);
    const [downloadError, setDownloadError] = useState<string | null>(null);
    const [invoices, setInvoices] = useState<Invoice[] | null>(null);
    const [invoiceError, setInvoiceError] = useState<string | null>(null);

    const loadInvoices = useCallback(async () => {
        setInvoiceError(null);
        try {
            const res = await fetch(`/api/projects/${projectId}/invoices`, { cache: 'no-store', headers: { Accept: 'application/json' }, credentials: 'same-origin' });
            const payload = (await res.json().catch(() => null)) as { invoices?: Invoice[] } | null;
            if (!res.ok) throw new Error(apiError(payload, 'Please try again.'));
            setInvoices(payload?.invoices ?? []);
        } catch (e) {
            setInvoiceError(e instanceof Error ? e.message : 'Please try again.');
        }
    }, [projectId]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from an external system; state is set after the await
        void loadInvoices();
    }, [loadInvoices]);

    const download = async () => {
        if (guard.current) return;
        guard.current = true;
        setDownloading(true);
        setDownloadError(null);
        try {
            const res = await fetch(`/api/projects/${projectId}/finals`, { method: 'POST', headers: JSON_HEADERS, credentials: 'same-origin' });
            const payload = (await res.json().catch(() => null)) as { url?: string } | null;
            if (!res.ok || !payload?.url) {
                setDownloadError(finalsError(payload, 'We couldn’t prepare your download. Please try again.'));
            } else {
                window.location.assign(payload.url);
            }
        } catch {
            setDownloadError('We couldn’t reach the server. Please try again.');
        } finally {
            guard.current = false;
            setDownloading(false);
        }
    };

    const brand = snapshot.latestBrief?.answers?.brandName?.trim() || 'Your project';
    const hrefs = { overview: base, concepts: `${base}/concepts`, messages: `${base}/messages`, brief: `${base}/brief`, files: `${base}/files` } satisfies Record<CustomerSection, string>;
    const userMenu = {
        user: { name: user.name, email: user.email },
        accountHref: '/account',
        invoicesHref: '/invoices',
        onSignOut: () => void logoutAndVerifySession().then(() => router.visit('/login')).catch(() => undefined),
    };
    const date = finalFiles?.createdAt ? formatDate(finalFiles.createdAt) : '';

    return (
        <CustomerShell
            homeHref="/dashboard"
            userMenu={userMenu}
            breadcrumbs={[{ label: 'Projects', href: '/dashboard' }, { label: brand, href: base }, { label: 'Files' }]}
            project={{ current: 'files', hrefs, isNew: { concepts: Boolean(snapshot.hasNewConcepts), messages: Boolean(snapshot.hasNewMessages) } }}
        >
            <Head title={`${brand}: Files`} />
            <h1 className="text-2xl font-semibold text-fg">Files</h1>
            <Panel title="Final files">
                {downloadError ? (
                    <InlineAlert tone="danger" announce>
                        {downloadError}
                    </InlineAlert>
                ) : null}
                {finalFiles ? (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-base text-fg">
                            <span className="font-medium">Final logo files (ZIP)</span>
                            {date ? <span className="text-fg-3"> · {date}</span> : null}
                        </p>
                        <Button variant="primary" icon={<Download aria-hidden size={16} strokeWidth={1.5} />} loading={downloading} loadingLabel="Preparing download…" onClick={() => void download()} width="phone">
                            Download
                        </Button>
                    </div>
                ) : (
                    <EmptyState as="h3" title="No final files yet">
                        Your designer will email you when they’re ready. They’ll appear here.
                    </EmptyState>
                )}
            </Panel>
            <Panel title="Invoices and receipts">
                {invoiceError ? (
                    <InlineAlert tone="danger" title="We couldn’t load your invoices" action={<Button size="sm" onClick={() => void loadInvoices()}>Try again</Button>}>
                        {invoiceError}
                    </InlineAlert>
                ) : invoices === null ? (
                    <Skeleton variant="list" what="invoices" count={2} />
                ) : invoices.length === 0 ? (
                    <p className="text-base text-fg-2">No invoices or receipts for this project yet.</p>
                ) : (
                    <ul className="flex flex-col gap-3">
                        {invoices.map((inv) => (
                            <li key={inv.id} className="flex flex-wrap items-center justify-between gap-3 text-base text-fg">
                                <span>
                                    {inv.documentLabel ?? 'Invoice'} · {inv.date ? formatDate(inv.date) : ''} · {money(inv.amountCents, inv.currency)} · {inv.status}
                                </span>
                                {inv.downloadUrl ? (
                                    <a href={inv.downloadUrl} target="_blank" rel="noopener noreferrer" className="rounded-sm font-medium text-accent-text underline underline-offset-2">
                                        View
                                    </a>
                                ) : (
                                    <span className="text-fg-3">Not available yet</span>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </Panel>
        </CustomerShell>
    );
}
