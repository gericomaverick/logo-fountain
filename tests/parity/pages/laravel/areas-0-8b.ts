// Laravel page objects for the brief, concepts and upsell areas (story 0.8b): typed stubs until the screens exist.
// Each throws naming the story that builds the screen. Accessible locators first; data-testid is allowed here.
import type { Dialog, Page } from "@playwright/test";
import type { BriefAnswers, BriefFieldKey, BriefPages, ProjectThreadPages } from "../brief";
import type { ConceptPages } from "../concepts";
import type { UpsellPages } from "../upsell";
import { conceptFeedback } from "./concepts";
import { messages } from "./messages";

const todo = (what: string, story: string) => (): never => {
  throw new Error(`Laravel page object ${what}: not implemented (story ${story})`);
};

export function areas08b(page: Page): { brief: BriefPages; thread: ProjectThreadPages; concepts: ConceptPages; upsell: UpsellPages } {
  let openNumber = 0;
  return {
    brief: laravelBrief(page),
    thread: {
      // Same reading as Next (pages/next/brief.ts thread): the messages screen's system lines, oldest first.
      async systemMessages() {
        const chat = messages(page);
        await chat.open();
        return (await chat.thread()).filter((entry) => entry.kind === "system").map((entry) => entry.text);
      },
    },
    concepts: {
      // Story 6.7 UI half. Laravel flags new concepts as a dot on the Concepts tab (its link name says "new").
      async hasNewConcepts() {
        if (!/\/project\/[0-9a-f-]{36}/.test(page.url())) throw new Error(`hasNewConcepts: not on a project URL (${page.url()})`);
        await page.goto(page.url().replace(/(\/project\/[0-9a-f-]{36}).*/, "$1"));
        await page.getByRole("heading", { level: 1 }).waitFor();
        return (await page.getByRole("link", { name: "Concepts, new" }).count()) > 0;
      },
      async openGallery() {
        const seen = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname.endsWith("/read-state"));
        await page.goto(page.url().replace(/(\/project\/[0-9a-f-]{36}).*/, "$1/concepts"));
        await page.getByRole("heading", { level: 1, name: "Concepts" }).waitFor();
        if (!(await seen).ok()) throw new Error("concepts read-state POST failed");
        const list = page.getByRole("list", { name: "Concepts" });
        await list.waitFor();
        const texts = await list.getByRole("listitem").allInnerTexts();
        return texts.map((t) => {
          const m = t.match(/Concept (\d+)[\s\S]*?Version (\d+)/)!;
          return { number: Number(m[1]), version: Number(m[2]) };
        });
      },
      async openConcept(n: number) {
        await page.getByRole("list", { name: "Concepts" }).getByRole("link", { name: `Concept ${n}`, exact: true }).click();
        await page.waitForURL(/\/project\/[0-9a-f-]{36}\/concept\/[0-9a-f-]{36}$/);
        openNumber = n;
      },
      async shownImage() {
        const img = page.getByRole("img", { name: new RegExp(`^Concept ${openNumber}, version \\d+$`) }).first();
        await img.waitFor();
        await page.waitForFunction((el) => (el as HTMLImageElement).complete, await img.elementHandle(), { timeout: 15_000 });
        return img.evaluate((el: HTMLImageElement) => ({ src: el.currentSrc || el.src, naturalWidth: el.naturalWidth, naturalHeight: el.naturalHeight }));
      },
      ...conceptFeedback(page), // 6.8 (concepts.ts)
      allowance: todo("concepts.allowance", "6.2b"),
    },
    upsell: {
      offer: todo("upsell.offer", "6.3"),
      snooze: todo("upsell.snooze", "6.3"),
      buy: todo("upsell.buy", "6.3"),
      waitForPurchaseConfirmed: todo("upsell.waitForPurchaseConfirmed", "6.4"),
    },
  };
}

// Story 6.5 UI half: the brief wizard (Components/project/BriefWizard.tsx) at /project/{id}/brief. Each question sits in
// [data-brief-field=key]: free text is a labelled input/textarea; a choice question is a ChoiceChips group of checkboxes
// (legend = label; each input's value is the option text) followed by an optional note textarea. The step title is the form's only h2, as in Next.
function laravelBrief(page: Page): BriefPages {
  const field = (key: BriefFieldKey) => page.locator(`[data-brief-field="${key}"]`);
  const isChoice = async (key: BriefFieldKey) => (await field(key).getByRole("checkbox").count()) > 0;
  const stepTitle = () => page.locator("form#brief-editor-form h2").innerText();
  const ready = async () => {
    await page.locator("form#brief-editor-form h2").waitFor();
    await page.getByText("Loading your draft…").waitFor({ state: "hidden" }); // lib/brief.ts savePresentation: until the account draft is fetched
  };
  return {
    async open() {
      const m = /\/project\/([0-9a-f-]{36})/.exec(page.url());
      if (!m) throw new Error(`brief.open: not on a project URL (${page.url()})`);
      await page.goto(`/project/${m[1]}/brief`);
      await ready();
    },
    async fill(answers) {
      for (const [key, value] of Object.entries(answers) as Array<[BriefFieldKey, string]>) {
        if (!(await isChoice(key))) {
          await field(key).locator("input, textarea").first().fill(value);
          continue;
        }
        const wanted = value.split(", ").filter(Boolean);
        const boxes = field(key).getByRole("checkbox");
        const offered: string[] = [];
        for (const box of await boxes.all()) {
          const name = (await box.getAttribute("value")) ?? "";
          offered.push(name);
          if ((await box.isChecked()) !== wanted.includes(name)) await box.click();
        }
        const unknown = wanted.filter((v) => !offered.includes(v));
        if (unknown.length) throw new Error(`brief.fill(${key}): not offered options ${JSON.stringify(unknown)}`);
      }
    },
    async next() {
      const before = await stepTitle();
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page
        .waitForFunction((prev) => document.querySelector("form#brief-editor-form h2")?.textContent !== prev, before, { timeout: 10_000 })
        .catch(async () => {
          throw new Error(`brief.next(): still on "${before}" (${await page.locator("[data-validation-summary]").textContent().catch(() => "")})`);
        });
    },
    async waitUntilSaved(timeoutMs = 20_000) {
      await page.locator("[data-brief-save]").getByText(/^Saved to your account at /).waitFor({ timeout: timeoutMs });
    },
    async shownAnswers(keys) {
      const out: BriefAnswers = {};
      for (const key of keys) {
        if (!(await isChoice(key))) {
          out[key] = await field(key).locator("input, textarea").first().inputValue();
          continue;
        }
        const picked: string[] = [];
        for (const box of await field(key).getByRole("checkbox").all()) {
          if (await box.isChecked()) picked.push((await box.getAttribute("value")) ?? "");
        }
        const note = (await field(key).locator("textarea").inputValue()).trim();
        out[key] = [picked.join(", "), note].filter(Boolean).join(" — ");
      }
      return out;
    },
    async reload() {
      const onDialog = (dialog: Dialog) => void (dialog.type() === "beforeunload" ? dialog.accept() : dialog.dismiss());
      page.on("dialog", onDialog);
      try {
        await page.reload();
      } finally {
        page.off("dialog", onDialog);
      }
      await ready();
    },
    async submit() {
      await page.getByRole("heading", { name: "Final review" }).waitFor();
      await page.getByRole("button", { name: "Submit brief" }).click();
      const dialog = page.getByRole("dialog", { name: "Ready to send this to your designer?" });
      await dialog.getByRole("checkbox").check();
      const posted = page.waitForResponse((r) => r.request().method() === "POST" && /\/api\/projects\/[^/]+\/brief$/.test(new URL(r.url()).pathname));
      await dialog.getByRole("button", { name: "Yes, send my brief" }).click();
      const res = await posted;
      if (!res.ok()) throw new Error(`brief submit failed: ${res.status()} ${await res.text()}`);
      await page.getByText(/^Your brief is in/).waitFor();
    },
  };
}
