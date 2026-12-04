// Story 7.5a (D-05 upload, X-13): the admin Concepts manager. Gate: @ui. Drives /dev/admin-concepts (fixture props, no
// database) and stubs the list and upload APIs with page.route; the real guard and API are tests/Feature/AdminConceptsApiTest.php.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const ID = '00000000-0000-4000-8000-0000000000a1';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4nGP4z8DwHwyBNBgAAEkHCfmTbWo0AAAAAElFTkSuQmCC', 'base64');
const concept = (n: number) => ({ id: `c${n}`, number: n, status: 'published', notes: null, revisionVersion: 1, imageUrl: `https://img.test/c${n}.png?sig=1`, imageKey: `k${n}`, pendingRevisionCount: 0, unresolvedFeedbackCount: 0 });

/** Stubs the APIs; returns the upload request bodies' requestKeys, in order. */
async function stub(page: Page, upload: 'ok' | 'refuse' | 'lose') {
    let concepts = [concept(1)];
    const keys: string[] = [];
    await page.route('https://img.test/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
    await page.route(`**/api/projects/${ID}/read-state`, (r) => r.fulfill({ json: { ok: true } }));
    await page.route(`**/api/admin/projects/${ID}/concepts`, async (r) => {
        if (r.request().method() === 'GET') return r.fulfill({ json: { concepts, projectStatus: 'CONCEPTS_READY', conceptlessPendingRevisionCount: 0, pendingRevisionRequests: [] } });
        keys.push(/name="requestKey"\r\n\r\n([0-9a-f-]{36})/.exec(r.request().postDataBuffer()?.toString('latin1') ?? '')?.[1] ?? '');
        if (upload === 'refuse') return r.fulfill({ status: 409, json: { error: { message: 'Project state does not allow publication', code: 'INVALID_PROJECT_STATUS_TRANSITION' } } });
        if (upload === 'lose' && keys.length === 1) return r.abort('connectionreset');
        concepts = [...concepts, concept(2)];
        return r.fulfill({ json: { ok: true, concept: { id: 'c2', number: 2, status: 'published', notes: null }, projectStatus: 'CONCEPTS_READY' } });
    });
    return keys;
}

async function choose(page: Page) {
    await page.locator('input[type="file"]').setInputFiles({ name: 'mark.png', mimeType: 'image/png', buffer: PNG });
}

async function axe(page: Page) {
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations).toEqual([]);
}

test('@ui admin concepts: list, upload and the new concept in the list', async ({ page }) => {
    await stub(page, 'ok');
    await page.goto('/dev/admin-concepts');
    await expect(page.getByRole('heading', { level: 1, name: 'Concepts manager' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: 'Concepts' })).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('[data-concept-number]')).toHaveCount(1);
    const submit = page.getByRole('button', { name: 'Upload concept' });
    await expect(submit).toBeDisabled();
    await axe(page);
    await choose(page);
    await page.getByLabel('Notes').fill('First round');
    await submit.click();
    await expect(page.getByText('Concept #2 uploaded and published.')).toBeVisible();
    await expect(page.locator('[data-concept-number]')).toHaveCount(2);
    await expect(page.getByLabel('Notes')).toHaveValue('');
    await axe(page);
});

test('@ui admin concepts: a refusal shows the API message', async ({ page }) => {
    await stub(page, 'refuse');
    await page.goto('/dev/admin-concepts');
    await expect(page.getByRole('heading', { level: 1, name: 'Concepts manager' })).toBeVisible({ timeout: 15_000 });
    await choose(page);
    await page.getByRole('button', { name: 'Upload concept' }).click();
    await expect(page.getByText('Project state does not allow publication')).toBeVisible();
    await expect(page.locator('[data-concept-number]')).toHaveCount(1);
    await axe(page);
});

test('@ui admin concepts: a lost answer keeps the requestKey, so the retry replays it', async ({ page }) => {
    const keys = await stub(page, 'lose');
    await page.goto('/dev/admin-concepts');
    await expect(page.getByRole('heading', { level: 1, name: 'Concepts manager' })).toBeVisible({ timeout: 15_000 });
    await choose(page);
    await page.getByRole('button', { name: 'Upload concept' }).click();
    await expect(page.getByText('We could not confirm the upload; try again and it will not be published twice.')).toBeVisible();
    await page.getByRole('button', { name: 'Upload concept' }).click();
    await expect(page.getByText('Concept #2 uploaded and published.')).toBeVisible();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(keys[1]).toBe(keys[0]);
});
