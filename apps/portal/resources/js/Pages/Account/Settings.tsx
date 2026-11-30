import { Head, router } from '@inertiajs/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';

import { Button } from '@/Components/ui/Button';
import { Panel } from '@/Components/ui/Card';
import { Field } from '@/Components/ui/Field';
import { InlineAlert } from '@/Components/ui/InlineAlert';
import { Input } from '@/Components/ui/Input';
import { Link } from '@/Components/ui/Link';
import { Skeleton } from '@/Components/ui/Skeleton';
import { ThemeSwitcher } from '@/Components/ui/ThemeSwitcher';
import { CustomerShell } from '@/Layouts/CustomerShell';
import { passwordError, profileError, validatePasswordChange } from '@/lib/account';
import { hasErrors, logoutAndVerifySession, type Errors } from '@/lib/auth';

/**
 * Story 6.12 UI half (C-17, C-19, A-09; UX §14): Account. Name (PUT /api/profile), password (POST /api/auth/password, which ends every session,
 * so the page goes to /login?password=updated) and theme (kept in this browser, no server call). The email is read-only. Typed values stay on every error.
 */
type Props = { user: { id: string; name: string; email: string }; isAdmin: boolean };
type Profile = { email: string | null; firstName: string | null; lastName: string | null };

const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

export default function Settings({ user, isAdmin }: Props) {
    const nameGuard = useRef(false);
    const passwordGuard = useRef(false);
    const [loaded, setLoaded] = useState<Profile | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [nameError, setNameError] = useState<{ field: 'firstName' | 'lastName' | null; message: string } | null>(null);

    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [confirm, setConfirm] = useState('');
    const [changing, setChanging] = useState(false);
    const [pwErrors, setPwErrors] = useState<Errors<'current' | 'password' | 'confirm'>>({});
    const [pwFailure, setPwFailure] = useState<string | null>(null);

    const load = async () => {
        setLoadError(null);
        try {
            const res = await fetch('/api/profile', { cache: 'no-store', headers: { Accept: 'application/json' }, credentials: 'same-origin' });
            const payload = (await res.json().catch(() => null)) as { profile?: Profile } | null;
            if (!res.ok || !payload?.profile) throw new Error('load');
            setLoaded(payload.profile);
            setFirstName(payload.profile.firstName ?? '');
            setLastName(payload.profile.lastName ?? '');
        } catch {
            setLoadError('We couldn’t load your details.');
        }
    };

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from an external system; state is set after the await
        void load();
    }, []);

    const saveName = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (nameGuard.current) return;
        nameGuard.current = true;
        setSaving(true);
        setSaved(false);
        setNameError(null);
        try {
            const res = await fetch('/api/profile', { method: 'PUT', headers: JSON_HEADERS, credentials: 'same-origin', body: JSON.stringify({ firstName, lastName }) });
            const payload = (await res.json().catch(() => null)) as { profile?: Profile } | null;
            if (!res.ok) {
                setNameError(profileError(payload));
            } else {
                // The server trims and cuts to 80; show what it kept.
                setFirstName(payload?.profile?.firstName ?? '');
                setLastName(payload?.profile?.lastName ?? '');
                setSaved(true);
            }
        } catch {
            setNameError({ field: null, message: 'We couldn’t reach the server. Please try again.' });
        } finally {
            nameGuard.current = false;
            setSaving(false);
        }
    };

    const changePassword = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (passwordGuard.current) return;
        setPwFailure(null);
        const found = validatePasswordChange(current, next, confirm);
        setPwErrors(found);
        if (hasErrors(found)) return;
        passwordGuard.current = true;
        setChanging(true);
        try {
            const res = await fetch('/api/auth/password', { method: 'POST', headers: JSON_HEADERS, credentials: 'same-origin', body: JSON.stringify({ currentPassword: current, newPassword: next }) });
            const payload = await res.json().catch(() => null);
            if (!res.ok) {
                const failure = passwordError(res.status, payload);
                if (failure.field) setPwErrors({ [failure.field]: failure.message });
                setPwFailure(failure.message);
                return;
            }
            setCurrent('');
            setNext('');
            setConfirm('');
            window.location.assign('/login?password=updated');
        } catch {
            setPwFailure('We couldn’t reach the server. Please try again.');
        } finally {
            passwordGuard.current = false;
            setChanging(false);
        }
    };

    const userMenu = {
        user: { name: user.name, email: user.email },
        accountHref: '/account',
        invoicesHref: '/invoices',
        onSignOut: () => void logoutAndVerifySession().then(() => router.visit('/login')).catch(() => undefined),
    };

    return (
        <CustomerShell homeHref="/dashboard" userMenu={userMenu} breadcrumbs={[{ label: 'Projects', href: '/dashboard' }, { label: 'Account' }]}>
            <Head title="Account" />
            <h1 className="text-2xl font-semibold text-fg">Account</h1>
            <Panel title="Your details">
                {loadError ? (
                    <InlineAlert tone="danger" announce action={<Button size="sm" onClick={() => void load()}>Try again</Button>}>
                        {loadError}
                    </InlineAlert>
                ) : loaded === null ? (
                    <Skeleton variant="list" what="your details" count={2} />
                ) : (
                    <form className="flex flex-col gap-4" onSubmit={(e) => void saveName(e)} noValidate>
                        {nameError ? (
                            <InlineAlert tone="danger" announce>
                                {nameError.message}
                            </InlineAlert>
                        ) : null}
                        {saved ? (
                            <InlineAlert tone="success" announce>
                                Saved
                            </InlineAlert>
                        ) : null}
                        <Field label="Email" hint="Your sign-in email can’t be changed here.">
                            <Input type="email" value={loaded.email ?? user.email} readOnly />
                        </Field>
                        <Field label="First name" count={{ length: firstName.length, max: 80 }} error={nameError?.field === 'firstName' ? nameError.message : null}>
                            <Input value={firstName} maxLength={80} autoComplete="given-name" onChange={(e) => setFirstName(e.target.value)} />
                        </Field>
                        <Field label="Last name" count={{ length: lastName.length, max: 80 }} error={nameError?.field === 'lastName' ? nameError.message : null}>
                            <Input value={lastName} maxLength={80} autoComplete="family-name" onChange={(e) => setLastName(e.target.value)} />
                        </Field>
                        {!isAdmin ? (
                            <p className="text-sm text-fg-3">
                                Need a copy of a paid invoice? Visit <Link href="/invoices">Invoices</Link>.
                            </p>
                        ) : null}
                        <div>
                            <Button type="submit" variant="primary" loading={saving} loadingLabel="Saving…">
                                Save changes
                            </Button>
                        </div>
                    </form>
                )}
            </Panel>
            <Panel title="Password" description="Changing your password signs you out everywhere, including here.">
                <form className="flex flex-col gap-4" onSubmit={(e) => void changePassword(e)} noValidate>
                    {pwFailure ? (
                        <InlineAlert tone="danger" announce>
                            {pwFailure}
                        </InlineAlert>
                    ) : null}
                    <Field label="Current password" error={pwErrors.current}>
                        <Input type="password" value={current} autoComplete="current-password" onChange={(e) => setCurrent(e.target.value)} />
                    </Field>
                    <Field label="New password" hint="At least 8 characters." error={pwErrors.password}>
                        <Input type="password" value={next} autoComplete="new-password" onChange={(e) => setNext(e.target.value)} />
                    </Field>
                    <Field label="Confirm new password" error={pwErrors.confirm}>
                        <Input type="password" value={confirm} autoComplete="new-password" onChange={(e) => setConfirm(e.target.value)} />
                    </Field>
                    <div>
                        <Button type="submit" variant="primary" loading={changing} loadingLabel="Updating…">
                            Update password
                        </Button>
                    </div>
                </form>
            </Panel>
            <Panel title="Theme" description="Kept in this browser. System follows your device.">
                <ThemeSwitcher />
            </Panel>
        </CustomerShell>
    );
}
