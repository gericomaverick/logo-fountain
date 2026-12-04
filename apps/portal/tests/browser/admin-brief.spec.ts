// Story 7.4 (D-04, FR38): the admin brief view. Gate: @ui. Drives /dev/admin-brief (the real guard is tests/Feature/AdminProjectBriefPageTest.php).
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('@ui admin brief: sections, fields, version and date', async ({ page }) => {
    await page.goto('/dev/admin-brief');
    await expect(page.getByRole('heading', { level: 1, name: 'Brief' })).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('[data-brief-meta]')).toContainText('Version 2');
    await expect(page.locator('[data-brief-meta]')).toContainText('Submitted');
    await expect(page.getByText('Northvale Coffee', { exact: true })).toBeVisible();
    await expect(page.getByText('Coffee roastery')).toBeVisible();
    await expect(page.getByText('Small-batch beans.')).toBeVisible();
    // All 16 brief keys render, by section (the fixture sends every key, some empty).
    await expect(page.locator('dt')).toHaveCount(16);
    for (const name of ['Brand foundations', 'Audience & objectives', 'Creative direction', 'Practical context']) {
        await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    }
    await expect(page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: 'Brief' })).toHaveAttribute('aria-current', 'page');
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations).toEqual([]);
});

test('@ui admin brief: empty state before submission', async ({ page }) => {
    await page.goto('/dev/admin-brief?brief=0');
    await expect(page.getByRole('heading', { name: 'No brief yet' })).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('[data-brief-meta]')).toHaveCount(0);
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations).toEqual([]);
});
