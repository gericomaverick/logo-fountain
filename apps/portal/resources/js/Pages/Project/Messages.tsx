import { Head, router } from '@inertiajs/react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { Thread, ThreadComposer, type ThreadMessage } from '@/Components/ui/Thread';
import { CustomerShell, type CustomerSection } from '@/Layouts/CustomerShell';
import { logoutAndVerifySession } from '@/lib/auth';
import { MESSAGE_MAX, messageError } from '@/lib/messages';

/**
 * Story 6.10 UI half (C-14, C-15, N-11; UX §14): the project thread with your designer. System lines render as events (Thread).
 * Opening it marks messages as seen (read-state); the tab dot clears only after that call succeeds. Next does not poll, so neither do we.
 * One send at a time; on a failed send the typed text stays and a plain sentence says why.
 */
type Props = {
    projectId: string;
    snapshot: { hasNewConcepts?: boolean; hasNewMessages?: boolean; latestBrief?: { answers?: { brandName?: string } } | null };
    user: { id: string; name: string; email: string };
};

const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

export default function Messages({ projectId, snapshot, user }: Props) {
    const scroller = useRef<HTMLDivElement>(null);
    const base = `/project/${projectId}`;
    const url = `/api/projects/${projectId}/messages`;
    const [messages, setMessages] = useState<ThreadMessage[] | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [text, setText] = useState('');
    const [sending, setSending] = useState(false);
    const [sendError, setSendError] = useState<string | null>(null);
    const [seen, setSeen] = useState(false);
    const box = useRef<HTMLTextAreaElement>(null);
    const guard = useRef(false);

    const load = useCallback(async () => {
        setLoadError(null);
        try {
            const res = await fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' }, credentials: 'same-origin' });
            const payload = (await res.json().catch(() => null)) as { messages?: ThreadMessage[] } | null;
            if (!res.ok) throw new Error(messageError(payload, 'Please try again.'));
            setMessages(payload?.messages ?? []);
            const read = await fetch(`/api/projects/${projectId}/read-state`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ area: 'messages' }), credentials: 'same-origin' }).catch(() => null);
            if (read?.ok) setSeen(true);
        } catch (e) {
            setLoadError(e instanceof Error ? e.message : 'Please try again.');
        }
    }, [url, projectId]);

    useEffect(() => {
        const el = scroller.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, [messages]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from an external system; state is set after the await
        void load();
    }, [load]);

    const send = async () => {
        if (guard.current || text.trim() === '') return;
        if (text.trim().length > MESSAGE_MAX) {
            setSendError(`That message is ${text.trim().length} characters. A message can be up to ${MESSAGE_MAX}: shorten it or send it in two.`);
            return;
        }
        guard.current = true;
        setSending(true);
        setSendError(null);
        try {
            const res = await fetch(url, { method: 'POST', headers: JSON_HEADERS, credentials: 'same-origin', body: JSON.stringify({ body: text.trim() }) });
            const payload = (await res.json().catch(() => null)) as unknown;
            if (!res.ok) {
                setSendError(messageError(payload, 'We couldn’t send your message. Please try again.'));
            } else {
                setText('');
                box.current?.focus();
                await load();
            }
        } catch {
            setSendError('We couldn’t reach the server. Your message is still here: please try again.');
        } finally {
            guard.current = false;
            setSending(false);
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

    return (
        <CustomerShell
            homeHref="/dashboard"
            userMenu={userMenu}
            breadcrumbs={[{ label: 'Projects', href: '/dashboard' }, { label: brand, href: base }, { label: 'Messages' }]}
            project={{ current: 'messages', hrefs, isNew: { concepts: Boolean(snapshot.hasNewConcepts), messages: Boolean(snapshot.hasNewMessages) && !seen } }}
        >
            <Head title={`${brand}: Messages`} />
            <h1 className="text-2xl font-semibold text-fg">Messages</h1>
            <div className="flex flex-col overflow-hidden rounded-lg border border-divider bg-sunken">
                <div ref={scroller} className="max-h-[60vh] min-h-64 overflow-y-auto p-4 md:p-5">
                <Thread
                    label="Messages with your designer"
                    messages={messages ?? []}
                    viewerId={user.id}
                    today={new Date()}
                    loading={messages === null && !loadError}
                    error={loadError}
                    onRetry={() => void load()}
                    empty={<p className="text-base text-fg-2">No messages yet. Say hello, or ask your designer anything.</p>}
                />
                </div>
                <div className="border-t border-divider bg-surface p-4 md:p-5">
    <ThreadComposer label="Write a message" value={text} onChange={setText} onSend={() => void send()} sending={sending} error={sendError} inputRef={box} />
                </div>
            </div>
        </CustomerShell>
    );
}
