import { expect, Page, test } from "@playwright/test";

type SeedProject = { id: string; name: string };
type SeedTask = {
  id: string;
  date: string;
  timeStart: string;
  timeEnd: string;
  projectId: string;
  project: string;
  comment?: string;
};
type SeedBudget = {
  id: string;
  projectId: string;
  startDate: string;
  endDate: string;
  purpose: string;
  hours: number;
};

async function navigateToDataCleanup(page: Page) {
  await page.getByTestId("navigation-burger").click();
  const cleanupNav = page.getByTestId("nav-data-cleanup");
  await expect(cleanupNav).toBeVisible();
  await cleanupNav.click();
  await expect(page.getByTestId("data-cleanup-page")).toBeVisible();
}

async function seedDatabase(
  page: Page,
  data: {
    projects: SeedProject[];
    tasks: SeedTask[];
    budgets?: SeedBudget[];
  },
) {
  await page.evaluate(async (payload) => {
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open("EffortumDatabase");
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(
          ["projects", "tasks", "budgets"],
          "readwrite",
        );
        const projectStore = tx.objectStore("projects");
        const taskStore = tx.objectStore("tasks");
        const budgetStore = tx.objectStore("budgets");

        projectStore.clear();
        taskStore.clear();
        budgetStore.clear();

        for (const project of payload.projects) {
          projectStore.add(project);
        }
        for (const task of payload.tasks) {
          taskStore.add(task);
        }
        for (const budget of payload.budgets ?? []) {
          budgetStore.add(budget);
        }

        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  }, data);

  await page.reload();
  await expect(page.getByTestId("task-list-table")).toBeVisible();
}

async function readDatabaseSnapshot(page: Page): Promise<{
  projects: SeedProject[];
  tasks: SeedTask[];
  budgets: SeedBudget[];
}> {
  return page.evaluate(async () => {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open("EffortumDatabase");
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(["projects", "tasks", "budgets"], "readonly");
        const projectsReq = tx.objectStore("projects").getAll();
        const tasksReq = tx.objectStore("tasks").getAll();
        const budgetsReq = tx.objectStore("budgets").getAll();

        tx.oncomplete = () =>
          resolve({
            projects: projectsReq.result as SeedProject[],
            tasks: tasksReq.result as SeedTask[],
            budgets: budgetsReq.result as SeedBudget[],
          });
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  });
}

test.describe("Data Cleanup Page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("task-list-table")).toBeVisible();
  });

  test("validates required end date and start-after-end date range", async ({
    page,
  }) => {
    await navigateToDataCleanup(page);

    await expect(page.getByTestId("cleanup-empty-date-hint")).toBeVisible();
    await expect(page.getByTestId("button-open-delete-modal")).toBeDisabled();

    // Filling start date without end date shows end date required error
    await page.getByTestId("cleanup-input-start-date").fill("2026-01-10");
    await expect(page.getByTestId("cleanup-validation-error")).toHaveText(
      "End date is required.",
    );
    await expect(page.getByTestId("button-open-delete-modal")).toBeDisabled();

    // Setting end date before start date shows range error
    await page.getByTestId("cleanup-input-end-date").fill("2026-01-05");
    await expect(page.getByTestId("cleanup-validation-error")).toHaveText(
      "Start date must not be after end date.",
    );
    await expect(page.getByTestId("button-open-delete-modal")).toBeDisabled();

    // Fixing date range clears validation error
    await page.getByTestId("cleanup-input-start-date").fill("2026-01-01");
    await expect(page.getByTestId("cleanup-validation-error")).toHaveCount(0);
    await expect(page.getByTestId("cleanup-no-matches")).toBeVisible();
  });

  test("previews affected projects, cancels safely, and deletes tasks within inclusive date range on confirmation", async ({
    page,
  }) => {
    await seedDatabase(page, {
      projects: [
        { id: "p-alpha", name: "Alpha" },
        { id: "p-beta", name: "Beta" },
        { id: "p-gamma", name: "Gamma" },
      ],
      tasks: [
        {
          id: "t1",
          date: "2026-01-01",
          timeStart: "09:00",
          timeEnd: "10:00",
          projectId: "p-alpha",
          project: "Alpha",
        },
        {
          id: "t2",
          date: "2026-01-31",
          timeStart: "10:00",
          timeEnd: "11:00",
          projectId: "p-alpha",
          project: "Alpha",
        },
        {
          id: "t3",
          date: "2026-02-05",
          timeStart: "09:00",
          timeEnd: "10:00",
          projectId: "p-alpha",
          project: "Alpha",
        },
        {
          id: "t4",
          date: "2026-01-15",
          timeStart: "09:00",
          timeEnd: "10:00",
          projectId: "p-beta",
          project: "Beta",
        },
        {
          id: "t5",
          date: "2025-12-20",
          timeStart: "09:00",
          timeEnd: "10:00",
          projectId: "p-gamma",
          project: "Gamma",
        },
      ],
    });

    await navigateToDataCleanup(page);

    await page.getByTestId("cleanup-input-start-date").fill("2026-01-01");
    await page.getByTestId("cleanup-input-end-date").fill("2026-01-31");

    await expect(page.getByTestId("cleanup-overview-table")).toBeVisible();
    await expect(page.getByTestId("cleanup-summary-tasks-count")).toHaveText(
      "Tasks to delete: 3",
    );
    await expect(page.getByTestId("cleanup-summary-budgets-count")).toHaveText(
      "Budgets to delete: 0",
    );
    await expect(page.getByTestId("cleanup-summary-projects-count")).toHaveText(
      "Projects to delete: 0",
    );

    await expect(
      page.getByTestId("cleanup-row-delete-count-p-alpha"),
    ).toHaveText("2");
    await expect(
      page.getByTestId("cleanup-row-remaining-count-p-alpha"),
    ).toHaveText("1");
    await expect(page.getByTestId("cleanup-project-action-p-alpha")).toHaveText(
      "Keep project",
    );

    await expect(
      page.getByTestId("cleanup-row-delete-count-p-beta"),
    ).toHaveText("1");
    await expect(
      page.getByTestId("cleanup-row-remaining-count-p-beta"),
    ).toHaveText("0");
    await expect(page.getByTestId("cleanup-project-action-p-beta")).toHaveText(
      "Keep project",
    );

    await expect(page.getByTestId("cleanup-row-p-gamma")).toHaveCount(0);

    // Open modal and cancel -> data remains untouched
    await page.getByTestId("button-open-delete-modal").click();
    await expect(page.getByTestId("cleanup-confirm-modal")).toBeVisible();
    await page.getByTestId("button-cancel-cleanup").click();
    await expect(page.getByTestId("cleanup-confirm-modal")).not.toBeVisible();

    const afterCancel = await readDatabaseSnapshot(page);
    expect(afterCancel.tasks).toHaveLength(5);
    expect(afterCancel.projects).toHaveLength(3);

    // Open modal and confirm -> matching tasks deleted, all projects preserved
    await page.getByTestId("button-open-delete-modal").click();
    await expect(page.getByTestId("cleanup-confirm-modal")).toBeVisible();
    await page.getByTestId("button-confirm-cleanup").click();

    await expect(page.getByTestId("toast-cleanup-success")).toBeVisible();
    await expect(page.getByTestId("cleanup-no-matches")).toBeVisible();
    await expect(page.getByTestId("cleanup-summary-tasks-count")).toHaveText(
      "Tasks to delete: 0",
    );

    const afterDelete = await readDatabaseSnapshot(page);
    expect(afterDelete.tasks.map((t) => t.id).sort()).toEqual(["t3", "t5"]);
    expect(afterDelete.projects).toHaveLength(3);
  });

  test("supports open-ended start date, ignore projects, budget range rules, and removing empty projects with all their budgets", async ({
    page,
  }) => {
    await seedDatabase(page, {
      projects: [
        { id: "p-old", name: "Old Client" },
        { id: "p-internal", name: "Ongoing Internal" },
        { id: "p-active", name: "Active Client" },
        { id: "p-empty", name: "Already Empty" },
      ],
      tasks: [
        {
          id: "t-old-1",
          date: "2025-11-10",
          timeStart: "09:00",
          timeEnd: "10:00",
          projectId: "p-old",
          project: "Old Client",
        },
        {
          id: "t-old-2",
          date: "2026-01-20",
          timeStart: "11:00",
          timeEnd: "12:00",
          projectId: "p-old",
          project: "Old Client",
        },
        {
          id: "t-internal-1",
          date: "2026-01-15",
          timeStart: "09:00",
          timeEnd: "10:00",
          projectId: "p-internal",
          project: "Ongoing Internal",
        },
        {
          id: "t-active-1",
          date: "2026-01-18",
          timeStart: "09:00",
          timeEnd: "10:00",
          projectId: "p-active",
          project: "Active Client",
        },
        {
          id: "t-active-2",
          date: "2026-02-15",
          timeStart: "09:00",
          timeEnd: "10:00",
          projectId: "p-active",
          project: "Active Client",
        },
      ],
      budgets: [
        {
          id: "b-old-overlap",
          projectId: "p-old",
          startDate: "2025-12-01",
          endDate: "2026-02-15",
          purpose: "Old Retainer Overlapping",
          hours: 40,
        },
        {
          id: "b-internal",
          projectId: "p-internal",
          startDate: "2026-01-01",
          endDate: "2026-01-20",
          purpose: "Internal Inside Range",
          hours: 100,
        },
        {
          id: "b-active-inside",
          projectId: "p-active",
          startDate: "2026-01-01",
          endDate: "2026-01-31",
          purpose: "Active January",
          hours: 40,
        },
        {
          id: "b-active-overlap",
          projectId: "p-active",
          startDate: "2026-01-15",
          endDate: "2026-12-31",
          purpose: "Active Year-Long",
          hours: 80,
        },
        {
          id: "b-empty",
          projectId: "p-empty",
          startDate: "2026-02-01",
          endDate: "2026-12-31",
          purpose: "Unused Project Budget",
          hours: 20,
        },
      ],
    });

    await navigateToDataCleanup(page);

    // Leave Start Date empty (open-ended) and set End Date
    await page.getByTestId("cleanup-input-end-date").fill("2026-01-31");

    // Enable Remove empty projects
    const removeEmptyCheckbox = page.getByTestId(
      "cleanup-checkbox-remove-empty-projects",
    );
    await expect(
      page.getByText(
        /Any existing budgets belonging to those deleted projects/i,
      ),
    ).toBeVisible();
    await removeEmptyCheckbox.check();

    // Ignore "Ongoing Internal"
    const ignoreSelect = page.getByTestId("cleanup-ignore-projects");
    await ignoreSelect.click();
    await page.getByRole("option", { name: "Ongoing Internal" }).click();
    await ignoreSelect.press("Escape");

    await expect(page.getByTestId("cleanup-summary-tasks-count")).toHaveText(
      "Tasks to delete: 3",
    );
    await expect(page.getByTestId("cleanup-summary-budgets-count")).toHaveText(
      "Budgets to delete: 3",
    );
    await expect(page.getByTestId("cleanup-summary-projects-count")).toHaveText(
      "Projects to delete: 2",
    );

    await expect(page.getByTestId("cleanup-row-delete-count-p-old")).toHaveText(
      "2",
    );
    await expect(
      page.getByTestId("cleanup-row-remaining-count-p-old"),
    ).toHaveText("0");
    await expect(
      page.getByTestId("cleanup-row-budget-delete-count-p-old"),
    ).toHaveText("1");
    await expect(page.getByTestId("cleanup-project-action-p-old")).toHaveText(
      "Will be deleted",
    );

    await expect(
      page.getByTestId("cleanup-row-delete-count-p-active"),
    ).toHaveText("1");
    await expect(
      page.getByTestId("cleanup-row-remaining-count-p-active"),
    ).toHaveText("1");
    await expect(
      page.getByTestId("cleanup-row-budget-delete-count-p-active"),
    ).toHaveText("1");
    await expect(
      page.getByTestId("cleanup-project-action-p-active"),
    ).toHaveText("Keep project");

    await expect(
      page.getByTestId("cleanup-row-delete-count-p-empty"),
    ).toHaveText("0");
    await expect(
      page.getByTestId("cleanup-row-budget-delete-count-p-empty"),
    ).toHaveText("1");
    await expect(page.getByTestId("cleanup-project-action-p-empty")).toHaveText(
      "Will be deleted",
    );

    // Ignored project is excluded from preview
    await expect(page.getByTestId("cleanup-row-p-internal")).toHaveCount(0);

    // Confirm deletion modal displays budget and project counts before applying
    await page.getByTestId("button-open-delete-modal").click();
    await expect(page.getByTestId("cleanup-confirm-modal")).toBeVisible();
    await expect(page.getByTestId("cleanup-confirm-tasks-count")).toHaveText(
      "3",
    );
    await expect(page.getByTestId("cleanup-confirm-budgets-count")).toHaveText(
      "3",
    );
    await expect(page.getByTestId("cleanup-confirm-projects-count")).toHaveText(
      "2",
    );

    await page.getByTestId("button-confirm-cleanup").click();
    await expect(page.getByTestId("toast-cleanup-success")).toBeVisible();

    const afterDelete = await readDatabaseSnapshot(page);
    expect(afterDelete.tasks.map((t) => t.id).sort()).toEqual([
      "t-active-2",
      "t-internal-1",
    ]);
    expect(afterDelete.projects.map((p) => p.id).sort()).toEqual([
      "p-active",
      "p-internal",
    ]);
    expect(afterDelete.budgets.map((b) => b.id).sort()).toEqual([
      "b-active-overlap",
      "b-internal",
    ]);

    // Reload and verify Projects page reflects persisted deletion
    await page.reload();
    await expect(page.getByTestId("task-list-table")).toBeVisible();
    await page.getByTestId("navigation-burger").click();
    await page.getByTestId("nav-projects").click();
    await expect(page.getByTestId("projects-page")).toBeVisible();

    await expect(page.getByTestId("project-row-p-old")).toHaveCount(0);
    await expect(page.getByTestId("project-row-p-empty")).toHaveCount(0);
    await expect(page.getByTestId("project-row-p-internal")).toBeVisible();
    await expect(page.getByTestId("project-row-p-active")).toBeVisible();
  });
});
