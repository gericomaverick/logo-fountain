// Story 6.12 UI half, real-stack check: no page.route stubs. Saves a name through the real PUT /api/profile, reloads, opens the invoices
// page against the real GET /api/invoices (a user with no orders: the empty line), and changes the password through the real route
// (which ends the session, so it comes last). Skipped unless REAL_STACK_ACCOUNT is set (hand-seeded: user real@example.test, no orders). Desktop only.
import { expect, test } from '@playwright/test';

test.skip(!process.env.REAL_STACK_ACCOUNT, 'needs a seeded stack (REAL_STACK_ACCOUNT)');

test('@real name saves, invoices load, the password changes and ends the session', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('real@example.test');
    await page.getByLabel('Password').fill('Real-Pass-2026!');
    await page.getByRole('button', { name: /sign in|log in/i }).click();
    await page.waitForURL((u) => u.pathname !== '/login');

    await page.goto('/account');
    await expect(page.getByLabel('Email')).toHaveValue('real@example.test');
    await page.getByLabel('First name').fill('  Real ');
    await page.getByLabel('Last name').fill('Person');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Saved', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('First name')).toHaveValue('Real');
    await expect(page.getByLabel('Last name')).toHaveValue('Person');

    await page.goto('/invoices');
    await expect(page.getByText('No invoices yet.')).toBeVisible();

    await page.goto('/account');
    await page.getByLabel('Current password').fill('wrong-password-1');
    await page.getByLabel('New password', { exact: true }).fill('Real-Pass-2027!');
    await page.getByLabel('Confirm new password').fill('Real-Pass-2027!');
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page.getByText('Current password is incorrect.').first()).toBeVisible();
    await page.getByLabel('Current password').fill('Real-Pass-2026!');
    await page.getByRole('button', { name: 'Update password' }).click();
    await page.waitForURL('**/login?password=updated');
    await page.goto('/account');
    await expect(page).toHaveURL(/\/login/);
});
