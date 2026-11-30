import { Head, router } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';

import { Panel } from '@/Components/ui/Card';
import { DataTable, type Column } from '@/Components/ui/DataTable';
import { Link } from '@/Components/ui/Link';
import { CustomerShell } from '@/Layouts/CustomerShell';
import { invoiceAction, type Invoice } from '@/lib/account';
import { logoutAndVerifySession } from '@/lib/auth';
import { apiError } from '@/lib/concepts';
import { formatDate } from '@/lib/media';

/**
 * Story 6.12 UI half (C-18, K-11; UX §14): Account → Invoices. Every invoice across the client's projects from GET /api/invoices, newest first,
 * each with its Stripe document link (PDF, hosted invoice or receipt) or "Unavailable".
 */
type Props = { user: { id: string; name: string; email: string }; isAdmin: boolean };

function money(cents: number, currency: string): string {
    try {
        return new Intl.NumberFormat('en-GB', { style: 'currency', currency: currency.toUpperCase() }).format(cents / 100);
    } catch {
        return `${(cents / 100).toFixed(2)} ${currency.toUpperCase()}`;
    }
}

const COLUMNS: readonly Column<Invoice>[] = [
    { key: 'project', header: 'Project', cell: (i) => i.projectName },
    { key: 'amount', header: 'Amount', cell: (i) => money(i.amountCents, i.currency) },
    { key: 'date', header: 'Date', cell: (i) => (i.date ? formatDate(i.date) : '') },
    { key: 'status', header: 'Status', cell: (i) => i.status },
    {
        key: 'action',
        header: 'Action',
        cell: (i) => {
            const action = invoiceAction(i);
            return action ? (
                <a href={action.href} target="_blank" rel="noopener noreferrer" className="rounded-sm font-medium text-accent-text underline underline-offset-2">
                    {action.label}
                </a>
            ) : (
                <span className="text-fg-3">Unavailable</span>
            );
        },
    },
];

export default function Invoices({ user }: Props) {
    const [invoices, setInvoices] = useState<Invoice[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setError(null);
        try {
            const res = await fetch('/api/invoices', { cache: 'no-store', headers: { Accept: 'application/json' }, credentials: 'same-origin' });
            const payload = (await res.json().catch(() => null)) as { invoices?: Invoice[] } | null;
            if (!res.ok) throw new Error(apiError(payload, 'We couldn’t load your invoices. Please try again.'));
            setInvoices(payload?.invoices ?? []);
        } catch (e) {
            setError(e instanceof Error && e.message !== 'Failed to fetch' ? e.message : 'We couldn’t load your invoices. Please try again.');
        }
    }, []);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from an external system; state is set after the await
        void load();
    }, [load]);

    const userMenu = {
        user: { name: user.name, email: user.email },
        accountHref: '/account',
        invoicesHref: '/invoices',
        onSignOut: () => void logoutAndVerifySession().then(() => router.visit('/login')).catch(() => undefined),
    };

    return (
        <CustomerShell homeHref="/dashboard" userMenu={userMenu} breadcrumbs={[{ label: 'Projects', href: '/dashboard' }, { label: 'Account', href: '/account' }, { label: 'Invoices' }]}>
            <Head title="Invoices" />
            <h1 className="text-2xl font-semibold text-fg">Invoices</h1>
            <p className="text-base text-fg-2">Download your Stripe invoices and payment receipts. Some older payments only have a hosted invoice or receipt link instead of a PDF.</p>
            <Panel title="All invoices">
                <DataTable
                    caption="Invoices"
                    hideCaption
                    columns={COLUMNS}
                    rows={invoices ?? []}
                    rowKey={(i) => i.id}
                    loading={invoices === null && error === null}
                    error={error}
                    onRetry={() => void load()}
                    empty={
                        <p className="text-base text-fg-2">
                            No invoices yet. <Link href="/dashboard">Back to your projects</Link>.
                        </p>
                    }
                />
            </Panel>
        </CustomerShell>
    );
}
