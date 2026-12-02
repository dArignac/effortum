import { expect, Page, test } from "@playwright/test";
import { addTask } from "./utils";

const DUPLICATE_ERROR_MESSAGE =
  "The target project already contains a task with the same name of the task you want to move. Rename either task and try again.";

type StoredTask = {
  id: string;
  date: string;
  timeStart: string;
  timeEnd: string;
  projectId: string;
  project: string;
  comment: string;
};

type StoredProject = {
  id: string;
  name: string;
};

async function navigateToTasks(page: Page) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByTestId("navigation-burger").click();
  const tasksNav = page.getByTestId("nav-tasks");
  await expect(tasksNav).toBeVisible({ timeout: 5000 });
  await tasksNav.scrollIntoViewIfNeeded();
  await tasksNav.click({ force: true });
  await expect(page.getByTestId("tasks-page")).toBeVisible();
}

async function selectProjectOnTasksPage(page: Page, projectName: string) {
  const selectInput = page.getByTestId("project-select");
  await expect(selectInput).toBeVisible();
  await selectInput.click();
  await selectInput.fill(projectName);
  await page.getByRole("option", { name: projectName, exact: true }).click();
}

async function readIndexedDbData(
  page: Page,
): Promise<{ tasks: StoredTask[]; projects: StoredProject[] }> {
  return page.evaluate(async () => {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open("EffortumDatabase");
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(["tasks", "projects"], "readonly");
        const tasksReq = tx.objectStore("tasks").getAll();
        const projectsReq = tx.objectStore("projects").getAll();
        tx.oncomplete = () =>
          resolve({
            tasks: tasksReq.result as StoredTask[],
            projects: projectsReq.result as StoredProject[],
          });
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  });
}

test.describe("Move Task Between Projects", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("task-list-table")).toBeVisible();
  });

  test("should move all instances of a task to target project, preserve task fields, and refresh source and target views", async ({
    page,
  }) => {
    await addTask(page, "Source Project", "09:00", "10:00", "task-a");
    await addTask(page, "Source Project", "10:15", "11:00", "task-a");
    await addTask(page, "Source Project", "11:15", "12:00", "task-keep");
    await addTask(page, "Target Project", "13:00", "14:00", "target-other");

    const beforeData = await readIndexedDbData(page);
    const targetProject = beforeData.projects.find(
      (p) => p.name === "Target Project",
    );
    expect(targetProject).toBeDefined();

    const originalTaskAInstances = beforeData.tasks
      .filter(
        (t) => t.project === "Source Project" && t.comment.trim() === "task-a",
      )
      .sort((a, b) => a.timeStart.localeCompare(b.timeStart));
    expect(originalTaskAInstances).toHaveLength(2);

    await navigateToTasks(page);
    await selectProjectOnTasksPage(page, "Source Project");

    await expect(
      page.locator('[data-testid^="task-comment-row-"]'),
    ).toHaveCount(2);
    await expect(page.getByTestId("task-comment-input-0")).toHaveValue(
      "task-a",
    );

    await page.getByTestId("button-move-task-0").click();
    await expect(page.getByTestId("modal-move-task")).toBeVisible();
    await expect(page.getByTestId("button-confirm-move-task")).toBeDisabled();

    const targetSelect = page.getByTestId("select-target-project");
    await targetSelect.click();
    await expect(
      page.getByRole("option", { name: "Source Project", exact: true }),
    ).toHaveCount(0);
    await page
      .getByRole("option", { name: "Target Project", exact: true })
      .click();

    await expect(page.getByTestId("button-confirm-move-task")).toBeEnabled();
    await page.getByTestId("button-confirm-move-task").click();

    await expect(page.getByTestId("toast-move-task-success")).toBeVisible();
    await expect(page.getByTestId("modal-move-task")).not.toBeVisible();

    await expect(
      page.locator('[data-testid^="task-comment-row-"]'),
    ).toHaveCount(1);
    await expect(page.getByTestId("task-comment-input-0")).toHaveValue(
      "task-keep",
    );

    const afterData = await readIndexedDbData(page);
    for (const beforeTask of originalTaskAInstances) {
      const afterTask = afterData.tasks.find((t) => t.id === beforeTask.id);
      expect(afterTask).toBeDefined();
      expect(afterTask?.projectId).toBe(targetProject?.id);
      expect(afterTask?.project).toBe("Target Project");
      expect(afterTask?.date).toBe(beforeTask.date);
      expect(afterTask?.timeStart).toBe(beforeTask.timeStart);
      expect(afterTask?.timeEnd).toBe(beforeTask.timeEnd);
      expect(afterTask?.comment).toBe(beforeTask.comment);
    }

    await selectProjectOnTasksPage(page, "Target Project");
    await expect(
      page.locator('[data-testid^="task-comment-row-"]'),
    ).toHaveCount(2);
    await expect(page.getByTestId("task-comment-input-1")).toHaveValue(
      "task-a",
    );
    await expect(page.getByTestId("task-comment-count-1")).toHaveText(
      "2 tasks, 1.75 h",
    );

    await page.reload();
    await expect(page.getByTestId("task-list-table")).toBeVisible();
    await navigateToTasks(page);
    await selectProjectOnTasksPage(page, "Source Project");
    await expect(
      page.locator('[data-testid^="task-comment-row-"]'),
    ).toHaveCount(1);
    await expect(page.getByTestId("task-comment-input-0")).toHaveValue(
      "task-keep",
    );
  });

  test("should show empty state after moving the last task from source project", async ({
    page,
  }) => {
    await addTask(page, "Solo Source", "09:00", "10:00", "only-task");
    await addTask(page, "Destination", "10:00", "11:00", "dest-task");

    await navigateToTasks(page);
    await selectProjectOnTasksPage(page, "Solo Source");

    await page.getByTestId("button-move-task-0").click();
    await expect(page.getByTestId("modal-move-task")).toBeVisible();

    await page.getByTestId("select-target-project").click();
    await page
      .getByRole("option", { name: "Destination", exact: true })
      .click();
    await page.getByTestId("button-confirm-move-task").click();

    await expect(page.getByTestId("toast-move-task-success")).toBeVisible();
    await expect(page.getByTestId("tasks-empty-state")).toBeVisible();
    await expect(
      page.locator('[data-testid^="task-comment-row-"]'),
    ).toHaveCount(0);
  });

  test("should inform user and disable move when no other projects exist", async ({
    page,
  }) => {
    await addTask(page, "Only Project", "09:00", "10:00", "isolated");

    await navigateToTasks(page);
    await selectProjectOnTasksPage(page, "Only Project");

    await page.getByTestId("button-move-task-0").click();
    await expect(page.getByTestId("modal-move-task")).toBeVisible();
    await expect(page.getByTestId("text-no-other-projects")).toBeVisible();
    await expect(page.getByTestId("button-confirm-move-task")).toBeDisabled();
  });

  test("should prohibit moving task when target project already contains a task with the same trimmed name", async ({
    page,
  }) => {
    await addTask(page, "Project Alpha", "09:00", "10:00", "task-a");
    await addTask(page, "Project Beta", "11:00", "12:00", " task-a ");

    await navigateToTasks(page);
    await selectProjectOnTasksPage(page, "Project Alpha");

    await page.getByTestId("button-move-task-0").click();
    await expect(page.getByTestId("modal-move-task")).toBeVisible();

    await page.getByTestId("select-target-project").click();
    await page
      .getByRole("option", { name: "Project Beta", exact: true })
      .click();

    const conflictAlert = page.getByTestId("alert-move-task-conflict");
    await expect(conflictAlert).toBeVisible();
    await expect(conflictAlert).toContainText(DUPLICATE_ERROR_MESSAGE);
    await expect(page.getByTestId("button-confirm-move-task")).toBeDisabled();

    await page.getByTestId("button-cancel-move-task").click();
    await expect(page.getByTestId("modal-move-task")).not.toBeVisible();

    const data = await readIndexedDbData(page);
    expect(
      data.tasks.filter(
        (t) => t.project === "Project Alpha" && t.comment.trim() === "task-a",
      ),
    ).toHaveLength(1);
    expect(
      data.tasks.filter(
        (t) => t.project === "Project Beta" && t.comment.trim() === "task-a",
      ),
    ).toHaveLength(1);
  });
});
