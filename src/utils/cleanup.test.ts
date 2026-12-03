import { Project } from "@/models/Project";
import { Task } from "@/models/Task";
import { describe, expect, it } from "vitest";
import {
  buildBulkDeletePlan,
  isTaskInCleanupDateRange,
  validateBulkDeleteDateRange,
} from "./cleanup";

const PROJECTS: Project[] = [
  { id: "p-alpha", name: "Alpha" },
  { id: "p-beta", name: "beta" },
  { id: "p-gamma", name: "Gamma" },
  { id: "p-empty", name: "Zero Tasks Project" },
];

const TASKS: Task[] = [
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
    date: "2026-02-01",
    timeStart: "09:00",
    timeEnd: "10:00",
    projectId: "p-alpha",
    project: "Alpha",
  },
  {
    id: "t4",
    date: "2025-12-15",
    timeStart: "09:00",
    timeEnd: "10:00",
    projectId: "p-beta",
    project: "beta",
  },
  {
    id: "t5",
    date: "2026-01-15T14:00:00.000Z",
    timeStart: "14:00",
    timeEnd: "15:00",
    projectId: "p-beta",
    project: "beta",
  },
  {
    id: "t6",
    date: "2026-01-20",
    timeStart: "09:00",
    timeEnd: "10:00",
    projectId: "p-gamma",
    project: "Gamma",
  },
];

describe("validateBulkDeleteDateRange", () => {
  it("rejects missing or blank end date", () => {
    expect(validateBulkDeleteDateRange(null, "")).toEqual({
      valid: false,
      code: "END_DATE_REQUIRED",
      error: "End date is required.",
    });
    expect(validateBulkDeleteDateRange("2026-01-01", "   ")).toEqual({
      valid: false,
      code: "END_DATE_REQUIRED",
      error: "End date is required.",
    });
  });

  it("rejects invalid end date values", () => {
    expect(validateBulkDeleteDateRange(null, "not-a-date")).toMatchObject({
      valid: false,
      code: "END_DATE_INVALID",
    });
    expect(validateBulkDeleteDateRange(null, "2026-02-30")).toMatchObject({
      valid: false,
      code: "END_DATE_INVALID",
    });
    expect(validateBulkDeleteDateRange(null, "2026-01-15xyz")).toMatchObject({
      valid: false,
      code: "END_DATE_INVALID",
    });
  });

  it("rejects invalid start date values", () => {
    expect(validateBulkDeleteDateRange("bad-date", "2026-01-31")).toMatchObject(
      {
        valid: false,
        code: "START_DATE_INVALID",
      },
    );
    expect(
      validateBulkDeleteDateRange("2026-02-29", "2026-03-31"),
    ).toMatchObject({
      valid: false,
      code: "START_DATE_INVALID",
    });
  });

  it("rejects start date after end date", () => {
    expect(
      validateBulkDeleteDateRange("2026-02-01", "2026-01-31"),
    ).toMatchObject({
      valid: false,
      code: "START_AFTER_END",
    });
  });

  it("accepts optional start date and same-day range", () => {
    const openEnded = validateBulkDeleteDateRange("", "2026-01-31");
    expect(openEnded.valid).toBe(true);
    if (openEnded.valid) {
      expect(openEnded.startDate).toBeNull();
      expect(openEnded.endDate.format("YYYY-MM-DD")).toBe("2026-01-31");
    }

    const sameDay = validateBulkDeleteDateRange("2026-01-31", "2026-01-31");
    expect(sameDay.valid).toBe(true);
    if (sameDay.valid) {
      expect(sameDay.startDate?.format("YYYY-MM-DD")).toBe("2026-01-31");
      expect(sameDay.endDate.format("YYYY-MM-DD")).toBe("2026-01-31");
    }
  });
});

describe("isTaskInCleanupDateRange", () => {
  it("matches inclusive start and end bounds", () => {
    expect(
      isTaskInCleanupDateRange("2026-01-01", "2026-01-01", "2026-01-31"),
    ).toBe(true);
    expect(
      isTaskInCleanupDateRange("2026-01-31", "2026-01-01", "2026-01-31"),
    ).toBe(true);
    expect(
      isTaskInCleanupDateRange("2025-12-31", "2026-01-01", "2026-01-31"),
    ).toBe(false);
    expect(
      isTaskInCleanupDateRange("2026-02-01", "2026-01-01", "2026-01-31"),
    ).toBe(false);
  });

  it("supports open-ended start date and ISO datetime task dates", () => {
    expect(isTaskInCleanupDateRange("2020-05-10", null, "2026-01-31")).toBe(
      true,
    );
    expect(
      isTaskInCleanupDateRange(
        "2026-01-31T23:59:59.000Z",
        undefined,
        "2026-01-31",
      ),
    ).toBe(true);
    expect(
      isTaskInCleanupDateRange("2026-02-01T00:00:00.000Z", "", "2026-01-31"),
    ).toBe(false);
  });

  it("returns false for invalid range or task date", () => {
    expect(
      isTaskInCleanupDateRange("2026-01-15", "2026-02-01", "2026-01-01"),
    ).toBe(false);
    expect(isTaskInCleanupDateRange("invalid-date", null, "2026-01-31")).toBe(
      false,
    );
  });
});

describe("buildBulkDeletePlan", () => {
  it("throws validation code on invalid date range", () => {
    expect(() =>
      buildBulkDeletePlan(TASKS, PROJECTS, {
        startDate: "2026-03-01",
        endDate: "2026-02-01",
      }),
    ).toThrow("START_AFTER_END");
  });

  it("computes affected projects and counts for an inclusive date range", () => {
    const plan = buildBulkDeletePlan(TASKS, PROJECTS, {
      startDate: "2026-01-01",
      endDate: "2026-01-31",
      removeEmptyProjects: false,
    });

    expect(plan.taskIdsToDelete).toEqual(["t1", "t2", "t5", "t6"]);
    expect(plan.projectIdsToDelete).toEqual([]);
    expect(plan.totalTasksToDelete).toBe(4);
    expect(plan.totalProjectsToDelete).toBe(0);
    expect(plan.affectedProjects).toEqual([
      {
        projectId: "p-alpha",
        projectName: "Alpha",
        tasksToDeleteCount: 2,
        remainingTaskCount: 1,
        willDeleteProject: false,
      },
      {
        projectId: "p-beta",
        projectName: "beta",
        tasksToDeleteCount: 1,
        remainingTaskCount: 1,
        willDeleteProject: false,
      },
      {
        projectId: "p-gamma",
        projectName: "Gamma",
        tasksToDeleteCount: 1,
        remainingTaskCount: 0,
        willDeleteProject: false,
      },
    ]);
  });

  it("supports open-ended start date and removes empty affected projects while preserving untouched zero-task projects", () => {
    const plan = buildBulkDeletePlan(TASKS, PROJECTS, {
      startDate: null,
      endDate: "2026-01-31",
      removeEmptyProjects: true,
    });

    expect(plan.taskIdsToDelete).toEqual(["t1", "t2", "t4", "t5", "t6"]);
    expect(plan.projectIdsToDelete).toEqual(["p-beta", "p-gamma"]);
    expect(plan.totalTasksToDelete).toBe(5);
    expect(plan.totalProjectsToDelete).toBe(2);
    expect(plan.affectedProjects).toEqual([
      {
        projectId: "p-alpha",
        projectName: "Alpha",
        tasksToDeleteCount: 2,
        remainingTaskCount: 1,
        willDeleteProject: false,
      },
      {
        projectId: "p-beta",
        projectName: "beta",
        tasksToDeleteCount: 2,
        remainingTaskCount: 0,
        willDeleteProject: true,
      },
      {
        projectId: "p-gamma",
        projectName: "Gamma",
        tasksToDeleteCount: 1,
        remainingTaskCount: 0,
        willDeleteProject: true,
      },
    ]);
  });

  it("excludes ignored projects and their tasks even when removeEmptyProjects is enabled", () => {
    const plan = buildBulkDeletePlan(TASKS, PROJECTS, {
      startDate: null,
      endDate: "2026-01-31",
      removeEmptyProjects: true,
      ignoredProjectIds: ["p-gamma", "p-alpha"],
    });

    expect(plan.taskIdsToDelete).toEqual(["t4", "t5"]);
    expect(plan.projectIdsToDelete).toEqual(["p-beta"]);
    expect(plan.totalTasksToDelete).toBe(2);
    expect(plan.totalProjectsToDelete).toBe(1);
    expect(plan.affectedProjects).toEqual([
      {
        projectId: "p-beta",
        projectName: "beta",
        tasksToDeleteCount: 2,
        remainingTaskCount: 0,
        willDeleteProject: true,
      },
    ]);
  });

  it("handles tasks whose project record is missing without marking nonexistent project for deletion", () => {
    const orphanTasks: Task[] = [
      {
        id: "t-orphan",
        date: "2026-01-10",
        timeStart: "09:00",
        timeEnd: "10:00",
        projectId: "p-missing",
        project: "Orphaned",
      },
    ];

    const plan = buildBulkDeletePlan(orphanTasks, PROJECTS, {
      endDate: "2026-01-31",
      removeEmptyProjects: true,
    });

    expect(plan.taskIdsToDelete).toEqual(["t-orphan"]);
    expect(plan.projectIdsToDelete).toEqual([]);
    expect(plan.affectedProjects).toEqual([
      {
        projectId: "p-missing",
        projectName: "Orphaned",
        tasksToDeleteCount: 1,
        remainingTaskCount: 0,
        willDeleteProject: false,
      },
    ]);
  });
});
