// Story 7.3 (D-03, FR37, X-07): hold, cancel and resume in the admin workspace's Actions panel. Gate: @ui. Drives
// /dev/admin-project with the poll and POST …/status stubbed (the real endpoint: tests/Feature/AdminProjectStatusApiTest.php).
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const ID = '00000000-0000-4000-8000-0000000000a1';

/** The poll re-serves the first render's snapshot with the current `status`. */
async function stubPoll(page: Page, state: { status: string | null }) {
    await page.route(`**/api/admin/projects/${ID}`, async (r) => {
        const base = await page.evaluate(() => {
            const el = document.querySelector('script[data-page]') ?? document.getElementById('app');
            const raw = el?.tagName === 'SCRIPT' ? el.textContent : (el as HTMLElement | null)?.dataset.page;
            return JSON.parse(raw ?? '{}').props.snapshot as Record<string, unknown>;
        });
        return r.fulfill({ json: { snapshot: state.status ? { ...base, status: state.status, overviewStatus: state.status } : base } });
    });
}

const actions = (page: Page) => page.locator('#status-actions');

test('@ui admin status: hold needs a reason, posts it trimmed, and the panel then offers resume and cancel', async ({ page }) => {
    const state = { status: null as string | null };
    await stubPoll(page, state);
    const posted: unknown[] = [];
    await page.route(`**/api/admin/projects/${ID}/status`, (r) => {
        posted.push(r.request().postDataJSON());
        state.status = 'ON_HOLD';
        return r.fulfill({ json: { ok: true, project: { id: ID, status: 'ON_HOLD' } } });
    });
    await page.goto('/dev/admin-project');
    await expect(actions(page).getByRole('button')).toHaveText(['Put on hold', 'Cancel project'], { timeout: 15_000 });
    await actions(page).getByRole('button', { name: 'Put on hold' }).click();
    const dialog = page.getByRole('dialog', { name: 'Put this project on hold?' });
    await dialog.getByRole('button', { name: 'Hold project' }).click();
    await expect(dialog.getByText('Enter a reason.')).toBeVisible();
    expect(posted).toEqual([]);
    await dialog.getByRole('textbox', { name: /^Reason/ }).fill('  Client asked to pause  ');
    await dialog.getByRole('button', { name: 'Hold project' }).click();
    await expect(dialog).toBeHidden();
    expect(posted).toEqual([{ status: 'ON_HOLD', reason: 'Client asked to pause' }]);
    await expect(page.locator('[data-overview-status]')).toHaveAttribute('data-status', 'ON_HOLD');
    await expect(page.getByText('This project is on hold.')).toBeVisible();
    await expect(actions(page).getByRole('button')).toHaveText(['Resume recorded phase', 'Cancel project']);
    await expect(actions(page).getByRole('status')).toContainText('Project put on hold.');
    await expect(actions(page).locator('[data-status-done]')).toBeFocused();
});

test('@ui admin status: cancelling keeps the panel, its success message and focus', async ({ page }) => {
    const state = { status: null as string | null };
    await stubPoll(page, state);
    await page.route(`**/api/admin/projects/${ID}/status`, (r) => {
        state.status = 'CANCELLED';
        return r.fulfill({ json: { ok: true, project: { id: ID, status: 'CANCELLED' } } });
    });
    await page.goto('/dev/admin-project');
    await actions(page).getByRole('button', { name: 'Cancel project' }).click({ timeout: 15_000 });
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: /^Reason/ }).fill('Refund agreed');
    await dialog.getByRole('button', { name: 'Cancel this project' }).click();
    await expect(page.locator('[data-overview-status]')).toHaveAttribute('data-status', 'CANCELLED');
    await expect(actions(page).getByRole('status')).toBeVisible();
    await expect(actions(page).getByRole('status')).toContainText('Project cancelled.');
    await expect(actions(page).getByText('No actions available.')).toBeVisible();
    await expect(actions(page).locator('[data-status-done]')).toBeFocused();
});

test('@ui admin status: a refused resume shows the API error in the dialog and keeps the reason', async ({ page }) => {
    await stubPoll(page, { status: 'ON_HOLD' });
    await page.route(`**/api/admin/projects/${ID}/status`, (r) =>
        r.fulfill({
            status: 409,
            json: { error: { message: 'Recorded phase cannot safely be restored; refresh and review domain evidence', code: 'INVALID_HOLD_RESUME' } },
        }),
    );
    await page.goto('/dev/admin-project');
    await actions(page).getByRole('button', { name: 'Resume recorded phase' }).click({ timeout: 15_000 });
    const dialog = page.getByRole('dialog', { name: 'Resume the recorded phase?' });
    await dialog.getByRole('textbox', { name: /^Reason/ }).fill('Back to work');
    await dialog.getByRole('button', { name: 'Resume project' }).click();
    await expect(dialog.getByText('Recorded phase cannot safely be restored; refresh and review domain evidence')).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: /^Reason/ })).toHaveValue('Back to work');
});

test('@ui admin status: a cancelled project offers no actions', async ({ page }) => {
    await stubPoll(page, { status: 'CANCELLED' });
    await page.goto('/dev/admin-project');
    await expect(page.locator('[data-overview-status]')).toHaveAttribute('data-status', 'CANCELLED', { timeout: 15_000 });
    await expect(actions(page).getByRole('button')).toHaveCount(0);
    await expect(actions(page).getByText('No actions available.')).toBeVisible();
});

test('@ui admin status: the open dialog has no axe violations', async ({ page }) => {
    await stubPoll(page, { status: null });
    await page.goto('/dev/admin-project');
    await actions(page).getByRole('button', { name: 'Cancel project' }).click({ timeout: 15_000 });
    await expect(page.getByRole('dialog', { name: 'Cancel this project?' })).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations).toEqual([]);
});
