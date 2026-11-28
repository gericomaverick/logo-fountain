// Laravel project messages (story 6.10 UI half): Pages/Project/Messages.tsx, a Thread (Components/ui/Thread.tsx) labelled
// "Messages with your designer" and a ThreadComposer ("Write a message"). A system line is <li data-kind="system">; a person's
// message is <li data-kind="mine|designer|other"> with a sender line (<p>) then the body <div>.
import type { Page } from "@playwright/test";
import type { MessageEntry, MessagesPages } from "../messages";

const PROJECT_PATH = /^\/project\/([0-9a-f-]{36})(\/|$)/i;

export function messages(page: Page): MessagesPages {
  const thread = () => page.getByRole("list", { name: "Messages with your designer" });
  const empty = () => page.getByText("No messages yet.");
  const settle = async () => {
    await thread().or(empty()).first().waitFor(); // the thread loads after the page (Messages.tsx load())
  };
  return {
    async open() {
      const m = new URL(page.url()).pathname.match(PROJECT_PATH);
      if (!m) throw new Error(`no project is open (at ${page.url()})`);
      await page.goto(`/project/${m[1]}/messages`);
      await settle();
    },
    async send(text) {
      await page.getByRole("textbox", { name: "Write a message" }).fill(text);
      const posted = page.waitForResponse((r) => r.request().method() === "POST" && /\/api\/projects\/[^/]+\/messages$/.test(new URL(r.url()).pathname));
      await page.getByRole("button", { name: "Send", exact: true }).click();
      const res = await posted;
      if (res.status() !== 201) throw new Error(`send failed: ${res.status()} ${await res.text()}`);
      await thread().locator('[data-kind="mine"]').filter({ hasText: text }).last().waitFor();
    },
    async thread() {
      await page.reload();
      await settle();
      if ((await thread().count()) === 0) return [];
      return thread().locator(":scope > li > ol > li").evaluateAll((items) =>
        items.map((li): MessageEntry => {
          if (li.getAttribute("data-kind") === "system") {
            return { kind: "system", text: (li.querySelector(":scope > span")?.textContent ?? "").trim() };
          }
          return { kind: "message", text: (li.querySelector(":scope > div")?.textContent ?? "").trim(), mine: li.getAttribute("data-kind") === "mine" };
        }),
      );
    },
  };
}
