import { db } from "@/store/db";
import { StoreGet, StoreSet } from "@/store/types";
import dayjs from "dayjs";

function extractUniqueSortedComments(
  tasks: ReadonlyArray<{ comment?: string }>,
): string[] {
  const comments = new Set<string>();
  for (const task of tasks) {
    const trimmed = (task.comment ?? "").trim();
    if (trimmed.length > 0) {
      comments.add(trimmed);
    }
  }
  return Array.from(comments).sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: "base" }),
  );
}

function mapToNullProtoRecord<T>(
  map: ReadonlyMap<string, T>,
): Record<string, T> {
  const result = Object.create(null) as Record<string, T>;
  for (const [key, value] of map) {
    result[key] = value;
  }
  return result;
}

export const createCommentSlice = (set: StoreSet, get: StoreGet) => ({
  /**
   * Returns distinct, non-empty task comments for a project to feed autocomplete.
   */
  getCommentsForProject: (projectId: string) => {
    const projectTasks = get().tasks.filter(
      (task) => task.projectId === projectId,
    );
    return extractUniqueSortedComments(projectTasks);
  },

  /**
   * Returns distinct, non-empty comments for all tasks of a project from IndexedDB.
   */
  getUniqueTaskCommentsForProject: async (projectId: string) => {
    const tasks = await db.tasks.where("projectId").equals(projectId).toArray();
    return extractUniqueSortedComments(tasks);
  },

  /**
   * Returns the number of tasks per distinct, non-empty comment for one project.
   */
  getTaskCommentCountsForProject: async (projectId: string) => {
    const tasks = await db.tasks.where("projectId").equals(projectId).toArray();

    const counts = new Map<string, number>();
    for (const task of tasks) {
      const comment = (task.comment ?? "").trim();
      if (comment) {
        counts.set(comment, (counts.get(comment) ?? 0) + 1);
      }
    }
    return mapToNullProtoRecord(counts);
  },

  /**
   * Calculates the total booked time in hours per distinct task comment for a project.
   */
  getTaskCommentHoursForProject: async (projectId: string) => {
    const tasks = await db.tasks.where("projectId").equals(projectId).toArray();

    const secondsByComment = new Map<string, number>();
    for (const task of tasks) {
      const comment = (task.comment ?? "").trim();
      if (!comment || !task.timeEnd) {
        continue;
      }

      const startTime = dayjs(`${task.date}T${task.timeStart}`);
      const endTime = dayjs(`${task.date}T${task.timeEnd}`);
      const diffInSeconds = endTime.diff(startTime, "second");

      if (diffInSeconds > 0) {
        secondsByComment.set(
          comment,
          (secondsByComment.get(comment) ?? 0) + diffInSeconds,
        );
      }
    }

    const hoursByComment = new Map<string, number>();
    for (const [comment, totalSeconds] of secondsByComment) {
      hoursByComment.set(comment, totalSeconds / 3600);
    }

    return mapToNullProtoRecord(hoursByComment);
  },

  /**
   * Renames a project-scoped task comment and updates all matching tasks.
   */
  renameTaskCommentForProject: async (
    projectId: string,
    oldComment: string,
    newComment: string,
  ) => {
    const normalizedOldComment = oldComment.trim();
    const normalizedNewComment = newComment.trim();

    if (!normalizedNewComment) {
      throw new Error("COMMENT_REQUIRED");
    }

    if (normalizedOldComment === normalizedNewComment) {
      return;
    }

    const tasksForProject = await db.tasks
      .where("projectId")
      .equals(projectId)
      .toArray();

    const hasConflict = tasksForProject.some((task) => {
      const comment = (task.comment ?? "").trim();
      return (
        comment === normalizedNewComment && comment !== normalizedOldComment
      );
    });

    if (hasConflict) {
      throw new Error("COMMENT_ALREADY_EXISTS");
    }

    await db.transaction("rw", db.tasks, async () => {
      const tasksToRename = tasksForProject.filter(
        (task) => (task.comment ?? "").trim() === normalizedOldComment,
      );

      for (const task of tasksToRename) {
        await db.tasks.update(task.id, { comment: normalizedNewComment });
      }
    });

    const tasks = await db.tasks.toArray();
    set({ tasks });
  },

  /**
   * Moves all tasks matching a trimmed comment from a source project to an existing target project.
   */
  moveTaskCommentToProject: async (
    sourceProjectId: string,
    targetProjectId: string,
    comment: string,
  ) => {
    const normalizedComment = comment.trim();
    if (!normalizedComment) {
      throw new Error("COMMENT_REQUIRED");
    }

    if (!targetProjectId) {
      throw new Error("TARGET_PROJECT_REQUIRED");
    }

    if (sourceProjectId === targetProjectId) {
      throw new Error("CANNOT_MOVE_TO_SAME_PROJECT");
    }

    const projects = get().projects;
    const sourceProject = projects.find((p) => p.id === sourceProjectId);
    if (!sourceProject) {
      throw new Error("SOURCE_PROJECT_NOT_FOUND");
    }

    const targetProject = projects.find((p) => p.id === targetProjectId);
    if (!targetProject) {
      throw new Error("TARGET_PROJECT_NOT_FOUND");
    }

    const targetTasks = await db.tasks
      .where("projectId")
      .equals(targetProjectId)
      .toArray();

    const hasConflict = targetTasks.some(
      (task) => (task.comment ?? "").trim() === normalizedComment,
    );
    if (hasConflict) {
      throw new Error("TASK_ALREADY_EXISTS_IN_TARGET");
    }

    const sourceTasks = await db.tasks
      .where("projectId")
      .equals(sourceProjectId)
      .toArray();

    const tasksToMove = sourceTasks.filter(
      (task) => (task.comment ?? "").trim() === normalizedComment,
    );

    await db.transaction("rw", db.tasks, async () => {
      for (const task of tasksToMove) {
        await db.tasks.update(task.id, {
          projectId: targetProject.id,
          project: targetProject.name,
        });
      }
    });

    const tasks = await db.tasks.toArray();
    set({ tasks });
  },
});
