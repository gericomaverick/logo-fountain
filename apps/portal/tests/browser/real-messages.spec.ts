// Story 6.10 UI half, real-stack check: no page.route stubs. Sends a message through the real API and checks the thread
// after a reload, and that opening the page clears the Messages tab dot. Skipped unless REAL_STACK_PROJECT is set (hand-seeded:
// a project with one admin message newer than the client's seen time; user real@example.test). Desktop only: it changes state.
import { expect, test } from '@playwright/test';

const project = process.env.REAL_STACK_PROJECT;
test.skip(!project, 'needs a seeded stack (REAL_STACK_PROJECT)');

test('@real a message posts through the real API; the thread follows and the dot clears', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('real@example.test');
    await page.getByLabel('Password').fill('Real-Pass-2026!');
    await page.getByRole('button', { name: /sign in|log in/i }).click();
    await page.waitForURL((u) => u.pathname !== '/login');

    await page.goto(`/project/${project}`);
    await expect(page.getByRole('link', { name: 'Messages, new' }).first()).toBeVisible();
    await page.goto(`/project/${project}/messages`);
    const thread = page.getByRole('list', { name: 'Messages with your designer' });
    await expect(thread).toBeVisible();
    await expect(page.getByRole('link', { name: 'Messages, new' })).toHaveCount(0);

    await page.getByRole('textbox', { name: 'Write a message' }).fill('Real stack message');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(thread.locator('[data-kind=mine]')).toContainText('Real stack message');

    await page.reload();
    await expect(thread.locator('[data-kind=mine]')).toContainText('Real stack message');
    await page.goto(`/project/${project}`);
    await expect(page.getByRole('link', { name: 'Messages, new' })).toHaveCount(0);
});
