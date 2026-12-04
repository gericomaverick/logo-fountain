// Laravel admin page objects: typed stubs until the Epic 7 screens exist. Each throws naming the story that
// builds the screen (epics.md Epic 7). Accessible locators first; data-testid is allowed here (pages/README.md).
import type { Page } from "@playwright/test";
import type { AdminAllowance, AdminConcept, AdminPages, AdminQueueRow, AdminQueueSection } from "../admin";
import type { ProjectStatus } from "../index";

const SECTIONS: Record<string, AdminQueueSection> = { "Needs action": "needs-action", "In progress": "in-progress", Done: "done" };

const todo = (what: string, story: string) => (): never => {
  throw new Error(`Laravel page object admin.${what}: needs Epic 7 admin (story ${story}); not implemented. Journeys reach these steps through the admin API until then`);
};

export function createAdmin(page: Page): AdminPages {
  const projectId = () => {
    const id = page.url().match(/\/admin\/projects\/([0-9a-f-]{36})/i)?.[1];
    if (!id) throw new Error(`no admin project is open (at ${page.url()})`);
    return id;
  };
  // Story 7.5a: /admin/projects/{id}/concepts loads its list from the API on mount (and POSTs read-state "concepts",
  // as Next's page does); wait for that GET and for every listed concept to render before reading.
  const openConcepts = async (id: string) => {
    const api = `/api/admin/projects/${id}/concepts`;
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === "GET" && new URL(r.url()).pathname === api),
      page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === `/api/projects/${id}/read-state`),
      page.goto(`/admin/projects/${id}/concepts`),
    ]);
    const body = await res.json().catch(() => null);
    if (!res.ok()) throw new Error(`concepts list for ${id}: HTTP ${res.status()}`);
    await page.getByRole("heading", { level: 1, name: "Concepts manager" }).waitFor();
    const want: number = body?.concepts?.length ?? 0;
    for (let i = 0; (await page.locator("[data-concept-number]").count()) !== want; i++) {
      if (i > 100) throw new Error(`concepts list for ${id}: the API listed ${want}, the page shows another count`);
      await page.waitForTimeout(100);
    }
  };
  return {
    // Story 7.1: /admin loads the queue from the API; each row is one link (href /admin/projects/{id}...) with text chips.
    async queue() {
      await page.goto("/admin");
      const rows: AdminQueueRow[] = [];
      for (const [name, section] of Object.entries(SECTIONS)) {
        const region = page.getByRole("region", { name: new RegExp(`^${name}`) });
        await region.waitFor();
        for (const li of await region.locator("li[data-project]").all()) {
          const href = (await li.getByRole("link").first().getAttribute("href")) ?? "";
          const chips = await li.locator("[data-chip]").evaluateAll((els) => els.map((e) => ({ kind: e.getAttribute("data-chip"), text: e.textContent?.trim() ?? "" })));
          const feedback = chips.find((c) => c.kind === "feedback");
          rows.push({
            projectId: href.match(/\/admin\/projects\/([0-9a-f-]{36})/i)?.[1] ?? "",
            title: (await li.getByRole("link").first().innerText()).trim(),
            section,
            pendingFeedback: feedback ? Number.parseInt(feedback.text, 10) : 0,
            newMessages: chips.some((c) => c.kind === "messages"),
            newConcepts: chips.some((c) => c.kind === "concepts"),
            stuckReason: chips.some((c) => c.kind === "stuck") ? ((await li.locator("[data-stuck-reason]").first().innerText().catch(() => "")).trim() || null) : null,
          });
        }
      }
      return rows;
    },
    // Story 7.2: the workspace overview is /admin/projects/{id}. Only Overview exists so far; "files" is the overview in Next too.
    // "concepts" (story 7.5a): the real Concepts manager, whose load POSTs read-state "concepts" as Next's does.
    // "messages": Next's admin Messages page POSTs read-state for that area on load
    // (apps/web/src/app/admin/projects/[id]/messages/page.tsx:59). SIMULATED: no Laravel Messages screen exists yet,
    // so this page object makes that call itself from the signed-in page and J12's "opening messages clears the unread
    // reason" check passes whatever any screen does. Story 7.10 (Messages) must replace this fetch with navigation to
    // its real screen and re-run J12 (recorded in inventory D-01/D-02 and sprint-status).
    async openProject(id, section = "overview") {
      if (section === "brief" || section === "audit") todo(`openProject(${section})`, section === "brief" ? "7.4" : "7.10")();
      if (section === "concepts") return openConcepts(id);
      await page.goto(`/admin/projects/${id}`);
      await page.getByRole("heading", { level: 1 }).waitFor();
      if (section === "messages") {
        const status = await page.evaluate(async ({ id, area }) => {
          const res = await fetch(`/api/projects/${id}/read-state`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, credentials: "same-origin", body: JSON.stringify({ area }) });
          return res.status;
        }, { id, area: section });
        if (status !== 200) throw new Error(`read-state ${section} for ${id}: HTTP ${status}`);
      }
    },
    // The overview's status line carries the raw state (data-status); its text is the overview label.
    async projectStatus() {
      const status = await page.locator("[data-overview-status]").getAttribute("data-status");
      if (!status) throw new Error(`no admin project overview is open (at ${page.url()})`);
      return status as ProjectStatus;
    },
    // Story 7.3: the overview's Actions panel offers only the transitions the state machine allows; each opens a
    // confirm dialog with a required Reason. Not offered → done:false (as Next's missing Resume button).
    async changeStatus(action, reason) {
      const trigger = { hold: "Put on hold", cancel: "Cancel project", resume: "Resume recorded phase" }[action];
      const confirm = { hold: "Hold project", cancel: "Cancel this project", resume: "Resume project" }[action];
      const panel = page.locator("#status-actions");
      const button = panel.getByRole("button", { name: trigger, exact: true });
      if (!(await button.isVisible())) return { done: false, message: `not offered: ${action}` };
      await button.click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("textbox", { name: /^Reason/ }).fill(reason);
      const [res] = await Promise.all([
        page.waitForResponse((r) => r.request().method() === "POST" && /\/api\/admin\/projects\/[^/]+\/status$/.test(r.url())),
        dialog.getByRole("button", { name: confirm, exact: true }).click(),
      ]);
      const body = await res.json().catch(() => null);
      if (res.ok()) {
        await dialog.waitFor({ state: "hidden" });
        await page.locator(`[data-overview-status][data-status="${body?.project?.status}"]`).waitFor();
        return { done: true };
      }
      const message: string = body?.error?.message ?? `HTTP ${res.status()}`;
      await page.keyboard.press("Escape");
      return { done: false, message };
    },
    // Story 7.5a: always from a freshly opened Concepts manager, like Next's page object: the request key lives in
    // sessionStorage (resources/js/lib/concept-upload-key.ts), so a retry after a lost answer re-sends the same key.
    async uploadConcept(file, options = {}) {
      const id = projectId();
      await openConcepts(id);
      const form = page.getByRole("form", { name: "Upload concept" });
      await form.locator('input[type="file"]').setInputFiles(file); // the dropzone's input is hidden; its button opens it
      if (options.notes !== undefined) await form.getByRole("textbox", { name: /^Notes/ }).fill(options.notes);
      const url = `/api/admin/projects/${id}/concepts`;
      const submit = form.getByRole("button", { name: "Upload concept" });
      if (options.loseResponse) {
        let processed!: () => void;
        const done = new Promise<void>((resolve) => { processed = resolve; });
        await page.route((u) => u.pathname === url, async (route) => {
          if (route.request().method() !== "POST") return route.continue();
          await route.fetch(); // the app gets and commits the upload…
          await route.abort("connectionreset"); // …but its answer never reaches the browser
          processed();
        }, { times: 1 });
        await submit.click();
        await done;
        await page.unroute((u) => u.pathname === url);
        return { outcome: "unconfirmed" };
      }
      // A success refreshes the list (GET); wait for it too, so no request of this page is in flight when the next step navigates.
      const refreshed = page.waitForResponse((r) => r.request().method() === "GET" && new URL(r.url()).pathname === url);
      refreshed.catch(() => undefined);
      const [res] = await Promise.all([
        page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === url),
        submit.click(),
      ]);
      const body = await res.json().catch(() => null);
      if (res.ok()) await refreshed;
      if (!res.ok()) {
        // The form's danger alert shows exactly error.message (not the dropzone's own role=alert).
        const message: string = body?.error?.message ?? `HTTP ${res.status()}`;
        await form.getByText(message, { exact: true }).waitFor();
        return { outcome: "refused", message };
      }
      const notice = form.getByText(/^Concept #\d+ uploaded and published\.$/);
      await notice.waitFor();
      const number = Number((await notice.innerText()).match(/#(\d+)/)?.[1]);
      if (number !== body?.concept?.number) throw new Error(`upload notice says #${number}, the app answered ${JSON.stringify(body)}`);
      return { outcome: "published", conceptNumber: number };
    },
    // Each gallery card carries data-concept-number / -version / -status (the raw status) on its note.
    async concepts() {
      await openConcepts(projectId());
      const out: AdminConcept[] = await page.locator("[data-concept-number]").evaluateAll((els) => els.map((e) => ({
        number: Number(e.getAttribute("data-concept-number")),
        version: Number(e.getAttribute("data-concept-version")),
        status: e.getAttribute("data-concept-status") as AdminConcept["status"],
      })));
      return out.sort((a, b) => a.number - b.number);
    },
    deleteConcept: todo("deleteConcept", "7.6"),
    uploadFinals: todo("uploadFinals", "7.8a"),
    downloadFinals: todo("downloadFinals", "7.8b"),
    retryFinalNotification: todo("retryFinalNotification", "7.8b"),
    // The properties column's AllowanceMeters: the bar's accessible legend is "L of N <noun> left · U used · R in progress",
    // or "Unlimited <noun> · U used[ · R in progress]".
    async allowances() {
      const read = async (label: "Concepts" | "Revisions"): Promise<AdminAllowance> => {
        const group = page.getByRole("complementary", { name: "Project properties" }).getByRole("group", { name: label, exact: true });
        // No bar when unlimited or the limit is 0: then the group's own text ("Unlimited", "N used", "N in progress").
        const img = group.getByRole("img");
        const legend = (await img.count()) ? ((await img.first().getAttribute("aria-label")) ?? "") : (await group.innerText()).replace(/\s+/g, " ");
        const num = (re: RegExp) => Number(legend.match(re)?.[1] ?? 0);
        const unlimited = (await group.getAttribute("data-unlimited")) !== null;
        return { limit: unlimited ? null : num(/of (\d+) /), used: num(/(\d+) used/), reserved: num(/(\d+) in progress/) };
      };
      return { concepts: await read("Concepts"), revisions: await read("Revisions") };
    },
    overrideEntitlements: todo("overrideEntitlements", "7.9"),
    resetProject: todo("resetProject", "7.9"),
    auditLog: todo("auditLog", "7.10"),
    health: todo("health", "7.11"),
    reprocessCheckout: todo("reprocessCheckout", "7.2 / 5.6"),
  };
}
