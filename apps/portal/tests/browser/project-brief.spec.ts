// Story 6.6 UI half (C-07; UX §14). Gate: @brief&@ui. Drives /dev/project-brief (fixture props, no database). Function and content only (no screenshots).
import { expect, test } from '@playwright/test';

test('@brief @ui shows every section, labels, answers and the version and date', async ({ page }) => {
    await page.goto('/dev/project-brief');
    await expect(page.getByRole('heading', { name: 'Brief', level: 1 })).toBeVisible();
    for (const h of ['Brand foundations', 'Audience & objectives', 'Creative direction', 'Practical context']) await expect(page.getByRole('heading', { name: h })).toBeVisible();
    await expect(page.getByText('Brand name', { exact: true })).toBeVisible();
    await expect(page.locator('dd', { hasText: 'Northvale Coffee' })).toBeVisible();
    await expect(page.getByText('Version 1 · Submitted 2 Nov 2026')).toBeVisible();
    await expect(page.getByText('Small-batch beans.')).toBeVisible();
    await expect(page.getByRole('button', { name: /send|submit/i })).toHaveCount(0);
    await expect(page.locator('input, textarea')).toHaveCount(0);
});

test('@brief @ui before submission the page is the brief wizard, not the read-only brief', async ({ page }) => {
    await page.route('**/api/projects/*/brief/draft', (route) => route.fulfill({ json: { draft: null } }));
    await page.goto('/dev/project-brief?brief=0');
    await expect(page.getByRole('heading', { name: 'Brand foundations', level: 2 })).toBeVisible();
    await expect(page.getByLabel('Brand name')).toBeEditable();
    await expect(page.getByText(/^Version \d/)).toHaveCount(0);
});
