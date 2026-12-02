import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
    BRIEF_SECTIONS,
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
    missingRequiredFields,
    nextStepIndex,
    normalizeBriefAnswers,
    parseBriefAnswer,
    parseBriefDraft,
    previousStepIndex,
    requiredFieldLabels,
    savePresentation,
    validationSummary,
} from '../../resources/js/lib/brief.ts';

// Story 6.5 UI half: the wizard's rules, as Next's lib/brief*.ts and brief-feedback.ts.

const filled = {
    ...EMPTY_BRIEF_ANSWERS,
    brandName: 'Northvale',
    industry: 'Coffee',
    offerSummary: 'Beans',
};

describe('questions', () => {
    test('four sections then review; eight required answers', () => {
        assert.deepEqual(STEP_LABELS, ['Brand foundations', 'Audience & objectives', 'Creative direction', 'Practical context', 'Review']);
        assert.equal(REVIEW_STEP_INDEX, 4);
        assert.equal(Object.keys(EMPTY_BRIEF_ANSWERS).length, 16);
        assert.deepEqual(missingRequiredFields(EMPTY_BRIEF_ANSWERS), [
            'brandName',
            'industry',
            'offerSummary',
            'audiencePrimary',
            'businessGoals',
            'brandPersonality',
            'styleDirection',
            'usageContexts',
        ]);
        assert.deepEqual(BRIEF_SECTIONS[2]!.fields.find((f) => f.key === 'brandPersonality')!.options!.length, 12);
    });

    test('normalize trims, cuts to the limit, keeps inner newlines, and reads v1 keys', () => {
        const n = normalizeBriefAnswers({
            brandName: `  ${'x'.repeat(130)} `,
            offerSummary: ' a\n\n b ',
            styleNotes: 'old',
        })!;
        assert.equal(n.brandName.length, 120);
        assert.equal(n.offerSummary, 'a\n\n b');
        assert.equal(n.styleDirection, 'old');
        assert.equal(normalizeBriefAnswers('x'), null);
    });
});

describe('steps', () => {
    test('continue is gated by the section’s required answers; whitespace is not an answer', () => {
        assert.deepEqual(canAdvanceFromStep(EMPTY_BRIEF_ANSWERS, 0), {
            ok: false,
            missing: ['brandName', 'industry', 'offerSummary'],
        });
        assert.deepEqual(canAdvanceFromStep({ ...filled, industry: '   ' }, 0), { ok: false, missing: ['industry'] });
        assert.equal(nextStepIndex(0, filled), 1);
        assert.equal(nextStepIndex(1, filled), 1);
        assert.equal(nextStepIndex(4, filled), 4);
        assert.equal(previousStepIndex(0), 0);
        assert.deepEqual(requiredFieldLabels(['brandName', 'industry'], BRIEF_SECTIONS[0]), ['Brand name', 'Industry']);
        assert.equal(validationSummary(1, 'Brand foundations'), 'Cannot continue. 1 required answer is missing in Brand foundations.');
        assert.equal(validationSummary(2, 'Creative direction'), 'Cannot continue. 2 required answers are missing in Creative direction.');
    });

    test('field feedback says "is required" once touched or attempted, and notes an over-long answer', () => {
        const field = BRIEF_SECTIONS[0]!.fields[0]!;
        assert.equal(fieldFeedback(field, '', false, false).error, undefined);
        assert.equal(fieldFeedback(field, ' ', true, false).error, 'Brand name is required.');
        assert.equal(fieldFeedback(field, 'x'.repeat(121), true, false).lengthNote, 'Only the first 120 characters are saved to your account or submitted.');
        assert.equal(fieldFeedback(field, 'N', true, false).answered, true);
    });
});

describe('choices', () => {
    test('compose and parse round-trip, the note kept as typed', () => {
        assert.equal(composeBriefAnswer(['Bold', 'Calm'], ''), 'Bold, Calm');
        assert.equal(composeBriefAnswer(['Bold'], 'warm '), 'Bold — warm ');
        assert.equal(composeBriefAnswer([], 'own words'), 'own words');
        assert.deepEqual(parseBriefAnswer('Bold, Calm — warm \n', ['Bold', 'Calm']), { selected: ['Bold', 'Calm'], note: 'warm \n' });
        assert.deepEqual(parseBriefAnswer('Bold and brave', ['Bold']), {
            selected: [],
            note: 'Bold and brave',
        });
    });
});

describe('drafts', () => {
    test('storage key, parse and change detection as Next', () => {
        assert.equal(briefDraftStorageKey('p1', null), 'logo-fountain:brief-draft:p1:v0');
        assert.equal(parseBriefDraft('{bad'), null);
        assert.equal(parseBriefDraft(JSON.stringify({ brandName: 'N' }))!.brandName, 'N');
        assert.equal(hasBriefAnswerChanges(EMPTY_BRIEF_ANSWERS, EMPTY_BRIEF_ANSWERS), false);
        assert.equal(hasBriefAnswerChanges({ ...EMPTY_BRIEF_ANSWERS, tagline: ' ' }, EMPTY_BRIEF_ANSWERS), true);
    });

    test('the save line claims the account only for the acknowledged snapshot', () => {
        assert.equal(savePresentation('a', false, null).text, 'Loading your draft…');
        assert.equal(savePresentation('a', true, null).text, 'Changes pending');
        assert.equal(
            savePresentation('a', true, {
                snapshot: 'b',
                phase: 'saved',
                local: true,
            }).text,
            'Changes pending',
        );
        assert.equal(
            savePresentation('a', true, {
                snapshot: 'a',
                phase: 'saving',
                local: true,
            }).text,
            'Saving to your account…',
        );
        assert.equal(
            savePresentation('a', true, {
                snapshot: 'a',
                phase: 'failed',
                local: true,
            }).text,
            'Kept in this tab only — account save unavailable',
        );
        assert.equal(
            savePresentation('a', true, {
                snapshot: 'a',
                phase: 'failed',
                local: false,
            }).text,
            'Not saved — keep this tab open and try again',
        );
        assert.equal(savePresentation('a', true, { snapshot: 'a', phase: 'saved', local: true }, true).kind, 'warning');
        assert.match(
            savePresentation('a', true, { snapshot: 'a', phase: 'saved', local: true, updatedAt: '2026-11-02T09:30:00.000Z' }, false, 'UTC').text,
            /^Saved to your account at 0?9:30/,
        );
        assert.equal(
            savePresentation('a', true, {
                snapshot: 'a',
                phase: 'saved',
                local: true,
            }).text,
            'Account save acknowledged',
        );
    });
});

describe('errors', () => {
    test('API codes become plain sentences; unknown codes keep the API message', () => {
        assert.match(briefError({ error: { code: 'BRIEF_LOCKED' } }, 'x'), /already been sent/);
        assert.match(briefError({ error: { code: 'PROJECT_NOT_FOUND' } }, 'x'), /can’t find this project/);
        assert.match(briefError({ error: { code: 'INVALID_ORIGIN' } }, 'x'), /couldn’t be verified/);
        assert.equal(
            briefError(
                {
                    error: {
                        code: 'X',
                        message: 'Boom',
                        details: { nextStep: 'Retry.' },
                    },
                },
                'x',
            ),
            'Boom Retry.',
        );
        assert.equal(briefError(null, 'Failed to submit brief.'), 'Failed to submit brief.');
        assert.equal(isLastingSaveError({ error: { code: 'BRIEF_LOCKED' } }), true);
        assert.equal(
            isLastingSaveError({
                error: { code: 'INVALID_BRIEF_DRAFT_PAYLOAD' },
            }),
            false,
        );
    });
});
