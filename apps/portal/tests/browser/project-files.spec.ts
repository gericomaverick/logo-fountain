// Story 6.11 UI half (C-13, K-11; UX §14). Gate: @finals&@ui. Drives /dev/project-files (fixture props, no database) and stubs
// /api/projects/{id}/finals and /invoices with page.route. Function and content only (no screenshots).
import { expect, test, type Page } from '@playwright/test';

const ID = '00000000-0000-4000-8000-000000000001';
const SIGNED = 'https://files.example.test/final.zip?sig=abc';
const INVOICE = { id: 'o1', amountCents: 4900, currency: 'gbp', date: '2026-11-01T10:00:00.000Z', status: 'Paid', documentLabel: 'Payment receipt (paid-safe)', downloadUrl: 'https://stripe.example.test/r/1' };

async function stub(page: Page, opts: { finals?: { status: number; body: unknown }; invoices?: { status: number; body: unknown } } = {}) {
    const st = { posts: 0, signed: 0 };
    await page.route(`**/api/projects/${ID}/finals`, (r) => {
        st.posts++;
        const f = opts.finals ?? { status: 200, body: { url: SIGNED } };
        return r.fulfill({ status: f.status, json: f.body });
    });
    await page.route(`**/api/projects/${ID}/invoices`, (r) => {
        const i = opts.invoices ?? { status: 200, body: { invoices: [INVOICE] } };
        return r.fulfill({ status: i.status, json: i.body });
    });
    await page.route('https://files.example.test/**', (r) => {
        st.signed++;
        return r.fulfill({ status: 200, headers: { 'content-disposition': 'attachment; filename="x.zip"' }, body: 'zip' });
    });
    return st;
}

test('@finals @ui lists the final ZIP with its date and downloads once via the API', async ({ page }) => {
    const st = await stub(page);
    await page.goto('/dev/project-files');
    await expect(page.getByRole('heading', { name: 'Files', level: 1 })).toBeVisible();
    await expect(page.getByText('Final logo files (ZIP)')).toBeVisible();
    await expect(page.getByText('20 Nov 2026')).toBeVisible();
    await expect(page.getByText('Payment receipt (paid-safe)')).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download' }).click();
    await download;
    expect(st.posts).toBe(1);
    expect(st.signed).toBe(1);
});

test('@finals @ui empty state when there are no final files, and no invoices', async ({ page }) => {
    await stub(page, { invoices: { status: 200, body: { invoices: [] } } });
    await page.goto('/dev/project-files?final=0');
    await expect(page.getByText('No final files yet')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Download' })).toHaveCount(0);
    await expect(page.getByText('No invoices or receipts for this project yet.')).toBeVisible();
});

for (const [code, status, sentence] of [
    ['FINAL_ZIP_NOT_AVAILABLE', 404, 'aren’t available to download yet'],
    ['FINAL_DOWNLOAD_CONFLICT', 409, 'changed while we prepared the download'],
    ['UNAUTHORIZED', 401, 'signed out'],
] as const) {
    test(`@finals @ui ${code} shows a plain sentence and no download starts`, async ({ page }) => {
        const st = await stub(page, { finals: { status, body: { error: { message: 'x', code } } } });
        await page.goto('/dev/project-files');
        await page.getByRole('button', { name: 'Download' }).click();
        await expect(page.getByRole('region', { name: 'Final files' }).getByRole('alert')).toContainText(sentence);
        expect(st.signed).toBe(0);
    });
}

test('@finals @ui invoice load error offers a retry', async ({ page }) => {
    await stub(page, { invoices: { status: 500, body: { error: { message: 'Boom', code: 'INTERNAL' } } } });
    await page.goto('/dev/project-files');
    await expect(page.getByText('We couldn’t load your invoices')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});
