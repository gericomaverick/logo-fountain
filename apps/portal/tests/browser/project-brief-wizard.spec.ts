// Story 6.5 UI half (C-05, C-06) with 6.6's submit (C-07). Gate: @brief&@ui. Drives /dev/project-brief?brief=0 (no brief yet: the wizard) and
// stubs the draft and submit APIs with page.route. Covers step gating, the 800 ms autosave to account and tab, reload restore with whitespace
// kept, errors that keep typed answers, and one submit through the confirm dialog. Function and content only (no screenshots).
import { expect, test, type Page } from '@playwright/test';

const ID = '00000000-0000-4000-8000-000000000001';
const DRAFT = `**/api/projects/${ID}/brief/draft`;
const SUBMIT = `**/api/projects/${ID}/brief`;
const URL = '/dev/project-brief?brief=0';
const FULL = {
    brandName: 'Northvale Coffee',
    industry: 'Coffee roastery',
    offerSummary: 'Small-batch beans.\nSold online.',
    audiencePrimary: 'Café owners',
    businessGoals: 'Look established',
    brandPersonality: 'Bold, Calm',
    styleDirection: 'Wordmark',
    usageContexts: 'Packaging — kraft bags',
};

type Put = { at: number; answers: Record<string, string> };

/** A pretend account: GET returns what the last PUT stored (or `initial`); every PUT is logged with its time. */
async function account(page: Page, initial: Record<string, string> | null = null, putStatus = 200, putBody: unknown = null) {
    const state = { stored: initial, puts: [] as Put[] };
    await page.route(DRAFT, async (route) => {
        const method = route.request().method();
        if (method === 'GET') return route.fulfill({ json: { draft: state.stored ? { answers: state.stored, updatedAt: '2026-11-02T09:30:00.000Z' } : null } });
        if (method === 'PUT') {
            const answers = (route.request().postDataJSON() as { answers: Record<string, string> }).answers;
            state.puts.push({ at: Date.now(), answers });
            if (putStatus !== 200) return route.fulfill({ status: putStatus, json: putBody });
            state.stored = answers;
            return route.fulfill({ json: { ok: true, updatedAt: '2026-11-02T09:31:00.000Z' } });
        }
        return route.fulfill({ json: { ok: true } });
    });
    return state;
}

const save = (page: Page) => page.locator('[data-brief-save]');
const open = async (page: Page) => {
    await page.goto(URL);
    await expect(page.getByRole('heading', { name: 'Brand foundations', level: 2 })).toBeVisible({ timeout: 15_000 });
};

test('@brief @ui Continue is gated by the section’s required answers and says which are missing', async ({ page }) => {
    await account(page);
    await open(page);
    await expect(page.getByText('Step 1 of 5 · Brand foundations')).toBeVisible();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.getByText('Cannot continue. 3 required answers are missing in Brand foundations.')).toBeVisible();
    await expect(page.getByText('Please complete: Brand name, Industry, What do you sell or offer?.')).toBeVisible();
    await expect(page.getByText('Brand name is required.')).toBeVisible();
    await expect(page.getByLabel('Brand name')).toBeFocused();

    await page.getByLabel('Brand name').fill('Northvale');
    await page.getByLabel('Industry').fill('   ');
    await page.getByLabel('What do you sell or offer?').fill('Beans');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.getByText('Cannot continue. 1 required answer is missing in Brand foundations.')).toBeVisible();
    await expect(page.getByLabel('Industry')).toBeFocused();

    await page.getByLabel('Industry').fill('Coffee');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Audience & objectives', level: 2 })).toBeFocused();
    await expect(page.getByText('Step 2 of 5 · Audience & objectives')).toBeVisible();
    // Back keeps answers; earlier steps are links back, later ones are not.
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.getByLabel('Brand name')).toHaveValue('Northvale');
    await expect(page.getByRole('navigation', { name: 'Brief steps' }).getByRole('button')).toHaveCount(0);
});

test('@brief @ui answers autosave 800 ms after the last change, to the account and to this tab', async ({ page }) => {
    const state = await account(page);
    await open(page);
    await expect(save(page)).toHaveText('Changes pending');

    await page.getByLabel('Brand name').pressSequentially('Nor');
    await page.waitForTimeout(500);
    await page.getByLabel('Brand name').pressSequentially('th');
    const last = Date.now();
    await page.waitForTimeout(500);
    expect(state.puts).toHaveLength(0); // the second burst restarted the 800 ms
    await expect.poll(() => state.puts.length, { timeout: 5_000 }).toBe(1);
    expect(state.puts[0]!.at - last).toBeGreaterThanOrEqual(700);
    expect(state.puts[0]!.answers.brandName).toBe('North');
    await expect(save(page)).toHaveText(/^Saved to your account at /);
    const tab = await page.evaluate((key) => sessionStorage.getItem(key), `logo-fountain:brief-draft:${ID}:v0`);
    expect(JSON.parse(tab ?? '{}').brandName).toBe('North');
    await page.waitForTimeout(1_200);
    expect(state.puts).toHaveLength(1); // nothing changed, nothing re-sent
});

test('@brief @ui a reload restores the draft, spaces and line breaks kept', async ({ page, context }) => {
    const state = await account(page);
    await open(page);
    const typed = '  Small-batch beans.\n\n  Sold online.  ';
    await page.getByLabel('What do you sell or offer?').fill(typed);
    await expect(save(page)).toHaveText(/^Saved to your account at /);
    expect(state.puts.at(-1)!.answers.offerSummary).toBe(typed);

    // The account draft wins over this tab's copy on reload (6.5 follow-up), so the ends are not trimmed.
    await page.reload();
    await expect(page.getByLabel('What do you sell or offer?')).toHaveValue(typed);

    // Another tab (no sessionStorage) picks the draft up from the account.
    const other = await context.newPage();
    await account(other, state.stored);
    await open(other);
    await expect(other.getByLabel('What do you sell or offer?')).toHaveValue(typed);
    await expect(save(other)).toHaveText(/^Saved to your account at /);
});

test('@brief @ui a refused save says why, keeps the answer in the tab, and offers a retry', async ({ page }) => {
    const state = await account(page, null, 403, { error: { code: 'INVALID_ORIGIN', message: 'Bad origin' } });
    await open(page);
    await page.getByLabel('Brand name').fill('Northvale');
    await expect(save(page)).toHaveText('Kept in this tab only — account save unavailable');
    await expect(page.getByText('This request couldn’t be verified. Reload the page and try again; your answers are kept in this tab.')).toBeVisible();
    await expect(page.getByLabel('Brand name')).toHaveValue('Northvale');
    await page.getByRole('button', { name: 'Retry save' }).click();
    await expect.poll(() => state.puts.length).toBe(2);
});

test('@brief @ui choices, review and one submit through the confirm dialog', async ({ page }) => {
    await account(page, FULL);
    let posts = 0;
    await page.route(SUBMIT, async (route) => {
        if (route.request().method() !== 'POST') return route.fallback();
        posts += 1;
        await new Promise((r) => setTimeout(r, 400));
        return route.fulfill({ json: { ok: true, version: 1 } });
    });
    await open(page);
    await expect(page.getByLabel('Brand name')).toHaveValue('Northvale Coffee');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    const personality = page.getByRole('group', { name: /^Brand personality/ });
    await expect(personality.getByRole('checkbox', { name: 'Bold' })).toBeChecked();
    await personality.getByRole('checkbox', { name: 'Modern' }).check();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    await expect(page.getByRole('heading', { name: 'Final review', level: 2 })).toBeVisible();
    await expect(page.locator('dd', { hasText: 'Modern, Bold, Calm' })).toBeVisible();
    await page.getByRole('button', { name: 'Submit brief' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ready to send this to your designer?' });
    const confirm = dialog.getByRole('button', { name: 'Yes, send my brief' });
    await expect(confirm).toHaveAttribute('aria-disabled', 'true');
    await confirm.click({ force: true }); // not acknowledged yet: nothing is sent
    expect(posts).toBe(0);
    await dialog.getByRole('checkbox', { name: 'I’ve reviewed my answers and I’m ready to send this to my designer.' }).check();
    await confirm.dblclick();
    await expect(page.getByText('Your brief is in — your designer now has your submission')).toBeVisible();
    expect(posts).toBe(1);
    await expect(page.getByRole('link', { name: 'Back to project overview' })).toHaveAttribute('href', `/project/${ID}`);
    expect(await page.evaluate((key) => sessionStorage.getItem(key), `logo-fountain:brief-draft:${ID}:v0`)).toBeNull();
});

test('@brief @ui a refused submit explains the API code and keeps every answer', async ({ page }) => {
    await account(page, FULL);
    await page.route(SUBMIT, (route) =>
        route.request().method() === 'POST' ? route.fulfill({ status: 400, json: { error: { code: 'BRIEF_LOCKED', message: 'Locked' } } }) : route.fallback(),
    );
    await open(page);
    await expect(page.getByLabel('Brand name')).toHaveValue('Northvale Coffee');
    for (let i = 0; i < 4; i += 1) await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByRole('button', { name: 'Submit brief' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('checkbox').check();
    await dialog.getByRole('button', { name: 'Yes, send my brief' }).click();
    await expect(dialog.getByText('This brief has already been sent, so it can’t be changed here.', { exact: false })).toBeVisible();
    await dialog.getByRole('button', { name: 'Go back and review' }).click();
    await expect(page.locator('dd', { hasText: 'Northvale Coffee' })).toBeVisible();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Practical context', level: 2 })).toBeVisible();
});

// 6.5 follow-up (critic notes 1 and 2).
test('@brief @ui an older tab copy never overwrites a newer account draft, and nothing is sent without an edit', async ({ page }) => {
    const state = await account(page, { ...FULL, brandName: 'Account Newer' });
    await page.addInitScript(([key, value]) => sessionStorage.setItem(key!, value!), [`logo-fountain:brief-draft:${ID}:v0`, JSON.stringify({ ...FULL, brandName: 'Tab Older' })]);
    await open(page);
    await expect(page.getByLabel('Brand name')).toHaveValue('Account Newer');
    await page.waitForTimeout(1_500);
    expect(state.puts).toHaveLength(0);
});

test('@brief @ui an unsaved tab copy beats an older account draft after a failed save, and is saved on reload', async ({ page }) => {
    await account(page, { ...FULL, brandName: 'Account Older' }, 500, { code: 'X' });
    await open(page);
    await page.getByLabel('Brand name').fill('Tab Newer');
    await expect(page.getByRole('button', { name: 'Retry save' })).toBeVisible({ timeout: 5_000 });
    await page.unroute(DRAFT);
    const state = await account(page, { ...FULL, brandName: 'Account Older' });
    await page.reload();
    await expect(page.getByLabel('Brand name')).toHaveValue('Tab Newer');
    await expect.poll(() => state.puts.length, { timeout: 5_000 }).toBe(1);
    expect(state.puts[0]!.answers.brandName).toBe('Tab Newer');
});

test('@brief @ui leaving the page inside the 800 ms still saves the last edit, once', async ({ page }) => {
    // A keepalive request outlives the page, so the route may never answer it: count what the page sent.
    const sent: string[] = [];
    page.on('request', (r) => {
        if (r.method() === 'PUT' && r.url().includes('/brief/draft')) sent.push(r.postData() ?? '');
    });
    await account(page);
    await open(page);
    await page.getByLabel('Brand name').pressSequentially('Quick');
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide'))); // what leaving fires; the unmount path shares the flush
    await expect.poll(() => sent.length, { timeout: 500 }).toBeGreaterThanOrEqual(1); // before the 800 ms timer could fire
    await page.waitForTimeout(1_200);
    expect(sent).toHaveLength(1);
    expect(JSON.parse(sent[0]!).answers.brandName).toBe('Quick');
});
