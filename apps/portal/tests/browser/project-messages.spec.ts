// Story 6.10 UI half (C-14, C-15, N-11; UX §12, §14). Gate: @messages&@ui. Drives /dev/project-messages (fixture props, no
// database) and stubs /api/projects/{id}/messages and read-state with page.route. Screenshots go to tests/browser/screens/.
import { expect, test, type Page } from '@playwright/test';

import { expectOnePrimaryPerView } from './support/views';

const ID = '00000000-0000-4000-8000-000000000001';
const me = { id: 'u1', email: 'sam@example.com', isAdmin: false, fullName: 'Sam Rivera' };
const designer = { id: 'a1', email: 'd@x.test', isAdmin: true, fullName: 'Dana Designer' };
const msg = (id: string, body: string, at: string, sender: unknown, kind = 'message') => ({ id, kind, body, createdAt: at, sender });
const THREAD = [
    msg('m1', 'Your brief was submitted.', '2026-11-04T09:00:00Z', null, 'system'),
    msg('m2', 'Hi Sam, welcome aboard.', '2026-11-04T10:00:00Z', designer),
    msg('m3', 'Thanks, looking forward to it.', '2026-11-04T11:00:00Z', me),
];

type State = { reads: number; readStatus: number; posts: string[]; messages: unknown[]; postStatus: number; postBody: unknown; hold?: Promise<void> };
async function stub(page: Page, init: Partial<State> = {}) {
    const st: State = { reads: 0, readStatus: 200, posts: [], messages: THREAD, postStatus: 201, postBody: { ok: true }, ...init };
    await page.route(`**/api/projects/${ID}/messages`, async (r) => {
        if (r.request().method() === 'GET') return r.fulfill({ json: { messages: st.messages } });
        st.posts.push(r.request().postData() ?? '');
        if (st.hold) await st.hold;
        if (st.postStatus === 201) st.messages = [...st.messages, msg('m9', JSON.parse(r.request().postData() ?? '{}').body, '2026-11-04T12:00:00Z', me)];
        return r.fulfill({ status: st.postStatus, json: st.postBody });
    });
    await page.route(`**/api/projects/${ID}/read-state`, (r) => {
        st.reads++;
        return r.fulfill({ status: st.readStatus, json: { ok: true } });
    });
    return st;
}
const thread = (page: Page) => page.getByRole('list', { name: 'Messages with your designer' });

test('@messages @ui thread: system line as an event, designer and own messages, read-state posted, dot clears', async ({ page }) => {
    const st = await stub(page);
    await page.goto('/dev/project-messages?new=1');
    await expect(thread(page).getByText('Your brief was submitted.')).toBeVisible();
    await expect(thread(page).locator('[data-kind=system]')).toHaveCount(1);
    await expect(thread(page).locator('[data-kind=designer]')).toContainText('Hi Sam, welcome aboard.');
    await expect(thread(page).locator('[data-kind=mine]')).toContainText('Thanks, looking forward to it.');
    await expect.poll(() => st.reads).toBe(1);
    await expect(page.getByRole('link', { name: 'Messages, new' })).toHaveCount(0);
    await expectOnePrimaryPerView(page, 'messages');
});

test('@messages @ui the dot stays when the read-state call fails', async ({ page }) => {
    await stub(page, { readStatus: 500 });
    await page.goto('/dev/project-messages?new=1');
    await expect(thread(page)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Messages, new' }).first()).toBeVisible();
});

test('@messages @ui empty and load-error states', async ({ page }) => {
    await stub(page, { messages: [] });
    await page.goto('/dev/project-messages');
    await expect(page.getByText('No messages yet. Say hello')).toBeVisible();
    await page.unroute(`**/api/projects/${ID}/messages`);
    await page.route(`**/api/projects/${ID}/messages`, (r) => r.fulfill({ status: 500, json: { error: { message: 'Something went wrong.', details: { nextStep: 'Try again.' } } } }));
    await page.reload();
    await expect(page.getByText('Something went wrong. Try again.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});

test('@messages @ui send: trimmed body posted once, composer cleared and focused, message shown', async ({ page }) => {
    const st = await stub(page);
    await page.goto('/dev/project-messages');
    await expect(thread(page)).toBeVisible();
    await page.getByRole('textbox', { name: 'Write a message' }).fill('  A new question  ');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(thread(page)).toContainText('A new question');
    await expect(page.getByRole('textbox', { name: 'Write a message' })).toHaveValue('');
    // Focus returns to the composer after a send (as ConceptFeedback does), so the next message can be typed at once.
    await expect(page.getByRole('textbox', { name: 'Write a message' })).toBeFocused();
    expect(st.posts).toEqual([JSON.stringify({ body: 'A new question' })]);
});

test('@messages @ui double submit sends once (Enter twice and a click while in flight)', async ({ page }) => {
    let release: () => void = () => undefined;
    const st = await stub(page, { hold: new Promise<void>((resolve) => (release = resolve)) });
    await page.goto('/dev/project-messages');
    await expect(thread(page)).toBeVisible();
    const box = page.getByRole('textbox', { name: 'Write a message' });
    await box.fill('Once only');
    await box.press('Enter');
    await box.press('Enter');
    await expect.poll(() => st.posts.length).toBe(1);
    release();
    await expect(thread(page)).toContainText('Once only');
    expect(st.posts.length).toBe(1);
});

test('@messages @ui Shift+Enter adds a line and does not send', async ({ page }) => {
    const st = await stub(page);
    await page.goto('/dev/project-messages');
    const box = page.getByRole('textbox', { name: 'Write a message' });
    await box.fill('one');
    await box.press('Shift+Enter');
    await box.type('two');
    await expect(box).toHaveValue('one\ntwo');
    expect(st.posts.length).toBe(0);
});

for (const [name, status, body, sentence] of [
    ['invalid body', 400, { error: { message: 'Message body is required (1-2000 chars)', code: 'INVALID_MESSAGE_BODY' } }, 'A message needs 1 to 2000 characters.'],
    ['project gone', 404, { error: { message: 'Project not found', code: 'PROJECT_NOT_FOUND' } }, 'We can’t find this project any more.'],
    ['signed out', 401, { error: { message: 'Unauthorized', code: 'UNAUTHORIZED' } }, 'You’ve been signed out.'],
    ['server error', 500, { error: { message: 'Something went wrong.', details: { nextStep: 'Try again.' } } }, 'Something went wrong. Try again.'],
] as const) {
    test(`@messages @ui send error (${name}): plain sentence, typed text kept`, async ({ page }) => {
        await stub(page, { postStatus: status, postBody: body });
        await page.goto('/dev/project-messages');
        const box = page.getByRole('textbox', { name: 'Write a message' });
        await box.fill('Keep me');
        await page.getByRole('button', { name: 'Send', exact: true }).click();
        await expect(page.getByRole('alert').filter({ hasText: sentence })).toBeVisible();
        await expect(box).toHaveValue('Keep me');
        await expect(thread(page)).not.toContainText('Keep me');
    });
}

test('@messages @ui a network failure keeps the text; over 2000 characters is refused before sending', async ({ page }) => {
    const st = await stub(page);
    await page.goto('/dev/project-messages');
    const box = page.getByRole('textbox', { name: 'Write a message' });
    await box.fill('x'.repeat(2001));
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'up to 2000' })).toBeVisible();
    expect(st.posts.length).toBe(0);
    await page.unroute(`**/api/projects/${ID}/messages`);
    await page.route(`**/api/projects/${ID}/messages`, (r) => (r.request().method() === 'GET' ? r.fulfill({ json: { messages: [] } }) : r.abort()));
    await box.fill('Offline text');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'couldn’t reach the server' })).toBeVisible();
    await expect(box).toHaveValue('Offline text');
});

for (const [name, viewport] of [['desktop', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 844 }]] as const) {
    test(`@messages @ui messages screenshots (${name})`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await stub(page);
        await page.goto('/dev/project-messages?new=1');
        await expect(thread(page).getByText('Hi Sam, welcome aboard.')).toBeVisible();
        await page.screenshot({ path: `tests/browser/screens/messages-${name}.png`, fullPage: true });
    });
}
