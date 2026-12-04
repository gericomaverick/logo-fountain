import { Head, router } from '@inertiajs/react';

import { BriefDocument } from '@/Components/project/BriefDocument';
import { Panel } from '@/Components/ui/Card';
import { EmptyState } from '@/Components/ui/EmptyState';
import { AdminShell } from '@/Layouts/AdminShell';
import { workspaceTitle } from '@/lib/admin-project';
import { logoutAndVerifySession } from '@/lib/auth';
import { formatDate } from '@/lib/media';

/**
 * Story 7.4 (D-04, FR38; UX §14 admin "Brief"): the submitted brief read-only, every section and field with its version and date,
 * through the customer page's BriefDocument. Before submission an empty state shows.
 */
type Brief = { version?: number; createdAt?: string; answers?: Record<string, string> };
type Props = { projectId: string; latestBrief: Brief | null; user: { name: string; email: string } };

export default function AdminBrief({ projectId, latestBrief, user }: Props) {
    const base = `/admin/projects/${projectId}`;
    const title = workspaceTitle(projectId, { latestBrief: latestBrief ?? undefined } as Parameters<typeof workspaceTitle>[1]);
    const date = latestBrief?.createdAt ? formatDate(latestBrief.createdAt) : '';
    const userMenu = {
        user,
        accountHref: '/account',
        onSignOut: () => void logoutAndVerifySession().then(() => router.visit('/login')).catch(() => undefined),
    };

    return (
        <AdminShell area="queue" areaHrefs={{ queue: '/admin', health: '/admin/health' }} userMenu={userMenu} project={{ name: title, current: 'brief', hrefs: { overview: base, concepts: `${base}/concepts`, brief: `${base}/brief` } }}>
            <Head title={`${title}: Brief`} />
            <h1 className="text-2xl font-semibold text-fg">Brief</h1>
            {latestBrief?.answers ? (
                <Panel title="Submitted brief">
                    <p className="text-base text-fg-2" data-brief-meta>
                        {latestBrief.version ? `Version ${latestBrief.version}` : ''}
                        {date ? `${latestBrief.version ? ' · ' : ''}Submitted ${date}` : ''}
                    </p>
                    <div className="mt-4">
                        <BriefDocument answers={latestBrief.answers} />
                    </div>
                </Panel>
            ) : (
                <EmptyState title="No brief yet">The client has not submitted a brief for this project.</EmptyState>
            )}
        </AdminShell>
    );
}
