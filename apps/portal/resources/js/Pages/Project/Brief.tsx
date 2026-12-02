import { Head, router } from '@inertiajs/react';

import { BriefDocument } from '@/Components/project/BriefDocument';
import { BriefWizard } from '@/Components/project/BriefWizard';
import { Panel } from '@/Components/ui/Card';
import { CustomerShell, type CustomerSection } from '@/Layouts/CustomerShell';
import { logoutAndVerifySession } from '@/lib/auth';
import { formatDate } from '@/lib/media';

/**
 * Story 6.6 UI half (C-07; UX §14 "Brief (submitted)"): the submitted brief, read-only, with its version and date. Before submission this URL is the
 * brief wizard (story 6.5 UI half, C-05/C-06): sections, autosaved drafts, review and submit (Components/project/BriefWizard).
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
                <BriefWizard projectId={projectId} />
            )}
        </CustomerShell>
    );
}
