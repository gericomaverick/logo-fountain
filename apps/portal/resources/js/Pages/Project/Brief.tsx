import { Head, router } from '@inertiajs/react';

import { BriefDocument } from '@/Components/project/BriefDocument';
import { Panel } from '@/Components/ui/Card';
import { EmptyState } from '@/Components/ui/EmptyState';
import { Link } from '@/Components/ui/Link';
import { CustomerShell, type CustomerSection } from '@/Layouts/CustomerShell';
import { logoutAndVerifySession } from '@/lib/auth';
import { formatDate } from '@/lib/media';

/**
 * Story 6.6 UI half (C-07; UX §14 "Brief (submitted)"): the submitted brief, read-only, with its version and date. Before submission there is no brief to show:
 * the wizard (story 6.5, not built) will take over this URL; until then the page says so and points back to the overview. Submitting is the wizard's review
 * step (POST /api/projects/{id}/brief), so there is no action here.
 */
type Props = {
    projectId: string;
    snapshot: { hasNewConcepts?: boolean; hasNewMessages?: boolean; hasBriefDraft?: boolean; latestBrief?: { version?: number; createdAt?: string; answers?: Record<string, string> } | null };
    user: { id: string; name: string; email: string };
};

export default function Brief({ projectId, snapshot, user }: Props) {
    const base = `/project/${projectId}`;
    const brief = snapshot.latestBrief ?? null;
    const brand = brief?.answers?.brandName?.trim() || 'Your project';
    const hrefs = { overview: base, concepts: `${base}/concepts`, messages: `${base}/messages`, brief: `${base}/brief`, files: `${base}/files` } satisfies Record<CustomerSection, string>;
    const userMenu = {
        user: { name: user.name, email: user.email },
        accountHref: '/account',
        invoicesHref: '/invoices',
        onSignOut: () => void logoutAndVerifySession().then(() => router.visit('/login')).catch(() => undefined),
    };
    const date = brief?.createdAt ? formatDate(brief.createdAt) : '';

    return (
        <CustomerShell
            homeHref="/dashboard"
            userMenu={userMenu}
            breadcrumbs={[{ label: 'Projects', href: '/dashboard' }, { label: brand, href: base }, { label: 'Brief' }]}
            project={{ current: 'brief', hrefs, isNew: { concepts: Boolean(snapshot.hasNewConcepts), messages: Boolean(snapshot.hasNewMessages) } }}
        >
            <Head title={`${brand}: Brief`} />
            <h1 className="text-2xl font-semibold text-fg">Brief</h1>
            {brief?.answers ? (
                <Panel title="Your brief">
                    <p className="text-base text-fg-2">
                        This is the brief your designer is working from.
                        {brief.version ? ` Version ${brief.version}` : ''}
                        {date ? ` · Submitted ${date}` : ''}
                    </p>
                    <div className="mt-4">
                        <BriefDocument answers={brief.answers} />
                    </div>
                </Panel>
            ) : (
                <Panel title="Your brief">
                    <EmptyState as="h3" title="You haven’t sent your brief yet">
                        {snapshot.hasBriefDraft ? 'Your saved answers are kept. ' : ''}
                        The brief form isn’t available in this version of the portal yet. <Link href={base}>Back to overview</Link>
                    </EmptyState>
                </Panel>
            )}
        </CustomerShell>
    );
}
