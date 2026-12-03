// Laravel admin page objects: typed stubs until the Epic 7 screens exist. Each throws naming the story that
// builds the screen (epics.md Epic 7). Accessible locators first; data-testid is allowed here (pages/README.md).
import type { Page } from "@playwright/test";
import type { AdminPages, AdminQueueRow, AdminQueueSection } from "../admin";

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
    openProject: todo("openProject", "7.2"),
    projectStatus: todo("projectStatus", "7.2"),
    changeStatus: todo("changeStatus", "7.3"),
    uploadConcept: todo("uploadConcept", "7.5a"),
    concepts: todo("concepts", "7.5a"),
    deleteConcept: todo("deleteConcept", "7.6"),
    uploadFinals: todo("uploadFinals", "7.8a"),
    downloadFinals: todo("downloadFinals", "7.8b"),
    retryFinalNotification: todo("retryFinalNotification", "7.8b"),
    allowances: todo("allowances", "7.2"),
    overrideEntitlements: todo("overrideEntitlements", "7.9"),
    resetProject: todo("resetProject", "7.9"),
    auditLog: todo("auditLog", "7.10"),
    health: todo("health", "7.11"),
    reprocessCheckout: todo("reprocessCheckout", "7.2 / 5.6"),
  };
}
