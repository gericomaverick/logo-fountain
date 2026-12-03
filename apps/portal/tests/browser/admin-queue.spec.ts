// Story 7.1 UI (A-01, UX J6): the admin Queue. Gate: @ui. Drives /dev/admin with the API stubbed
// (the page is signed out; the real guard is covered by tests/Feature/DashboardPageTest.php).
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const C = '00000000-0000-4000-8000-0000000000c3';
const D = '00000000-0000-4000-8000-0000000000d4';
const row = (id: string, o: Record<string, unknown>) => ({
    id, status: 'IN_DESIGN', overviewStatus: 'IN_DESIGN', packageCode: 'essential', name: null, clientName: 'Client', clientContact: null,
    pendingFeedbackCount: 0, hasNewMessages: false, hasNewConcepts: false, stuck: false, stuckReason: null, chips: [], href: `/admin/projects/${id}`, ...o,
});
const QUEUE = {
    sections: {
        'needs-action': [
            row(A, { name: 'Northvale Coffee', status: 'CONCEPTS_READY', overviewStatus: 'CONCEPTS_READY', pendingFeedbackCount: 2, chips: [{ kind: 'feedback', count: 2 }, { kind: 'messages' }], hasNewMessages: true, href: `/admin/projects/${A}/concepts#pending-feedback` }),
            row(B, { name: 'Harbour Studio', status: 'ON_HOLD', overviewStatus: 'ON_HOLD', stuck: true, stuckReason: 'Order status is PENDING.', chips: [{ kind: 'stuck', reason: 'Order status is PENDING.' }] }),
        ],
        'in-progress': [row(C, { name: 'Fernhill Bakery', hasNewConcepts: true, chips: [{ kind: 'concepts' }] })],
        delivered: [row(D, { name: 'Old Mill', status: 'CANCELLED', overviewStatus: 'CANCELLED' })],
    },
    counts: { 'needs-action': 2, 'in-progress': 1, delivered: 1 },
    unreadMessages: 1,
};
const EMPTY = { sections: { 'needs-action': [], 'in-progress': [], delivered: [] }, counts: { 'needs-action': 0, 'in-progress': 0, delivered: 0 }, unreadMessages: 0 };

async function stub(page: Page, body: unknown, status = 200) {
    await page.route('**/api/admin/projects?view=queue', (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }));
}

test('@ui admin queue: sections, reason chips, unread and one link per row', async ({ page }) => {
    await stub(page, QUEUE);
    await page.goto('/dev/admin');
    await expect(page.getByRole('heading', { level: 1, name: 'Queue' })).toBeVisible({ timeout: 15_000 });
    const needs = page.getByRole('region', { name: /^Needs action/ });
    await expect(needs.getByRole('link')).toHaveCount(2);
    await expect(needs.getByRole('link', { name: /^Northvale Coffee · #/ })).toHaveAttribute('href', `/admin/projects/${A}/concepts#pending-feedback`);
    await expect(needs.getByText('2 pending feedback')).toBeVisible();
    await expect(needs.getByText('New message')).toBeVisible();
    await expect(needs.getByText('Stuck order')).toBeVisible();
    await expect(needs.getByText('Order status is PENDING.')).toBeVisible();
    await expect(page.getByRole('region', { name: /^In progress/ }).getByText('New concepts')).toBeVisible();
    await expect(page.getByRole('region', { name: /^Done/ }).getByRole('link', { name: 'Old Mill' })).toBeVisible();
    await expect(page.locator('[data-unread]')).toHaveText('1 unread message');
});

test('@ui admin queue: Open the top item goes to the first row needing action', async ({ page }) => {
    await stub(page, QUEUE);
    const requested: string[] = [];
    await page.route(`**/admin/projects/${A}/concepts`, (route) => {
        requested.push(new URL(route.request().url()).pathname);
        return route.fulfill({ status: 302, headers: { location: '/dev/admin' } });
    });
    await page.goto('/dev/admin');
    await page.getByRole('link', { name: 'Open the top item' }).click();
    await expect.poll(() => requested).toEqual([`/admin/projects/${A}/concepts`]);
});

test('@ui admin queue: search and status filter narrow the rows', async ({ page }) => {
    await stub(page, QUEUE);
    await page.goto('/dev/admin');
    await expect(page.getByRole('link', { name: 'Northvale Coffee' })).toBeVisible({ timeout: 15_000 });
    await page.getByLabel('Search projects').fill('fern');
    await expect(page.getByRole('link', { name: 'Fernhill Bakery' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Northvale Coffee' })).toHaveCount(0);
    await expect(page.locator('[data-empty="needs-action"]')).toHaveText('No projects match.');
    await expect(page.locator('[data-results]')).toHaveText('1 of 4 projects match');
    await page.getByLabel('Search projects').fill('');
    await page.getByRole('combobox', { name: 'Status' }).click();
    await page.getByRole('option', { name: 'On hold' }).click();
    await expect(page.getByRole('link', { name: 'Harbour Studio' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Fernhill Bakery' })).toHaveCount(0);
});

test('@ui admin queue: empty queue', async ({ page }) => {
    await stub(page, EMPTY);
    await page.goto('/dev/admin');
    await expect(page.getByRole('heading', { level: 2, name: 'The queue is empty' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('link', { name: 'Open the top item' })).toHaveCount(0);
});

test('@ui admin queue: a failed load says so and Try again recovers', async ({ page }) => {
    let calls = 0;
    await page.route('**/api/admin/projects?view=queue', (route) => {
        calls += 1;
        return calls === 1
            ? route.fulfill({ status: 500, contentType: 'application/json', body: '{}' })
            : route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(QUEUE) });
    });
    await page.goto('/dev/admin');
    await expect(page.getByText("The queue didn't load")).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('link', { name: 'Northvale Coffee' })).toBeVisible();
    await expect(page.getByText("The queue didn't load")).toHaveCount(0);
});

test('@ui admin queue: loading shows a skeleton first', async ({ page }) => {
    await page.route('**/api/admin/projects?view=queue', async (route) => {
        await new Promise((r) => setTimeout(r, 1500));
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(QUEUE) });
    });
    await page.goto('/dev/admin');
    await expect(page.getByText('Loading the queue…')).toBeAttached({ timeout: 15_000 });
    await expect(page.getByRole('link', { name: 'Northvale Coffee' })).toBeVisible({ timeout: 15_000 });
});

test('@ui admin queue: no axe violations', async ({ page }) => {
    await stub(page, QUEUE);
    await page.goto('/dev/admin');
    await expect(page.getByRole('link', { name: 'Northvale Coffee' })).toBeVisible({ timeout: 15_000 });
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations).toEqual([]);
});
