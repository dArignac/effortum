import { Project } from "@/models/Project";
import { ProjectBudget } from "@/models/ProjectBudget";
import { Task } from "@/models/Task";
import dayjs from "dayjs";
import { normalizeDate } from "./date";

export type BulkDeleteOptions = {
  startDate?: string | null;
  endDate: string;
  removeEmptyProjects?: boolean;
  ignoredProjectIds?: string[];
};

export type BulkDeleteValidationErrorCode =
  | "END_DATE_REQUIRED"
  | "END_DATE_INVALID"
  | "START_DATE_INVALID"
  | "START_AFTER_END";

export type BulkDeleteDateRangeValidation =
  | {
      valid: true;
      startDate: dayjs.Dayjs | null;
      endDate: dayjs.Dayjs;
    }
  | {
      valid: false;
      code: BulkDeleteValidationErrorCode;
      error: string;
    };

export type AffectedProjectSummary = {
  projectId: string;
  projectName: string;
  tasksToDeleteCount: number;
  remainingTaskCount: number;
  budgetsToDeleteCount: number;
  willDeleteProject: boolean;
};

export type BulkDeletePlan = {
  taskIdsToDelete: string[];
  projectIdsToDelete: string[];
  budgetIdsToDelete: string[];
  affectedProjects: AffectedProjectSummary[];
  totalTasksToDelete: number;
  totalProjectsToDelete: number;
  totalBudgetsToDelete: number;
};

function parseCleanupDate(value: string): dayjs.Dayjs | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const parsed = normalizeDate(trimmed);
  if (!parsed || !parsed.isValid()) {
    return null;
  }

  const datePrefixMatch = trimmed.match(/^\d{4}-\d{2}-\d{2}/);
  if (datePrefixMatch) {
    const prefix = datePrefixMatch[0];
    if (parsed.format("YYYY-MM-DD") !== prefix) {
      return null;
    }
    if (trimmed.length > 10 && trimmed[10] !== "T" && trimmed[10] !== " ") {
      return null;
    }
  }

  return parsed;
}

/**
 * Validates optional start date and required end date for bulk task deletion.
 */
export function validateBulkDeleteDateRange(
  startDate: string | null | undefined,
  endDate: string | null | undefined,
): BulkDeleteDateRangeValidation {
  const rawEnd = (endDate ?? "").trim();
  if (!rawEnd) {
    return {
      valid: false,
      code: "END_DATE_REQUIRED",
      error: "End date is required.",
    };
  }

  const parsedEnd = parseCleanupDate(rawEnd);
  if (!parsedEnd) {
    return {
      valid: false,
      code: "END_DATE_INVALID",
      error: "End date is invalid.",
    };
  }

  const rawStart = (startDate ?? "").trim();
  if (!rawStart) {
    return {
      valid: true,
      startDate: null,
      endDate: parsedEnd,
    };
  }

  const parsedStart = parseCleanupDate(rawStart);
  if (!parsedStart) {
    return {
      valid: false,
      code: "START_DATE_INVALID",
      error: "Start date is invalid.",
    };
  }

  if (parsedStart.isAfter(parsedEnd, "day")) {
    return {
      valid: false,
      code: "START_AFTER_END",
      error: "Start date must not be after end date.",
    };
  }

  return {
    valid: true,
    startDate: parsedStart,
    endDate: parsedEnd,
  };
}

function isDateWithinBounds(
  taskDate: string,
  startDate: dayjs.Dayjs | null,
  endDate: dayjs.Dayjs,
): boolean {
  const parsedTaskDate = parseCleanupDate(taskDate);
  if (!parsedTaskDate) {
    return false;
  }

  if (startDate && parsedTaskDate.isBefore(startDate, "day")) {
    return false;
  }

  return !parsedTaskDate.isAfter(endDate, "day");
}

function isBudgetWithinBounds(
  budgetStartDate: string,
  budgetEndDate: string,
  startDate: dayjs.Dayjs | null,
  endDate: dayjs.Dayjs,
): boolean {
  const parsedBudgetStart = parseCleanupDate(budgetStartDate);
  const parsedBudgetEnd = parseCleanupDate(budgetEndDate);
  if (!parsedBudgetStart || !parsedBudgetEnd) {
    return false;
  }

  if (
    parsedBudgetStart.isAfter(endDate, "day") ||
    parsedBudgetEnd.isAfter(endDate, "day")
  ) {
    return false;
  }

  if (
    startDate &&
    (parsedBudgetStart.isBefore(startDate, "day") ||
      parsedBudgetEnd.isBefore(startDate, "day"))
  ) {
    return false;
  }

  return true;
}

/**
 * Checks whether a task date falls within the cleanup bounds (inclusive, day precision).
 */
export function isTaskInCleanupDateRange(
  taskDate: string,
  startDate: string | null | undefined,
  endDate: string,
): boolean {
  const validation = validateBulkDeleteDateRange(startDate, endDate);
  if (!validation.valid) {
    return false;
  }

  return isDateWithinBounds(taskDate, validation.startDate, validation.endDate);
}

/**
 * Checks whether a budget's full timeframe fits within the cleanup bounds (inclusive, day precision).
 */
export function isBudgetInCleanupDateRange(
  budgetStartDate: string,
  budgetEndDate: string,
  startDate: string | null | undefined,
  endDate: string,
): boolean {
  const validation = validateBulkDeleteDateRange(startDate, endDate);
  if (!validation.valid) {
    return false;
  }

  return isBudgetWithinBounds(
    budgetStartDate,
    budgetEndDate,
    validation.startDate,
    validation.endDate,
  );
}

/**
 * Computes which tasks, budgets, and empty projects would be deleted for the given cleanup options.
 */
export function buildBulkDeletePlan(
  tasks: ReadonlyArray<Task>,
  projects: ReadonlyArray<Project>,
  budgets: ReadonlyArray<ProjectBudget>,
  options: BulkDeleteOptions,
): BulkDeletePlan {
  const validation = validateBulkDeleteDateRange(
    options.startDate,
    options.endDate,
  );
  if (!validation.valid) {
    throw new Error(validation.code);
  }

  const removeEmptyProjects = Boolean(options.removeEmptyProjects);
  const ignoredSet = new Set((options.ignoredProjectIds ?? []).map(String));
  const projectMap = new Map(projects.map((p) => [String(p.id), p]));

  const totalCountsByProject = new Map<string, number>();
  const deleteCountsByProject = new Map<string, number>();
  const fallbackNamesByProject = new Map<string, string>();
  const taskIdsToDelete: string[] = [];

  for (const task of tasks) {
    const projectId = String(task.projectId);
    totalCountsByProject.set(
      projectId,
      (totalCountsByProject.get(projectId) ?? 0) + 1,
    );

    if (!fallbackNamesByProject.has(projectId) && task.project) {
      fallbackNamesByProject.set(projectId, task.project);
    }

    if (
      !ignoredSet.has(projectId) &&
      isDateWithinBounds(task.date, validation.startDate, validation.endDate)
    ) {
      taskIdsToDelete.push(task.id);
      deleteCountsByProject.set(
        projectId,
        (deleteCountsByProject.get(projectId) ?? 0) + 1,
      );
    }
  }

  const projectIdsToDelete: string[] = [];
  const projectIdsToDeleteSet = new Set<string>();

  if (removeEmptyProjects) {
    for (const project of projects) {
      const projectId = String(project.id);
      if (ignoredSet.has(projectId)) {
        continue;
      }

      const totalCount = totalCountsByProject.get(projectId) ?? 0;
      const toDeleteCount = deleteCountsByProject.get(projectId) ?? 0;
      const remainingCount = Math.max(0, totalCount - toDeleteCount);

      if (remainingCount === 0) {
        projectIdsToDelete.push(project.id);
        projectIdsToDeleteSet.add(projectId);
      }
    }
  }

  const budgetIdsToDelete: string[] = [];
  const budgetDeleteCountsByProject = new Map<string, number>();

  for (const budget of budgets) {
    const projectId = String(budget.projectId);
    if (ignoredSet.has(projectId)) {
      continue;
    }

    const shouldDelete =
      projectIdsToDeleteSet.has(projectId) ||
      isBudgetWithinBounds(
        budget.startDate,
        budget.endDate,
        validation.startDate,
        validation.endDate,
      );

    if (shouldDelete) {
      budgetIdsToDelete.push(budget.id);
      budgetDeleteCountsByProject.set(
        projectId,
        (budgetDeleteCountsByProject.get(projectId) ?? 0) + 1,
      );
    }
  }

  const affectedProjectIds = new Set<string>([
    ...deleteCountsByProject.keys(),
    ...projectIdsToDeleteSet,
    ...budgetDeleteCountsByProject.keys(),
  ]);

  const affectedProjects: AffectedProjectSummary[] = [];

  for (const projectId of affectedProjectIds) {
    const tasksToDeleteCount = deleteCountsByProject.get(projectId) ?? 0;
    const totalCount = totalCountsByProject.get(projectId) ?? 0;
    const remainingTaskCount = Math.max(0, totalCount - tasksToDeleteCount);
    const budgetsToDeleteCount =
      budgetDeleteCountsByProject.get(projectId) ?? 0;
    const project = projectMap.get(projectId);
    const willDeleteProject = projectIdsToDeleteSet.has(projectId);

    affectedProjects.push({
      projectId: project ? String(project.id) : projectId,
      projectName:
        project?.name ?? fallbackNamesByProject.get(projectId) ?? projectId,
      tasksToDeleteCount,
      remainingTaskCount,
      budgetsToDeleteCount,
      willDeleteProject,
    });
  }

  affectedProjects.sort((a, b) =>
    a.projectName.localeCompare(b.projectName, undefined, {
      sensitivity: "base",
    }),
  );

  return {
    taskIdsToDelete,
    projectIdsToDelete,
    budgetIdsToDelete,
    affectedProjects,
    totalTasksToDelete: taskIdsToDelete.length,
    totalProjectsToDelete: projectIdsToDelete.length,
    totalBudgetsToDelete: budgetIdsToDelete.length,
  };
}
