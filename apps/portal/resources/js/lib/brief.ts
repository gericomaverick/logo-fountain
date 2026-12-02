// Story 6.5 UI half (C-05, C-06) and 6.6 (C-07): the brief's questions and the wizard's pure rules. No imports, so
// tests/js runs it under node:test. Sources (apps/web/src): lib/brief.ts (briefSections, EMPTY_BRIEF_ANSWERS,
// normalizeBriefAnswers, missingRequiredFields, requiredFieldLabels), lib/brief-choices.ts, lib/brief-wizard.ts,
// lib/brief-draft.ts, lib/brief-submission-confirmation.ts, app/project/[id]/brief/brief-feedback.ts.

export type BriefFieldKey =
    | 'brandName'
    | 'tagline'
    | 'industry'
    | 'offerSummary'
    | 'audiencePrimary'
    | 'audienceSecondary'
    | 'businessGoals'
    | 'brandPersonality'
    | 'styleDirection'
    | 'colorPreferences'
    | 'mustInclude'
    | 'avoidanceNotes'
    | 'usageContexts'
    | 'deliverablesContext'
    | 'competitors'
    | 'additionalNotes';

export type BriefAnswers = Record<BriefFieldKey, string>;

/** A choice for a hard-to-answer-cold question. `value` is stored; `hint` explains it. */
export type BriefFieldOption = { value: string; hint?: string };

export type BriefFieldDefinition = {
    key: BriefFieldKey;
    label: string;
    required?: boolean;
    kind?: 'input' | 'textarea';
    rows?: number;
    placeholder?: string;
    helperText?: string;
    maxLength?: number;
    example?: string;
    options?: readonly BriefFieldOption[];
    optionsPrompt?: string;
    notePrompt?: string;
};

export type BriefSectionDefinition = {
    id: string;
    title: string;
    description: string;
    fields: BriefFieldDefinition[];
};
/** What BriefDocument reads (6.6). */
export type BriefSectionView = {
    id: string;
    title: string;
    fields: { key: string; label: string }[];
};

export const EMPTY_BRIEF_ANSWERS: BriefAnswers = {
    brandName: '',
    tagline: '',
    industry: '',
    offerSummary: '',
    audiencePrimary: '',
    audienceSecondary: '',
    businessGoals: '',
    brandPersonality: '',
    styleDirection: '',
    colorPreferences: '',
    mustInclude: '',
    avoidanceNotes: '',
    usageContexts: '',
    deliverablesContext: '',
    competitors: '',
    additionalNotes: '',
};

const opts = (...values: string[]): BriefFieldOption[] => values.map((value) => ({ value }));

export const BRIEF_SECTIONS: BriefSectionDefinition[] = [
    {
        id: 'brand-core',
        title: 'Brand foundations',
        description: 'Who you are, what you do, and what this logo needs to communicate.',
        fields: [
            {
                key: 'brandName',
                label: 'Brand name',
                required: true,
                kind: 'input',
                maxLength: 120,
                placeholder: 'e.g. Northvale Analytics',
                helperText: 'Exactly as it should be spelled and capitalised in the logo.',
            },
            {
                key: 'tagline',
                label: 'Tagline / strapline',
                kind: 'input',
                maxLength: 140,
                placeholder: 'Optional — include only if it should appear with the logo',
                example: 'Numbers, minus the headache',
            },
            {
                key: 'industry',
                label: 'Industry',
                required: true,
                kind: 'input',
                maxLength: 120,
                placeholder: 'e.g. B2B SaaS, wellness clinic, coffee roastery',
            },
            {
                key: 'offerSummary',
                label: 'What do you sell or offer?',
                required: true,
                kind: 'textarea',
                rows: 6,
                maxLength: 700,
                helperText: 'A clear one-paragraph summary helps us design with the right commercial context.',
                placeholder: 'We provide subscription accounting software for UK freelancers and sole traders.',
                example:
                    'We roast and deliver single-origin coffee to independent cafés across the North West. Customers subscribe for a weekly or fortnightly delivery, and we handle the grind profile for their machine. Most of our growth comes from café owners recommending us to each other.',
            },
        ],
    },
    {
        id: 'audience-goals',
        title: 'Audience & objectives',
        description: 'Who the logo should speak to and what outcome it should support.',
        fields: [
            {
                key: 'audiencePrimary',
                label: 'Primary target audience',
                required: true,
                kind: 'textarea',
                rows: 5,
                maxLength: 500,
                placeholder: 'Who buys from you most often? Include traits like role, age band, context, or budget.',
                example:
                    'Independent café owners, mostly 30–50, running one or two sites. They care about quality and provenance, they are time-poor, and they buy from people they trust rather than from catalogues.',
            },
            {
                key: 'audienceSecondary',
                label: 'Secondary audience (optional)',
                kind: 'textarea',
                rows: 5,
                maxLength: 400,
                placeholder: 'Any second audience that should still feel represented.',
                example: 'Home subscribers who discovered us through a café and now order a bag a month for themselves.',
            },
            {
                key: 'businessGoals',
                label: 'What should this logo help achieve?',
                required: true,
                kind: 'textarea',
                rows: 5,
                maxLength: 500,
                placeholder: 'e.g. Look more premium, increase trust with enterprise buyers, stand out from local competitors.',
                example:
                    'Look established enough that a café owner trusts us with a standing order. Right now our handmade look reads as a hobby, and we lose deals to bigger roasters on credibility alone.',
            },
        ],
    },
    {
        id: 'creative-direction',
        title: 'Creative direction',
        description: 'Preferred style signals and strong do/don’t guidance.',
        fields: [
            {
                key: 'brandPersonality',
                label: 'Brand personality',
                required: true,
                kind: 'textarea',
                rows: 5,
                maxLength: 400,
                optionsPrompt: 'Pick three to five that fit. There are no wrong answers here.',
                notePrompt: 'Anything else about how it should feel (optional)',
                options: opts(
                    'Modern',
                    'Classic',
                    'Minimal',
                    'Bold',
                    'Playful',
                    'Premium',
                    'Approachable',
                    'Technical',
                    'Handcrafted',
                    'Trustworthy',
                    'Energetic',
                    'Calm',
                ),
                placeholder: 'e.g. We want to feel like the grown-up option without being stuffy.',
            },
            {
                key: 'styleDirection',
                label: 'Style direction',
                required: true,
                kind: 'textarea',
                rows: 6,
                maxLength: 700,
                optionsPrompt: 'Which kinds of logo appeal to you? Pick as many as you like — or tell us you are not sure.',
                notePrompt: 'Anything specific about type, shape or feel (optional)',
                options: [
                    {
                        value: 'Wordmark',
                        hint: 'Your name set in distinctive type — think Google',
                    },
                    {
                        value: 'Lettermark',
                        hint: 'Your initials or a monogram — think HBO',
                    },
                    {
                        value: 'Icon with wordmark',
                        hint: 'A symbol beside the name — think Adidas',
                    },
                    {
                        value: 'Abstract symbol',
                        hint: 'A shape that stands for you — think Nike',
                    },
                    {
                        value: 'Emblem or badge',
                        hint: 'Name inside a contained shape — think Starbucks',
                    },
                    {
                        value: 'Illustrated or mascot',
                        hint: 'A character or drawn scene',
                    },
                    {
                        value: 'Not sure yet',
                        hint: 'Happy for the designer to recommend',
                    },
                ],
                placeholder: 'e.g. Something that still reads at the size of a stamp on a coffee bag.',
            },
            {
                key: 'colorPreferences',
                label: 'Colour preferences',
                kind: 'textarea',
                rows: 5,
                maxLength: 400,
                optionsPrompt: 'Any direction you already know? Leave it blank if you would rather we explored.',
                notePrompt: 'Specific colours, or any to avoid (optional)',
                options: opts(
                    'Keep our existing colours',
                    'Warm reds and oranges',
                    'Cool blues and greens',
                    'Earthy and natural',
                    'Bright and vivid',
                    'Muted and understated',
                    'Black and white only',
                    'No preference',
                ),
                placeholder: 'e.g. Avoid green — our main competitor owns it locally.',
            },
            {
                key: 'mustInclude',
                label: 'Must include',
                kind: 'textarea',
                rows: 5,
                maxLength: 450,
                placeholder: 'Required symbols, initials, wording, cultural references, or legal marks.',
                example: 'The word “Roasters” has to stay in the logo, and we need the ® after the name.',
            },
            {
                key: 'avoidanceNotes',
                label: 'Avoid / anti-goals',
                kind: 'textarea',
                rows: 5,
                maxLength: 450,
                helperText: 'Knowing what you dislike narrows things down faster than almost anything else.',
                placeholder: 'What should the designer avoid? e.g. Generic gradients, mascot style, script fonts.',
                example: 'No coffee beans and no steam swirls — every roaster near us uses them. Nothing that looks hand-drawn.',
            },
        ],
    },
    {
        id: 'practical-context',
        title: 'Practical context',
        description: 'Where the logo appears and any real-world constraints.',
        fields: [
            {
                key: 'usageContexts',
                label: 'Where will this logo be used most?',
                required: true,
                kind: 'textarea',
                rows: 5,
                maxLength: 500,
                optionsPrompt: 'Tick everywhere you expect to use it. This decides how simple the mark has to be.',
                notePrompt: 'Anywhere unusual we should plan for (optional)',
                options: opts(
                    'Website',
                    'Social media',
                    'App icon',
                    'Business cards',
                    'Signage',
                    'Packaging',
                    'Clothing or merch',
                    'Vehicles',
                    'Email signature',
                    'Print advertising',
                    'Invoices and documents',
                ),
                placeholder: 'e.g. Stamped into the side of a kraft coffee bag, one colour.',
            },
            {
                key: 'deliverablesContext',
                label: 'Deliverable context (optional)',
                kind: 'textarea',
                rows: 5,
                maxLength: 400,
                placeholder: 'Anything the team should optimise for now: print-first, icon-first, motion-ready, etc.',
                example: 'Print first — most of what we produce is physical packaging, so it has to work in a single colour.',
            },
            {
                key: 'competitors',
                label: 'Competitors or references',
                kind: 'textarea',
                rows: 5,
                maxLength: 500,
                helperText: 'Logos you admire are just as useful as competitors, even from other industries.',
                placeholder: 'Share competitor names/links and what you do or don’t like about their branding.',
                example:
                    'Climpson & Sons feel close to right — confident but not shouty. Our nearest competitor uses a bean-and-swirl mark we want to stay well clear of.',
            },
            {
                key: 'additionalNotes',
                label: 'Anything else we should know?',
                kind: 'textarea',
                rows: 5,
                maxLength: 500,
                placeholder: 'Optional final notes that don’t fit elsewhere.',
                example: 'We are rebranding ahead of a second site opening in March, so signage is the first thing it has to work on.',
            },
        ],
    },
];

const REQUIRED_FIELDS: BriefFieldKey[] = [
    'brandName',
    'industry',
    'offerSummary',
    'audiencePrimary',
    'businessGoals',
    'brandPersonality',
    'styleDirection',
    'usageContexts',
];
const KEYS = Object.keys(EMPTY_BRIEF_ANSWERS) as BriefFieldKey[];
const MAX: Record<BriefFieldKey, number> = Object.fromEntries(BRIEF_SECTIONS.flatMap((s) => s.fields.map((f) => [f.key, f.maxLength ?? 800]))) as Record<
    BriefFieldKey,
    number
>;

/** Next's normalizeBriefAnswers: trimmed and cut to each field's limit (what the server stores); v1 keys fall back. */
export function normalizeBriefAnswers(value: unknown): BriefAnswers | null {
    if (typeof value !== 'object' || value === null) return null;
    const raw = value as Record<string, unknown>;
    const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    const next = { ...EMPTY_BRIEF_ANSWERS };
    for (const key of KEYS) next[key] = clean(raw[key], MAX[key]);
    if (!next.offerSummary) next.offerSummary = clean(raw.description, 700);
    if (!next.styleDirection) next.styleDirection = clean(raw.styleNotes, 700);
    return next;
}

export function missingRequiredFields(answers: BriefAnswers, section?: BriefSectionDefinition): BriefFieldKey[] {
    const required = section ? section.fields.filter((f) => f.required).map((f) => f.key) : REQUIRED_FIELDS;
    return required.filter((key) => !answers[key]);
}

export function requiredFieldLabels(keys: BriefFieldKey[], section?: BriefSectionDefinition): string[] {
    if (!section) return keys;
    const labels = new Map(section.fields.map((f) => [f.key, f.label]));
    return keys.map((key) => labels.get(key) ?? key);
}

// ---- Wizard steps (lib/brief-wizard.ts) ----

export const REVIEW_STEP_INDEX = BRIEF_SECTIONS.length;
export const STEP_LABELS = [...BRIEF_SECTIONS.map((s) => s.title), 'Review'];

export function canAdvanceFromStep(answers: BriefAnswers, step: number): { ok: true } | { ok: false; missing: BriefFieldKey[] } {
    const section = BRIEF_SECTIONS[step];
    if (!section) return { ok: true };
    const missing = missingRequiredFields(normalizeBriefAnswers(answers)!, section);
    return missing.length > 0 ? { ok: false, missing } : { ok: true };
}

export function nextStepIndex(step: number, answers: BriefAnswers): number {
    return canAdvanceFromStep(answers, step).ok ? Math.min(step + 1, REVIEW_STEP_INDEX) : step;
}

export function previousStepIndex(step: number): number {
    return Math.max(step - 1, 0);
}

/** "Cannot continue. 2 required answers are missing in Brand foundations." (brief-form.tsx exposeMissing). */
export function validationSummary(count: number, sectionTitle: string): string {
    return `Cannot continue. ${count} required answer${count === 1 ? ' is' : 's are'} missing in ${sectionTitle}.`;
}

// ---- Drafts (lib/brief-draft.ts) ----

export function briefDraftStorageKey(projectId: string, latestBriefVersion: number | null): string {
    return `logo-fountain:brief-draft:${projectId}:v${latestBriefVersion ?? 0}`;
}

export function parseBriefDraft(raw: string | null): BriefAnswers | null {
    if (!raw) return null;
    try {
        return normalizeBriefAnswers(JSON.parse(raw) as unknown);
    } catch {
        return null;
    }
}

export function mergeWithBriefDefaults(value: Partial<BriefAnswers> | null | undefined): BriefAnswers {
    return value ? { ...EMPTY_BRIEF_ANSWERS, ...value } : { ...EMPTY_BRIEF_ANSWERS };
}

export function hasBriefAnswerChanges(current: Partial<BriefAnswers>, baseline: Partial<BriefAnswers>): boolean {
    const a = mergeWithBriefDefaults(current);
    const b = mergeWithBriefDefaults(baseline);
    return KEYS.some((key) => a[key] !== b[key]);
}

// ---- Choice questions (lib/brief-choices.ts): the stored answer stays one string, "Bold, Calm — own words". ----

const SEPARATOR = ' — ';
const JOIN = ', ';

/** The note is kept exactly as typed (this runs on every keystroke; trimming would eat the space being typed). */
export function composeBriefAnswer(selected: string[], note: string): string {
    const picked = selected.filter((v) => v.trim().length > 0).join(JOIN);
    if (!picked) return note;
    if (note.length === 0) return picked;
    return `${picked}${SEPARATOR}${note}`;
}

/** Only offered values count as picks; anything else is the person's own words, kept whole. */
export function parseBriefAnswer(value: string, options: readonly string[]): { selected: string[]; note: string } {
    if (!value.trim()) return { selected: [], note: '' };
    const at = value.indexOf(SEPARATOR);
    const head = at === -1 ? value : value.slice(0, at);
    const tail = at === -1 ? '' : value.slice(at + SEPARATOR.length);
    const byLower = new Map(options.map((o) => [o.toLowerCase(), o]));
    const selected: string[] = [];
    for (const part of head.split(JOIN).map((p) => p.trim())) {
        const match = byLower.get(part.toLowerCase());
        if (!match) return { selected: [], note: value };
        if (!selected.includes(match)) selected.push(match);
    }
    return { selected, note: tail };
}

/** Picks in the order the question lists them. */
export function orderedChoices(picked: readonly string[], options: readonly string[]): string[] {
    return options.filter((v) => picked.includes(v));
}

// ---- Field feedback and the save line (brief-feedback.ts) ----

export function fieldFeedback(field: BriefFieldDefinition, value: string, touched: boolean, attempted: boolean) {
    const text = value.trim();
    const limit = field.maxLength ?? 800;
    return {
        error: (attempted || touched) && field.required && !text ? `${field.label} is required.` : undefined,
        answered: touched && text.length > 0 && text.length <= limit,
        lengthNote: text.length > limit ? `Only the first ${limit} characters are saved to your account or submitted.` : undefined,
    };
}

export type SaveRecord = {
    snapshot: string;
    phase: 'saving' | 'saved' | 'failed';
    local: boolean;
    updatedAt?: string | undefined;
};
export type SaveKind = 'pending' | 'device' | 'warning' | 'saved';

/** Only the exact snapshot the PUT acknowledged shows as saved to the account. */
export function savePresentation(
    snapshot: string,
    loaded: boolean,
    record: SaveRecord | null,
    shortened = false,
    timeZone?: string,
): { kind: SaveKind; text: string } {
    if (!loaded) return { kind: 'pending', text: 'Loading your draft…' };
    if (!record || record.snapshot !== snapshot) return { kind: 'pending', text: 'Changes pending' };
    if (record.phase === 'saving') return { kind: 'pending', text: 'Saving to your account…' };
    if (record.phase === 'failed')
        return record.local
            ? {
                  kind: 'device',
                  text: 'Kept in this tab only — account save unavailable',
              }
            : {
                  kind: 'warning',
                  text: 'Not saved — keep this tab open and try again',
              };
    if (shortened)
        return {
            kind: 'warning',
            text: 'Account copy shortened — see field notes',
        };
    const date = record.updatedAt ? new Date(record.updatedAt) : null;
    return {
        kind: 'saved',
        text:
            date && !Number.isNaN(date.getTime())
                ? `Saved to your account at ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', ...(timeZone ? { timeZone } : {}) })}`
                : 'Account save acknowledged',
    };
}

// ---- Submission (lib/brief-submission-confirmation.ts) and the API's error codes ----

export const BRIEF_SUBMISSION_CONFIRMATION_COPY = {
    title: 'Ready to send this to your designer?',
    body: 'You’ve done the hard part — nice work. This is what your designer will work from, so take a last look: you won’t be able to change it once it’s sent. If something needs correcting later, message your designer and they’ll pick it up.',
    checkboxLabel: 'I’ve reviewed my answers and I’m ready to send this to my designer.',
    confirmLabel: 'Yes, send my brief',
    cancelLabel: 'Go back and review',
} as const;

/**
 * Plain sentences for the codes ProjectBriefController and SubmitBrief return (PUT draft and POST brief). Typed answers
 * always stay on screen, so every sentence can say so. Unknown codes fall back to the API's message and next step.
 */
export function briefError(payload: unknown, fallback: string): string {
    const err = (
        payload as {
            error?:
                | {
                      code?: string;
                      message?: string;
                      details?: { nextStep?: string };
                  }
                | string;
        } | null
    )?.error;
    const code = typeof err === 'object' && err ? err.code : undefined;
    switch (code) {
        case 'BRIEF_LOCKED':
            return 'This brief has already been sent, so it can’t be changed here. Reload the page to see what your designer has.';
        case 'BRIEF_CONFLICT':
            return 'Your brief couldn’t be sent just now. Your answers are still here; try again.';
        case 'INVALID_BRIEF_PAYLOAD':
            return 'Some required answers are missing. Go back through the steps, fill in the ones marked required, and try again.';
        case 'INVALID_BRIEF_DRAFT_PAYLOAD':
            return 'Your answers couldn’t be saved to your account. They’re still here; reload the page if this keeps happening.';
        case 'PROJECT_NOT_FOUND':
            return 'We can’t find this project any more. Go back to your projects and open it again.';
        case 'UNAUTHORIZED':
            return 'You’ve been signed out. Sign in again in another tab; your answers are still here.';
        case 'INVALID_ORIGIN':
            return 'This request couldn’t be verified. Reload the page and try again; your answers are kept in this tab.';
        case 'RATE_LIMITED':
            return 'Too many requests. Wait a moment and try again.';
    }
    if (typeof err === 'string') return err;
    const message = err?.message ?? fallback;
    return err?.details?.nextStep ? `${message} ${err.details.nextStep}` : message;
}

/** A failed draft save with one of these codes won't fix itself by retrying: say why next to the save line. */
export function isLastingSaveError(payload: unknown): boolean {
    const code = (payload as { error?: { code?: string } } | null)?.error?.code;
    return code === 'BRIEF_LOCKED' || code === 'PROJECT_NOT_FOUND' || code === 'UNAUTHORIZED' || code === 'INVALID_ORIGIN';
}
