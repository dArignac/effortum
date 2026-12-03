import { Project } from "@/models/Project";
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
  willDeleteProject: boolean;
};

export type BulkDeletePlan = {
  taskIdsToDelete: string[];
  projectIdsToDelete: string[];
  affectedProjects: AffectedProjectSummary[];
  totalTasksToDelete: number;
  totalProjectsToDelete: number;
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
 * Computes which tasks and empty projects would be deleted for the given cleanup options.
 */
export function buildBulkDeletePlan(
  tasks: ReadonlyArray<Task>,
  projects: ReadonlyArray<Project>,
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
  const ignoredSet = new Set(options.ignoredProjectIds ?? []);
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  const totalCountsByProject = new Map<string, number>();
  const deleteCountsByProject = new Map<string, number>();
  const fallbackNamesByProject = new Map<string, string>();
  const taskIdsToDelete: string[] = [];

  for (const task of tasks) {
    const projectId = task.projectId;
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

  const affectedProjects: AffectedProjectSummary[] = [];
  const projectIdsToDelete: string[] = [];

  for (const [projectId, tasksToDeleteCount] of deleteCountsByProject) {
    const totalCount = totalCountsByProject.get(projectId) ?? 0;
    const remainingTaskCount = Math.max(0, totalCount - tasksToDeleteCount);
    const project = projectMap.get(projectId);
    const willDeleteProject = Boolean(
      removeEmptyProjects && project && remainingTaskCount === 0,
    );

    if (willDeleteProject) {
      projectIdsToDelete.push(projectId);
    }

    affectedProjects.push({
      projectId,
      projectName:
        project?.name ?? fallbackNamesByProject.get(projectId) ?? projectId,
      tasksToDeleteCount,
      remainingTaskCount,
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
    affectedProjects,
    totalTasksToDelete: taskIdsToDelete.length,
    totalProjectsToDelete: projectIdsToDelete.length,
  };
}
