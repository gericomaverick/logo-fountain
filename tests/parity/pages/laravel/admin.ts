// Laravel admin page objects: typed stubs until the Epic 7 screens exist. Each throws naming the story that
// builds the screen (epics.md Epic 7). Accessible locators first; data-testid is allowed here (pages/README.md).
import type { Page } from "@playwright/test";
import type { AdminAllowance, AdminPages, AdminQueueRow, AdminQueueSection } from "../admin";
import type { ProjectStatus } from "../index";

const SECTIONS: Record<string, AdminQueueSection> = { "Needs action": "needs-action", "In progress": "in-progress", Done: "done" };

const todo = (what: string, story: string) => (): never => {
  throw new Error(`Laravel page object admin.${what}: needs Epic 7 admin (story ${story}); not implemented. Journeys reach these steps through the admin API until then`);
};

export function createAdmin(page: Page): AdminPages {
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
    // "messages" / "concepts": Next's admin Messages and Concepts pages POST read-state for that area on load
    // (apps/web/src/app/admin/projects/[id]/messages/page.tsx:59). SIMULATED: no Laravel Messages/Concepts screen exists yet,
    // so this page object makes that call itself from the signed-in page and J12's "opening messages clears the unread
    // reason" check passes whatever any screen does. Story 7.10 (Messages) and story 7.5a (Concepts) must replace this
    // fetch with navigation to their real screen and re-run J12 (recorded in inventory D-01/D-02 and sprint-status).
    async openProject(id, section = "overview") {
      if (section === "brief" || section === "audit") todo(`openProject(${section})`, section === "brief" ? "7.4" : "7.10")();
      await page.goto(`/admin/projects/${id}`);
      await page.getByRole("heading", { level: 1 }).waitFor();
      if (section === "messages" || section === "concepts") {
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
    uploadConcept: todo("uploadConcept", "7.5a"),
    concepts: todo("concepts", "7.5a"),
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
