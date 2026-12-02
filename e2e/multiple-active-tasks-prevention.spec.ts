import { expect, test } from "@playwright/test";
import { getTodayIso, getYesterdayIso } from "./utils";

test.describe("Multiple Active Tasks Prevention (#217)", () => {
  test("prevents starting a new active task when an active task is already running, shows alert and running task additionally", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("task-list-table")).toBeVisible();

    // 1. Start an active task on yesterday and leave it running
    await page.getByTestId("add-entry-input-date").click();
    await page.getByRole("button", { name: "Yesterday" }).click();
    await page.getByTestId("add-entry-input-start-time").fill("09:00");
    await page.getByTestId("add-entry-input-end-time").clear();
    await page.getByTestId("add-entry-input-project").fill("Vacation Project");
    await page.getByTestId("add-entry-input-comment").fill("Pre-vacation work");
    await page.getByTestId("button-add-task").click();

    // 2. Select today in the calendar (simulating returning after vacation)
    const todayIso = new Date().toISOString().split("T")[0];
    await page.getByTestId(`summary-date-day-${todayIso}`).click();
    await page.getByTestId(`summary-date-day-${todayIso}`).click();

    // Verify the Active Task Alert is visible and contains task details
    const activeAlert = page.getByTestId("active-task-alert");
    await expect(activeAlert).toBeVisible();
    await expect(activeAlert).toContainText("Vacation Project");
    await expect(activeAlert).toContainText("09:00");
    await expect(activeAlert).toContainText("Only one active task is allowed");

    // Verify the running task is shown additionally in the table
    const externalRow = page.getByTestId("active-running-task-row");
    await expect(externalRow).toBeVisible();
    await expect(externalRow).toContainText("Vacation Project");
    await expect(externalRow).toContainText("09:00");

    // 3. User tries to start a new active task for today (leaving End time empty) -> PREVENTED!
    await page.getByTestId("add-entry-input-start-time").fill("10:00");
    await page.getByTestId("add-entry-input-end-time").clear();
    await page.getByTestId("add-entry-input-project").fill("First Day Back");
    await page.getByTestId("button-add-task").click();

    // Validation error must be displayed and task must not be started
    await expect(
      page.locator('text="End time is required while another task is running"'),
    ).toBeVisible({ timeout: 5000 });

    // 4. User CAN still add a completed task for today
    await page.getByTestId("add-entry-input-end-time").fill("11:00");
    await page.getByTestId("button-add-task").click();

    // The completed task should now appear in the today's task rows
    await expect(page.locator('[data-testid^="task-row-"]')).toHaveCount(1, {
      timeout: 5000,
    });

    // 5. User clicks "Go to [date]" in the alert to navigate to yesterday
    await page.getByTestId("button-go-to-active-task-date").click();

    // On yesterday's date view, the alert is not shown (it's the current selected date)
    await expect(page.getByTestId("active-task-alert")).not.toBeVisible();
    // But the running task is visible as a normal task row with a stop button
    const stopButton = page
      .locator('[data-testid^="button-stop-task-"]')
      .first();
    await expect(stopButton).toBeVisible();

    // 6. Stop the running task
    await stopButton.click();

    // 7. Return to today's date
    await page.getByTestId(`summary-date-day-${todayIso}`).click();
    await page.getByTestId(`summary-date-day-${todayIso}`).click();

    // The alert and additional row are gone
    await expect(page.getByTestId("active-task-alert")).not.toBeVisible();
    await expect(page.getByTestId("active-running-task-row")).not.toBeVisible();

    // Now the user CAN start a new active task for today!
    await page.getByTestId("add-entry-input-start-time").fill("14:00");
    await page.getByTestId("add-entry-input-end-time").clear();
    await page.getByTestId("add-entry-input-project").fill("Today Active Task");
    await page.getByTestId("button-add-task").click();

    // While running, Add button should be hidden on today
    await expect(page.getByTestId("button-add-task")).not.toBeVisible();
  });

  test("allows stopping running task directly from the alert button", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("task-list-table")).toBeVisible();

    // 1. Create running task on yesterday
    await page.getByTestId("add-entry-input-date").click();
    await page.getByRole("button", { name: "Yesterday" }).click();
    await page.getByTestId("add-entry-input-start-time").fill("08:30");
    await page.getByTestId("add-entry-input-end-time").clear();
    await page.getByTestId("add-entry-input-project").fill("Yesterday Task");
    await page.getByTestId("button-add-task").click();

    // 2. Select today
    const todayIso = new Date().toISOString().split("T")[0];
    await page.getByTestId(`summary-date-day-${todayIso}`).click();
    await page.getByTestId(`summary-date-day-${todayIso}`).click();

    await expect(page.getByTestId("active-task-alert")).toBeVisible();

    // 3. Click "Stop Task" directly on the alert
    await page.getByTestId("button-stop-active-task").click();

    // Verify alert and additional row disappear immediately
    await expect(page.getByTestId("active-task-alert")).not.toBeVisible();
    await expect(page.getByTestId("active-running-task-row")).not.toBeVisible();
  });

  test("persists warning sign and running task after page reload and prevents starting second active task", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("task-list-table")).toBeVisible();

    // 1. Switch to yesterday in date selection and start a task
    await page.getByTestId("add-entry-input-date").click();
    await page.getByRole("button", { name: "Yesterday" }).click();
    await page.getByTestId("add-entry-input-start-time").fill("09:00");
    await page.getByTestId("add-entry-input-end-time").clear();
    await page.getByTestId("add-entry-input-project").fill("Past Project");
    await page.getByTestId("button-add-task").click();

    // 2. Select today in the calendar
    const todayIso = new Date().toISOString().split("T")[0];
    await page.getByTestId(`summary-date-day-${todayIso}`).click();
    await page.getByTestId(`summary-date-day-${todayIso}`).click();

    // Warning alert is visible
    await expect(page.getByTestId("active-task-alert")).toBeVisible();
    await expect(page.getByTestId("active-running-task-row")).toBeVisible();

    // 3. RELOAD the page (today is shown by default on fresh page load)
    await page.reload();
    await expect(page.getByTestId("task-list-table")).toBeVisible();

    // Warning sign MUST be shown on page reload!
    await expect(page.getByTestId("active-task-alert")).toBeVisible();
    await expect(page.getByTestId("active-running-task-row")).toBeVisible();

    // 4. Try to start a new active task for today -> PREVENTED!
    await page.getByTestId("add-entry-input-start-time").fill("10:00");
    await page.getByTestId("add-entry-input-end-time").clear();
    await page.getByTestId("add-entry-input-project").fill("Today Project");
    await page.getByTestId("button-add-task").click();

    await expect(
      page.locator('text="End time is required while another task is running"'),
    ).toBeVisible({ timeout: 5000 });
  });

  test("shows all booked and active tasks when navigating via Go to date from active task alert (#296)", async ({
    page,
  }) => {
    const todayIso = getTodayIso();
    const yesterdayIso = getYesterdayIso();

    await page.goto("/");
    await expect(page.getByTestId("task-list-table")).toBeVisible();

    // 1. Add a completed (booked) task on yesterday
    await page.getByTestId("add-entry-input-date").click();
    await page.getByRole("button", { name: "Yesterday" }).click();
    await page.getByTestId("add-entry-input-start-time").fill("08:00");
    await page.getByTestId("add-entry-input-end-time").fill("09:30");
    await page.getByTestId("add-entry-input-project").fill("Booked Project");
    await page
      .getByTestId("add-entry-input-comment")
      .fill("Morning booked work");
    await page.getByTestId("button-add-task").click();
    await expect(page.getByTestId("button-add-task")).toBeVisible({
      timeout: 5000,
    });

    // 2. Add an active running task on yesterday
    await page.getByTestId("add-entry-input-date").click();
    await page.getByRole("button", { name: "Yesterday" }).click();
    await page.getByTestId("add-entry-input-start-time").fill("10:00");
    await page.getByTestId("add-entry-input-end-time").clear();
    await page.getByTestId("add-entry-input-project").fill("Active Project");
    await page.getByTestId("add-entry-input-comment").fill("Ongoing work");
    await page.getByTestId("button-add-task").click();

    // 3. Switch calendar to today
    await page.getByTestId(`summary-date-day-${todayIso}`).click();
    await page.getByTestId(`summary-date-day-${todayIso}`).click();

    await expect(page.getByTestId("active-task-alert")).toBeVisible();
    await expect(
      page.getByTestId("button-go-to-active-task-date"),
    ).toContainText(`Go to ${yesterdayIso}`);
    await expect(page.locator('[data-testid^="task-row-"]')).toHaveCount(0);

    // 4. Click "Go to <yesterday>" in the active task alert
    await page.getByTestId("button-go-to-active-task-date").click();

    await expect(page.getByTestId("active-task-alert")).not.toBeVisible();
    await expect(page.getByTestId("active-running-task-row")).not.toBeVisible();

    // Both the booked task and the active task from yesterday must be displayed
    const rows = page.locator('[data-testid^="task-row-"]');
    await expect(rows).toHaveCount(2);

    const bookedRow = rows.nth(0);
    await expect(
      bookedRow.getByTestId(`date-selection-${yesterdayIso}`),
    ).toHaveText(yesterdayIso);
    await expect(bookedRow.locator("td").nth(3).locator("input")).toHaveValue(
      "Booked Project",
    );
    await expect(bookedRow.locator("td").nth(4).locator("input")).toHaveValue(
      "Morning booked work",
    );

    const activeRow = rows.nth(1);
    await expect(
      activeRow.getByTestId(`date-selection-${yesterdayIso}`),
    ).toHaveText(yesterdayIso);
    await expect(activeRow.locator("td").nth(3).locator("input")).toHaveValue(
      "Active Project",
    );
    await expect(activeRow.locator("td").nth(4).locator("input")).toHaveValue(
      "Ongoing work",
    );
    await expect(
      activeRow.locator('[data-testid^="button-stop-task-"]'),
    ).toBeVisible();

    // Summary must also reflect yesterday's booked and active tasks
    await expect(
      page.getByTestId("button-copy-comments-Booked Project"),
    ).toBeVisible();
    await expect(
      page.getByTestId("button-copy-comments-Active Project"),
    ).toBeVisible();
    await expect(page.getByTestId("summary-sum-value")).toHaveText("01:30");
  });
});
