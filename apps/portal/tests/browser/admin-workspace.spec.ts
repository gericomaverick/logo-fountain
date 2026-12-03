// Story 7.2 (D-02, FR36, UX J6/J7): the admin workspace overview. Gate: @ui. Drives /dev/admin-project with the poll,
// the images and Reprocess stubbed (the page is signed out; the real guard is covered by tests/Feature/AdminProjectApiTest.php).
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { expectOnePrimaryPerView } from './support/views';

const ID = '00000000-0000-4000-8000-0000000000a1';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4nGP4z8DwHwyBNBgAAEkHCfmTbWo0AAAAAElFTkSuQmCC', 'base64');

/** The fixture's own snapshot (from the first render), re-served by the poll with `patch` applied each call. */
async function stubPoll(page: Page, patch: (s: Record<string, unknown>, call: number) => Record<string, unknown> = (s) => s) {
    let call = 0;
    let base: Record<string, unknown> | null = null;
    const images: string[] = [];
    await page.route('https://img.test/**', (r) => {
        images.push(r.request().url());
        return r.fulfill({ status: 200, contentType: 'image/png', body: PNG });
    });
    await page.route(`**/api/admin/projects/${ID}`, async (r) => {
        call += 1;
        // The first render's page object: Inertia's <script data-page type=application/json> or the older #app[data-page].
        base ??= await page.evaluate(() => {
            const el = document.querySelector('script[data-page]') ?? document.getElementById('app');
            const raw = el?.tagName === 'SCRIPT' ? el.textContent : (el as HTMLElement | null)?.dataset.page;
            return JSON.parse(raw ?? '{}').props.snapshot as Record<string, unknown>;
        });
        return r.fulfill({ json: { snapshot: patch(structuredClone(base), call) } });
    });
    return { images, calls: () => call };
}

test('@ui admin workspace: summary, pending, concepts and properties', async ({ page }) => {
    await stubPoll(page);
    await page.goto('/dev/admin-project');
    await expect(page.getByRole('heading', { level: 1, name: 'Northvale Coffee · #00000000' })).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('[data-overview-status]')).toContainText('Concepts ready');
    await expect(page.locator('[data-cue="feedback"]')).toHaveText('Latest concept has 1 pending feedback request');
    await expect(page.locator('[data-cue="messages"]')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Outstanding revision requests' })).toContainText('Bolder wordmark, please.');
    await expect(page.locator('[data-concept]')).toHaveCount(2);
    await expect(page.locator('[data-concept="2"]')).toContainText('1 pending revision request');
    const props = page.getByRole('complementary', { name: 'Project properties' });
    await expect(props).toContainText('Sam Rivera (sam@example.com)');
    await expect(props).toContainText('Professional');
    await expect(props.locator('[data-order-status]')).toHaveText('Fulfilled');
    await expect(props.getByRole('heading', { name: 'Concepts' })).toBeVisible();
    // Only screens that exist get a section tab; no Reprocess while the order is fine.
    await expect(page.getByRole('navigation', { name: 'Project sections' }).getByRole('link')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Reprocess checkout session' })).toHaveCount(0);
});

test('@ui admin workspace: empty project shows the empty states', async ({ page }) => {
    await stubPoll(page);
    await page.goto('/dev/admin-project?empty=1');
    await expect(page.locator('[data-empty="pending"]')).toHaveText('Nothing is waiting on you.', { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'No concepts yet' })).toBeVisible();
});

test('@ui admin workspace: polling every 2 s updates in place without re-downloading images', async ({ page }) => {
    // Each poll re-signs the URLs (new query string) but keeps the imageKey, and on the 2nd poll the status moves on.
    const poll = await stubPoll(page, (s, call) => {
        const concepts = (s.concepts as Array<Record<string, unknown>>).map((c) => ({ ...c, imageUrl: `${String(c.imageUrl).split('?')[0]}?sig=${call + 1}` }));
        return { ...s, concepts, ...(call >= 2 ? { status: 'REVISIONS_IN_PROGRESS', overviewStatus: 'REVISIONS_IN_PROGRESS' } : {}) };
    });
    await page.goto('/dev/admin-project');
    const img = page.locator('[data-concept="2"] img');
    await expect(img).toHaveAttribute('src', 'https://img.test/c2.png?sig=1', { timeout: 15_000 });
    await expect.poll(() => poll.calls(), { timeout: 10_000 }).toBeGreaterThanOrEqual(2);
    await expect(page.locator('[data-overview-status]')).toContainText('Revisions in progress');
    await expect(img).toHaveAttribute('src', 'https://img.test/c2.png?sig=1');
    expect(poll.images.filter((u) => !u.endsWith('?sig=1'))).toEqual([]);
});

test('@ui admin workspace: a failing poll shows Reconnecting… and keeps the data', async ({ page }) => {
    await page.route('https://img.test/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
    await page.route(`**/api/admin/projects/${ID}`, (r) => r.fulfill({ status: 500, json: {} }));
    await page.goto('/dev/admin-project');
    await expect(page.getByText('Reconnecting…')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[data-concept]')).toHaveCount(2);
});

test('@ui admin workspace: Reprocess says it emails the customer and posts the session id', async ({ page }) => {
    await stubPoll(page);
    const posted: unknown[] = [];
    await page.route('**/api/admin/checkout/reprocess', (r) => {
        posted.push(r.request().postDataJSON());
        return r.fulfill({ json: { ok: true, deduped: false, projectId: ID, orderId: 'o1', clientId: 'cl', purchaserEmail: 'sam@example.com', orderStatus: 'FULFILLED', provisionedUserId: 'u', message: 'ok' } });
    });
    await page.goto('/dev/admin-project?stuck=1');
    const form = page.getByRole('form', { name: 'Reprocess checkout' });
    await expect(form).toContainText('also emails the customer', { timeout: 15_000 });
    await expect(form.getByLabel('Checkout session id')).toHaveValue('cs_test_fixture');
    await form.getByRole('button', { name: 'Reprocess checkout session' }).click();
    await expect(form.getByText('Checkout reprocessed. The project is set up and the customer has been emailed.')).toBeVisible();
    expect(posted).toEqual([{ session_id: 'cs_test_fixture' }]);
});

test('@ui admin workspace: a failed Reprocess shows the API error', async ({ page }) => {
    await stubPoll(page);
    await page.route('**/api/admin/checkout/reprocess', (r) => r.fulfill({ status: 409, json: { error: { message: 'Checkout session is not paid', code: 'CHECKOUT_SESSION_NOT_PAID' } } }));
    await page.goto('/dev/admin-project?stuck=1');
    await page.getByRole('button', { name: 'Reprocess checkout session' }).click({ timeout: 15_000 });
    await expect(page.getByText('Checkout session is not paid')).toBeVisible();
});

test('@ui admin workspace: one primary action and no axe violations', async ({ page }) => {
    await stubPoll(page);
    await page.goto('/dev/admin-project?stuck=1');
    await expect(page.locator('[data-concept]')).toHaveCount(2, { timeout: 15_000 });
    await expectOnePrimaryPerView(page, 'admin workspace');
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations).toEqual([]);
});
