import { Check, CircleAlert, History, MonitorSmartphone } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { BriefDocument } from '@/Components/project/BriefDocument';
import { Button } from '@/Components/ui/Button';
import { ChoiceChips } from '@/Components/ui/ChoiceChips';
import { ConfirmDialog } from '@/Components/ui/ConfirmDialog';
import { Field } from '@/Components/ui/Field';
import { InlineAlert } from '@/Components/ui/InlineAlert';
import { Input } from '@/Components/ui/Input';
import { Link } from '@/Components/ui/Link';
import { Textarea } from '@/Components/ui/Textarea';
import {
    BRIEF_SECTIONS,
    BRIEF_SUBMISSION_CONFIRMATION_COPY as COPY,
    EMPTY_BRIEF_ANSWERS,
    REVIEW_STEP_INDEX,
    STEP_LABELS,
    briefDraftStorageKey,
    briefError,
    canAdvanceFromStep,
    composeBriefAnswer,
    fieldFeedback,
    hasBriefAnswerChanges,
    isLastingSaveError,
    mergeWithBriefDefaults,
    missingRequiredFields,
    nextStepIndex,
    normalizeBriefAnswers,
    orderedChoices,
    parseBriefAnswer,
    parseBriefDraft,
    previousStepIndex,
    requiredFieldLabels,
    savePresentation,
    validationSummary,
    type BriefAnswers,
    type BriefFieldDefinition,
    type BriefFieldKey,
    type SaveRecord,
} from '@/lib/brief';

/**
 * Story 6.5 UI half (C-05, C-06) with 6.6's submit (C-07): the brief wizard, as Next's brief-form.tsx. Four sections then
 * a review; Continue is gated by the section's required answers. Answers autosave 800 ms after the last change to this
 * tab (sessionStorage) and to the account (PUT /api/projects/{id}/brief/draft, serialised); the save line says which.
 * On load the account draft wins unless this tab already has answers. Submitting goes through a level-3 confirm dialog
 * (POST /api/projects/{id}/brief), guarded against a double send. Errors are the API's codes in plain words; typed
 * answers are never cleared by an error.
 */
const JSON_HEADERS = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
};

// The tab copy carries an "unsaved" mark (own key) from before the PUT until the PUT succeeds.
const unsavedKey = (storageKey: string) => `${storageKey}:unsaved`;
function markUnsaved(storageKey: string, on: boolean) {
    try {
        if (on) window.sessionStorage.setItem(unsavedKey(storageKey), '1');
        else window.sessionStorage.removeItem(unsavedKey(storageKey));
    } catch {
        /* Storage may be blocked. */
    }
}
function hasUnsavedTabCopy(storageKey: string): boolean {
    try {
        return (
            window.sessionStorage.getItem(unsavedKey(storageKey)) === '1' &&
            parseBriefDraft(window.sessionStorage.getItem(storageKey)) !== null
        );
    } catch {
        return false;
    }
}
// keepalive requests are capped (~64KB) by browsers: above this, a normal fetch is used.
const KEEPALIVE_MAX_BYTES = 60000;

function initialAnswers(storageKey: string): BriefAnswers {
    try {
        const draft = parseBriefDraft(window.sessionStorage.getItem(storageKey));
        if (draft) return mergeWithBriefDefaults(draft);
    } catch {
        /* Storage may be blocked: editing still works. */
    }
    return { ...EMPTY_BRIEF_ANSWERS };
}

export function BriefWizard({ projectId }: { projectId: string }) {
    const storageKey = briefDraftStorageKey(projectId, null);
    const [form, setForm] = useState<BriefAnswers>(() => initialAnswers(storageKey));
    const [step, setStep] = useState(0);
    const [touched, setTouched] = useState<Partial<Record<BriefFieldKey, boolean>>>({});
    const [attempted, setAttempted] = useState<BriefFieldKey[]>([]);
    const [summary, setSummary] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [draftLoaded, setDraftLoaded] = useState(false);
    const [saveRecord, setSaveRecord] = useState<SaveRecord | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [saveRetry, setSaveRetry] = useState(0);
    const [announcement, setAnnouncement] = useState('');
    const [seenSave, setSeenSave] = useState('');
    const [lastOutcome, setLastOutcome] = useState('');
    const [confirming, setConfirming] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const submittingRef = useRef(false);
    const saveQueue = useRef<Promise<void>>(Promise.resolve());
    const pendingFocus = useRef<BriefFieldKey | null>(null);
    const headingRef = useRef<HTMLHeadingElement>(null);
    const formRef = useRef<HTMLFormElement>(null);
    const firstRender = useRef(true);
    // True once this page load has an edit (or a retry): only then is the tab's copy newer than the account's, and only
    // then is there anything to autosave.
    const edited = useRef(false);
    // The change waiting out its 800 ms; flushed if the page is left first.
    const pending = useRef<{ answers: BriefAnswers; snapshot: string } | null>(null);

    const section = BRIEF_SECTIONS[step] ?? null;
    const snapshot = JSON.stringify(form);
    const normalized = normalizeBriefAnswers(form)!;
    const visibleMissing = section ? missingRequiredFields(normalized, section).filter((k) => attempted.includes(k)) : [];
    const shortened = BRIEF_SECTIONS.some((s) => s.fields.some((f) => form[f.key].trim().length > (f.maxLength ?? 800)));
    const save = savePresentation(snapshot, draftLoaded, saveRecord, shortened);
    const unsaved = !submitted && hasBriefAnswerChanges(form, EMPTY_BRIEF_ANSWERS);

    // The live region speaks outcomes only, and "saved" once in a row (brief-form.tsx saveAnnouncement). Adjusted while
    // rendering, when the save line changes, rather than in an effect.
    const saveKey = `${save.kind}|${save.text}`;
    if (saveKey !== seenSave) {
        setSeenSave(saveKey);
        if (save.kind === 'pending') setAnnouncement('');
        else if (!(save.kind === 'saved' && lastOutcome === 'saved')) {
            setLastOutcome(save.kind);
            setAnnouncement(save.text);
        }
    }

    // A draft belongs to the person, not the tab: pick up what they last wrote, on whichever device.
    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const res = await fetch(`/api/projects/${projectId}/brief/draft`, {
                    cache: 'no-store',
                    headers: { Accept: 'application/json' },
                    credentials: 'same-origin',
                });
                const payload = (await res.json().catch(() => null)) as {
                    draft?: {
                        answers?: Partial<BriefAnswers>;
                        updatedAt?: string;
                    } | null;
                } | null;
                if (cancelled) return;
                if (!res.ok) {
                    if (isLastingSaveError(payload)) setSaveError(briefError(payload, ''));
                    return;
                }
                const saved = payload?.draft?.answers;
                if (saved && hasUnsavedTabCopy(storageKey)) {
                    // An unsaved tab copy is newer than the account draft: keep it, and save it now.
                    edited.current = true;
                } else if (saved) {
                    // Anything typed in this tab before the fetch landed wins: it is newer.
                    // The account draft wins over an older tab copy; only edits made on this page load are newer.
                    setForm((current) => (edited.current ? current : mergeWithBriefDefaults(saved)));
                    setSaveRecord({
                        snapshot: JSON.stringify(mergeWithBriefDefaults(saved)),
                        phase: 'saved',
                        local: false,
                        updatedAt: payload.draft?.updatedAt,
                    });
                }
            } catch {
                /* No account-save claim; the next save reports its own outcome. */
            } finally {
                if (!cancelled) setDraftLoaded(true);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [projectId, storageKey]);

    // Autosave: 800 ms after the last change, to this tab and then to the account. PUTs are queued so an older one
    // can't land after a newer one.
    useEffect(() => {
        if (submitted || !draftLoaded || !edited.current) return;
        let cancelled = false;
        const current = snapshot;
        const answers = form;
        pending.current = { answers, snapshot: current };
        const timer = window.setTimeout(() => {
            if (pending.current?.snapshot !== current) return; // already flushed by leaving the page
            pending.current = null;
            let local = false;
            try {
                window.sessionStorage.setItem(storageKey, current);
                local = true;
            } catch {
                /* Report only proven retention. */
            }
            if (local) markUnsaved(storageKey, true);
            setSaveRecord({ snapshot: current, phase: 'saving', local });
            saveQueue.current = saveQueue.current.then(async () => {
                if (cancelled) return;
                try {
                    const res = await fetch(`/api/projects/${projectId}/brief/draft`, {
                        method: 'PUT',
                        headers: JSON_HEADERS,
                        credentials: 'same-origin',
                        body: JSON.stringify({ answers }),
                    });
                    const payload = (await res.json().catch(() => null)) as {
                        updatedAt?: string;
                    } | null;
                    if (!res.ok) {
                        if (!cancelled) setSaveError(isLastingSaveError(payload) ? briefError(payload, '') : null);
                        throw new Error('draft');
                    }
                    if (pending.current === null || pending.current.snapshot === current) markUnsaved(storageKey, false);
                    if (!cancelled) {
                        setSaveError(null);
                        setSaveRecord({
                            snapshot: current,
                            phase: 'saved',
                            local,
                            updatedAt: payload?.updatedAt,
                        });
                    }
                } catch {
                    if (!cancelled)
                        setSaveRecord({
                            snapshot: current,
                            phase: 'failed',
                            local,
                        });
                }
            });
        }, 800);
        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [draftLoaded, form, snapshot, projectId, storageKey, submitted, saveRetry]);

    // Leaving the page (in-app navigation unmounts; a reload or link out fires pagehide) saves what the timer had not yet.
    const submittedRef = useRef(false);
    submittedRef.current = submitted;
    useEffect(() => {
        const flush = () => {
            const waiting = pending.current;
            pending.current = null; // once: unmount after pagehide must not send it again
            if (!waiting || submittedRef.current) return;
            try {
                window.sessionStorage.setItem(storageKey, waiting.snapshot);
                markUnsaved(storageKey, true);
            } catch {
                /* Report only proven retention. */
            }
            const body = JSON.stringify({ answers: waiting.answers });
            void fetch(`/api/projects/${projectId}/brief/draft`, {
                method: 'PUT',
                headers: JSON_HEADERS,
                credentials: 'same-origin',
                ...(body.length <= KEEPALIVE_MAX_BYTES ? { keepalive: true } : {}),
                body,
            })
                .then((res) => {
                    if (res.ok) markUnsaved(storageKey, false);
                })
                .catch(() => undefined);
        };
        window.addEventListener('pagehide', flush);
        return () => {
            window.removeEventListener('pagehide', flush);
            flush();
        };
    }, [projectId, storageKey]);

    // Leaving with answers on screen asks first (brief-form.tsx beforeunload).
    useEffect(() => {
        if (!unsaved || submitting) return;
        const onBeforeUnload = (event: BeforeUnloadEvent) => {
            event.preventDefault();
            event.returnValue = '';
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, [unsaved, submitting]);

    // A new step moves focus to its heading, or to the first missing answer. Not on first load: focus starts at the top.
    useEffect(() => {
        if (firstRender.current) {
            firstRender.current = false;
            return;
        }
        const key = pendingFocus.current;
        pendingFocus.current = null;
        if (key) {
            focusField(key);
            return;
        }
        headingRef.current?.focus({ preventScroll: true });
        headingRef.current?.scrollIntoView({ block: 'start' });
    }, [step]);

    function focusField(key: BriefFieldKey) {
        requestAnimationFrame(() => {
            const control = formRef.current?.querySelector<HTMLElement>(`[data-brief-field="${key}"] input, [data-brief-field="${key}"] textarea`);
            control?.focus({ preventScroll: true });
            control?.scrollIntoView({ block: 'center' });
        });
    }

    function change(key: BriefFieldKey, value: string) {
        setSummary(null);
        edited.current = true;
        setForm((current) => ({ ...current, [key]: value }));
    }

    function exposeMissing(keys: BriefFieldKey[], index: number) {
        setAttempted((current) => [...new Set([...current, ...keys])]);
        setSummary(validationSummary(keys.length, BRIEF_SECTIONS[index]!.title));
        setError(null);
        if (index !== step) {
            pendingFocus.current = keys[0]!;
            setStep(index);
        } else focusField(keys[0]!);
    }

    function goNext() {
        const gate = canAdvanceFromStep(form, step);
        if (!gate.ok) {
            exposeMissing(gate.missing, step);
            return;
        }
        setError(null);
        setSummary(null);
        setStep((current) => nextStepIndex(current, form));
    }

    function goBack(to?: number) {
        setError(null);
        setSummary(null);
        setStep((current) => (to === undefined ? previousStepIndex(current) : Math.min(to, current)));
    }

    function requestSubmission() {
        const missing = missingRequiredFields(normalized);
        if (missing.length) {
            const index = BRIEF_SECTIONS.findIndex((s) => s.fields.some((f) => f.key === missing[0]));
            exposeMissing(
                missing.filter((k) => BRIEF_SECTIONS[index]!.fields.some((f) => f.key === k)),
                index,
            );
            return;
        }
        setSummary(null);
        setError(null);
        setConfirming(true);
    }

    async function submit() {
        if (submittingRef.current) return; // one send, however many clicks
        submittingRef.current = true;
        setSubmitting(true);
        setError(null);
        try {
            const res = await fetch(`/api/projects/${projectId}/brief`, {
                method: 'POST',
                headers: JSON_HEADERS,
                credentials: 'same-origin',
                body: JSON.stringify(form),
            });
            const payload = (await res.json().catch(() => null)) as unknown;
            if (!res.ok) {
                setError(briefError(payload, 'Failed to submit brief.'));
                return;
            }
            setConfirming(false);
            setSubmitted(true);
            setSaveRecord(null);
            try {
                window.sessionStorage.removeItem(storageKey);
                window.sessionStorage.removeItem(unsavedKey(storageKey));
            } catch {
                /* Submission already succeeded. */
            }
        } catch {
            setError('Could not submit your brief. Your answers are still here; please try again.');
        } finally {
            submittingRef.current = false;
            setSubmitting(false);
        }
    }

    function onSubmitIntent(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (step < REVIEW_STEP_INDEX) goNext();
        else requestSubmission();
    }

    if (submitted) {
        const base = `/project/${projectId}`;
        return (
            <InlineAlert
                tone="success"
                announce
                title="Your brief is in — your designer now has your submission"
                action={
                    <span className="flex flex-wrap gap-4">
                        <Link href={base} variant="standalone">
                            Back to project overview
                        </Link>
                        <Link href={`${base}/messages`} variant="standalone">
                            Open project messages
                        </Link>
                    </span>
                }
            >
                That’s everything we need to make a start. You can’t change the brief now it’s with your designer — if something needs correcting, send them a
                message and they’ll pick it up.
            </InlineAlert>
        );
    }

    const SaveIcon = save.kind === 'saved' ? Check : save.kind === 'device' ? MonitorSmartphone : save.kind === 'warning' ? CircleAlert : History;

    return (
        <form id="brief-editor-form" ref={formRef} noValidate onSubmit={onSubmitIntent} className="flex flex-col gap-6">
            <StepProgress step={step} onSelect={(i) => goBack(i)} />
            <div>
                <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-fg">
                    {section ? section.title : 'Final review'}
                </h2>
                <p className="mt-2 text-base text-fg-2">
                    {section ? section.description : 'Quickly review your answers before submitting. Use Back if you want to change anything.'}
                </p>
            </div>
            <div className="flex flex-col gap-2">
                <p data-brief-save className="flex items-start gap-2 text-sm text-fg-2">
                    <SaveIcon
                        aria-hidden="true"
                        size={16}
                        className={save.kind === 'device' || save.kind === 'warning' ? 'mt-0.5 shrink-0 text-warning' : 'mt-0.5 shrink-0'}
                    />
                    <span>{save.text}</span>
                </p>
                <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
                    {announcement}
                </span>
                {saveRecord?.snapshot === snapshot && saveRecord.phase === 'failed' ? (
                    <span>
                        <Button size="sm" variant="ghost" onClick={() => {
                                edited.current = true;
                                setSaveRetry((n) => n + 1);
                            }}>
                            Retry save
                        </Button>
                    </span>
                ) : null}
                {saveError ? <InlineAlert tone="warning">{saveError}</InlineAlert> : null}
            </div>

            {section ? (
                <section className="flex flex-col gap-6">
                    {section.fields.map((field, index) => (
                        <div key={field.key} className="flex flex-col gap-6">
                            <BriefQuestion
                                field={field}
                                value={form[field.key]}
                                onChange={(v) => change(field.key, v)}
                                onTouched={() =>
                                    setTouched((t) => ({
                                        ...t,
                                        [field.key]: true,
                                    }))
                                }
                                {...fieldFeedback(field, form[field.key], Boolean(touched[field.key]), attempted.includes(field.key))}
                            />
                            {index === 0 && step === 0 ? (
                                <div className="flex flex-col gap-2 text-base text-fg-2">
                                    <h3 className="font-semibold text-fg">There are no wrong answers here</h3>
                                    <p>
                                        Tell us what you can, in your own words. The more we know about your brand, the sharper your first concepts will be —
                                        but a half-finished thought is still more useful to your designer than a blank box.
                                    </p>
                                    <p>
                                        Takes about five minutes. Everything saves as you go, so you can stop and come back whenever you like, on any device.
                                        Nothing reaches your designer until you review it and press submit.
                                    </p>
                                </div>
                            ) : null}
                        </div>
                    ))}
                    <p className="text-base text-fg-2">
                        <span aria-hidden="true" className="text-danger">
                            *
                        </span>{' '}
                        Required. Everything else is optional.
                    </p>
                </section>
            ) : (
                <BriefDocument answers={form} headingLevel={3} />
            )}

            {summary ? (
                <div data-validation-summary>
                    <InlineAlert tone="danger" announce title={summary}>
                        {visibleMissing.length ? `Please complete: ${requiredFieldLabels(visibleMissing, section ?? undefined).join(', ')}.` : null}
                    </InlineAlert>
                </div>
            ) : null}
            {unsaved ? <p className="text-base text-fg-2">You have unsaved changes in this version. Submit when ready.</p> : null}
            {error && !confirming ? (
                <InlineAlert tone="danger" announce>
                    {error}
                </InlineAlert>
            ) : null}

            <div className="flex flex-wrap items-center gap-3">
                {step > 0 ? (
                    <Button variant="secondary" onClick={() => goBack()}>
                        Back
                    </Button>
                ) : null}
                {/* Distinct keys: React must not reuse one node and flip Continue into Submit under the same click. */}
                {step < REVIEW_STEP_INDEX ? (
                    <Button key="brief-continue" variant="primary" onClick={goNext}>
                        Continue
                    </Button>
                ) : (
                    <Button key="brief-submit" variant="primary" loading={submitting} loadingLabel="Submitting…" onClick={requestSubmission}>
                        Submit brief
                    </Button>
                )}
            </div>

            <ConfirmDialog
                open={confirming}
                onOpenChange={(open) => {
                    if (!open && submittingRef.current) return;
                    setConfirming(open);
                    if (!open) setError(null);
                }}
                title={COPY.title}
                description={COPY.body}
                acknowledgement={COPY.checkboxLabel}
                confirmLabel={COPY.confirmLabel}
                pendingLabel="Submitting…"
                cancelLabel={COPY.cancelLabel}
                pending={submitting}
                error={error}
                onConfirm={() => void submit()}
            />
        </form>
    );
}

/** Where you are: "Step 2 of 5 · Audience & objectives", with earlier steps as buttons (moving on is Continue's job). */
function StepProgress({ step, onSelect }: { step: number; onSelect: (index: number) => void }) {
    return (
        <nav aria-label="Brief steps" className="flex flex-col gap-2">
            <p className="text-sm font-medium text-fg-2">
                Step {step + 1} of {STEP_LABELS.length} · {STEP_LABELS[step]}
            </p>
            <ol className="flex flex-wrap gap-2">
                {STEP_LABELS.map((label, i) => (
                    <li key={label}>
                        {i < step ? (
                            <Button size="sm" variant="ghost" onClick={() => onSelect(i)}>
                                <Check aria-hidden="true" size={16} />
                                <span className="sr-only">Done: </span>
                                {label}
                            </Button>
                        ) : (
                            <span
                                aria-current={i === step ? 'step' : undefined}
                                className={
                                    i === step
                                        ? 'inline-flex min-h-8 items-center px-3 text-sm font-semibold text-fg'
                                        : 'inline-flex min-h-8 items-center px-3 text-sm text-fg-3'
                                }
                            >
                                {label}
                            </span>
                        )}
                    </li>
                ))}
            </ol>
        </nav>
    );
}

type QuestionProps = {
    field: BriefFieldDefinition;
    value: string;
    onChange: (next: string) => void;
    onTouched: () => void;
    error?: string | undefined;
    answered: boolean;
    lengthNote?: string | undefined;
};

/** One question: free text in a Field, or (with options) choice chips plus a note, stored as one string either way. */
function BriefQuestion({ field, value, onChange, onTouched, error, answered, lengthNote }: QuestionProps) {
    const label = (
        <>
            {field.label}
            {field.required ? (
                <>
                    {' '}
                    <span aria-hidden="true" className="text-danger">
                        *
                    </span>
                    <span className="sr-only"> (required)</span>
                </>
            ) : field.label.endsWith('(optional)') ? null : (
                <span className="font-normal text-fg-2"> (optional)</span>
            )}
            {answered && !error ? (
                <span className="ml-2 inline-flex align-middle text-fg-2">
                    <Check aria-hidden="true" size={16} />
                    <span className="sr-only">Answered</span>
                </span>
            ) : null}
        </>
    );
    const hint = [field.helperText, lengthNote].filter(Boolean).join(' ') || undefined;
    const count = field.maxLength ? { length: value.length, max: field.maxLength } : undefined;

    if (field.options?.length) {
        const values = field.options.map((o) => o.value);
        const { selected, note } = parseBriefAnswer(value, values);
        return (
            <div data-brief-field={field.key} className="flex min-w-0 flex-col gap-3">
                <ChoiceChips
                    multiple
                    legend={label}
                    hint={[field.optionsPrompt, hint].filter(Boolean).join(' ') || undefined}
                    error={error}
                    options={field.options.map((o) => ({
                        value: o.value,
                        label: o.hint ? `${o.value} · ${o.hint}` : o.value,
                    }))}
                    value={selected}
                    onChange={(picked) => {
                        onChange(composeBriefAnswer(orderedChoices(picked, values), note));
                        onTouched();
                    }}
                />
                <Field label={field.notePrompt ?? 'Anything to add (optional)'} id={field.key} count={count}>
                    <Textarea
                        rows={3}
                        value={note}
                        maxLength={field.maxLength}
                        placeholder={field.placeholder}
                        onChange={(e) => onChange(composeBriefAnswer(selected, e.target.value))}
                        onBlur={onTouched}
                    />
                </Field>
                {field.example ? <Example text={field.example} /> : null}
            </div>
        );
    }

    return (
        <div data-brief-field={field.key} className="flex min-w-0 flex-col gap-2">
            <Field label={label} hint={hint} error={error} id={field.key} count={count}>
                {field.kind === 'input' ? (
                    <Input
                        value={value}
                        maxLength={field.maxLength}
                        placeholder={field.placeholder}
                        required={field.required}
                        onChange={(e) => onChange(e.target.value)}
                        onBlur={onTouched}
                    />
                ) : (
                    <Textarea
                        rows={field.rows ?? 5}
                        value={value}
                        maxLength={field.maxLength}
                        placeholder={field.placeholder}
                        required={field.required}
                        onChange={(e) => onChange(e.target.value)}
                        onBlur={onTouched}
                    />
                )}
            </Field>
            {field.example ? <Example text={field.example} /> : null}
        </div>
    );
}

/** A worked answer, one click away (brief-field-input.tsx ExampleDisclosure). */
function Example({ text }: { text: string }) {
    const [open, setOpen] = useState(false);
    const id = useId();
    return (
        <div className="flex flex-col items-start gap-2">
            <Button size="sm" variant="ghost" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
                {open ? 'Hide example' : 'See an example'}
            </Button>
            <p id={id} hidden={!open} className="rounded-md bg-sunken px-3 py-2 text-base text-fg-2 italic">
                {text}
            </p>
        </div>
    );
}
