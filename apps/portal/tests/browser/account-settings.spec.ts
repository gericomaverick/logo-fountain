// Story 6.12 UI half (C-17, C-18, C-19; UX §14). Gate: @settings&@ui, @invoices&@ui. Drives /dev/account and /dev/invoices (fixture props, no database)
// and stubs /api/profile, /api/invoices and /api/auth/password with page.route. Function and content only (no screenshots).
import { expect, test, type Page } from '@playwright/test';

const PROFILE = { id: 'u1', email: 'sam@example.com', firstName: 'Sam', lastName: 'Rivera', fullName: 'Sam Rivera' };

async function stubProfile(page: Page, put: { status: number; body: unknown } = { status: 200, body: { profile: PROFILE } }) {
    const st = { puts: [] as unknown[] };
    await page.route('**/api/profile', (r) => {
        if (r.request().method() === 'PUT') {
            st.puts.push(r.request().postDataJSON());
            return r.fulfill({ status: put.status, json: put.body });
        }
        return r.fulfill({ json: { profile: PROFILE } });
    });
    return st;
}

test('@settings @ui shows the saved name, saves trimmed values the server returns', async ({ page }) => {
    const st = await stubProfile(page, { status: 200, body: { profile: { ...PROFILE, firstName: 'Alex', lastName: 'Kim' } } });
    await page.goto('/dev/account');
    await expect(page.getByRole('heading', { name: 'Account', level: 1 })).toBeVisible();
    await expect(page.getByLabel('First name')).toHaveValue('Sam');
    await expect(page.getByLabel('Email')).toHaveValue('sam@example.com');
    await page.getByLabel('First name').fill('  Alex ');
    await page.getByLabel('Last name').fill('Kim');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Saved', { exact: true })).toBeVisible();
    expect(st.puts).toEqual([{ firstName: '  Alex ', lastName: 'Kim' }]);
    await expect(page.getByLabel('First name')).toHaveValue('Alex');
});

test('@settings @ui a failed save keeps what was typed and ignores a double press', async ({ page }) => {
    let puts = 0;
    await page.route('**/api/profile', async (r) => {
        if (r.request().method() !== 'PUT') return r.fulfill({ json: { profile: PROFILE } });
        puts++;
        await new Promise((res) => setTimeout(res, 300));
        return r.fulfill({ status: 400, json: { error: { message: 'Invalid firstName', code: 'INVALID_FIRST_NAME' } } });
    });
    await page.goto('/dev/account');
    await page.getByLabel('First name').fill('Typed');
    const save = page.getByRole('button', { name: 'Save changes' });
    await save.dblclick();
    await expect(page.getByText('Enter your first name as text.').first()).toBeVisible();
    expect(puts).toBe(1);
    await expect(page.getByLabel('First name')).toHaveValue('Typed');
});

test('@settings @ui profile load error offers a retry', async ({ page }) => {
    await page.route('**/api/profile', (r) => r.fulfill({ status: 500, json: { error: { message: 'x', code: 'INTERNAL' } } }));
    await page.goto('/dev/account');
    await expect(page.getByText('We couldn’t load your details.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});

test('@settings @ui theme choice is kept in this browser', async ({ page }) => {
    await stubProfile(page);
    await page.goto('/dev/account');
    await page.getByRole('radio', { name: 'Dark' }).check();
    expect(await page.evaluate(() => localStorage.getItem('lf-theme'))).toBe('dark');
    await page.reload();
    await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
});

test('@settings @ui the Invoices link is hidden for an admin', async ({ page }) => {
    await stubProfile(page);
    await page.goto('/dev/account?admin=1');
    await expect(page.getByLabel('First name')).toBeVisible();
    await expect(page.getByText('Need a copy of a paid invoice?')).toHaveCount(0);
});

test('@settings @ui password: client checks, then a wrong current password names the field and keeps values', async ({ page }) => {
    await stubProfile(page);
    let posts = 0;
    await page.route('**/api/auth/password', (r) => {
        posts++;
        return r.fulfill({ status: 400, json: { error: { code: 'CURRENT_PASSWORD_INVALID' } } });
    });
    await page.goto('/dev/account');
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page.getByText('Enter your current password.')).toBeVisible();
    expect(posts).toBe(0);
    await page.getByLabel('Current password').fill('wrong-old-pw');
    await page.getByLabel('New password', { exact: true }).fill('brand-new-pw-1');
    await page.getByLabel('Confirm new password').fill('brand-new-pw-2');
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page.getByText('Passwords do not match.')).toBeVisible();
    await page.getByLabel('Confirm new password').fill('brand-new-pw-1');
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page.getByText('Current password is incorrect.').first()).toBeVisible();
    expect(posts).toBe(1);
    await expect(page.getByLabel('New password', { exact: true })).toHaveValue('brand-new-pw-1');
});

test('@settings @ui a changed password sends the right body and leaves for sign-in', async ({ page }) => {
    await stubProfile(page);
    let body: unknown = null;
    await page.route('**/api/auth/password', (r) => {
        body = r.request().postDataJSON();
        return r.fulfill({ json: { ok: true, signedOut: true } });
    });
    await page.route('**/login?password=updated', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<h1>login</h1>' }));
    await page.goto('/dev/account');
    await page.getByLabel('Current password').fill('old-password-1');
    await page.getByLabel('New password', { exact: true }).fill('brand-new-pw-1');
    await page.getByLabel('Confirm new password').fill('brand-new-pw-1');
    await page.getByRole('button', { name: 'Update password' }).click();
    await page.waitForURL('**/login?password=updated');
    expect(body).toEqual({ currentPassword: 'old-password-1', newPassword: 'brand-new-pw-1' });
});

const INV = (o: object) => ({ id: 'o1', projectName: 'Northvale Coffee', amountCents: 4900, currency: 'gbp', date: '2026-11-01T10:00:00.000Z', status: 'Paid', invoicePdfUrl: null, hostedInvoiceUrl: null, receiptUrl: null, downloadUrl: null, documentType: 'none', ...o });

test('@invoices @ui lists every invoice with the right document link', async ({ page }) => {
    await page.route('**/api/invoices', (r) =>
        r.fulfill({
            json: {
                invoices: [
                    INV({ id: 'a', invoicePdfUrl: 'https://stripe.example.test/a.pdf', documentType: 'invoice' }),
                    INV({ id: 'b', projectName: 'Fernhill Bakery', hostedInvoiceUrl: 'https://stripe.example.test/h/b', documentType: 'invoice' }),
                    INV({ id: 'c', receiptUrl: 'https://stripe.example.test/r/c', documentType: 'receipt' }),
                    INV({ id: 'd', status: 'PENDING' }),
                ],
            },
        }),
    );
    await page.goto('/dev/invoices');
    await expect(page.getByRole('heading', { name: 'Invoices', level: 1 })).toBeVisible();
    const rows = page.getByRole('table').locator('tbody').getByRole('row');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0)).toContainText('£49.00');
    await expect(rows.nth(0)).toContainText('1 Nov 2026');
    await expect(rows.nth(0).getByRole('link', { name: 'Download PDF' })).toHaveAttribute('href', 'https://stripe.example.test/a.pdf');
    await expect(rows.nth(1).getByRole('link', { name: 'View invoice' })).toBeVisible();
    await expect(rows.nth(2).getByRole('link', { name: 'View receipt' })).toBeVisible();
    await expect(rows.nth(3)).toContainText('Unavailable');
});

test('@invoices @ui empty list and load error', async ({ page }) => {
    await page.route('**/api/invoices', (r) => r.fulfill({ json: { invoices: [] } }));
    await page.goto('/dev/invoices');
    await expect(page.getByText('No invoices yet.')).toBeVisible();
    await page.unroute('**/api/invoices');
    await page.route('**/api/invoices', (r) => r.fulfill({ status: 500, json: { error: { message: 'Boom', code: 'INTERNAL' } } }));
    await page.reload();
    await expect(page.getByText('Boom')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});
