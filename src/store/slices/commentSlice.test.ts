import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCommentSlice } from "./commentSlice";

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    tasks: {
      where: vi.fn(),
      toArray: vi.fn(),
      update: vi.fn(),
    },
    transaction: vi.fn(),
  },
}));

vi.mock("@/store/db", () => ({
  db: mockDb,
}));

describe("createCommentSlice", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("getCommentsForProject returns distinct sorted non-empty comments", () => {
    const set = vi.fn();
    const get = vi.fn(() => ({
      tasks: [
        { projectId: "p1", comment: "  Beta " },
        { projectId: "p1", comment: "alpha" },
        { projectId: "p1", comment: "" },
        { projectId: "p1", comment: "Alpha" },
        { projectId: "p2", comment: "zeta" },
      ],
    }));

    const slice = createCommentSlice(set as never, get as never);

    expect(slice.getCommentsForProject("p1")).toEqual([
      "alpha",
      "Alpha",
      "Beta",
    ]);
  });

  it("getUniqueTaskCommentsForProject reads from db and deduplicates", async () => {
    const set = vi.fn();
    const get = vi.fn(() => ({ tasks: [] }));

    const equals = vi.fn(() => ({
      toArray: vi
        .fn()
        .mockResolvedValue([
          { comment: "A" },
          { comment: " A " },
          { comment: "b" },
          { comment: "" },
        ]),
    }));
    mockDb.tasks.where.mockReturnValue({ equals });

    const slice = createCommentSlice(set as never, get as never);

    await expect(slice.getUniqueTaskCommentsForProject("p1")).resolves.toEqual([
      "A",
      "b",
    ]);
  });

  it("getTaskCommentCountsForProject returns per-comment counts", async () => {
    const set = vi.fn();
    const get = vi.fn(() => ({ tasks: [] }));

    const equals = vi.fn(() => ({
      toArray: vi
        .fn()
        .mockResolvedValue([
          { comment: "X" },
          { comment: "X" },
          { comment: " Y " },
          { comment: "" },
        ]),
    }));
    mockDb.tasks.where.mockReturnValue({ equals });

    const slice = createCommentSlice(set as never, get as never);

    await expect(slice.getTaskCommentCountsForProject("p1")).resolves.toEqual({
      X: 2,
      Y: 1,
    });
  });

  it("getTaskCommentCountsForProject and getTaskCommentHoursForProject handle Object.prototype key names safely", async () => {
    const set = vi.fn();
    const get = vi.fn(() => ({ tasks: [] }));

    const equals = vi.fn(() => ({
      toArray: vi.fn().mockResolvedValue([
        {
          id: "t1",
          date: "2026-09-08",
          timeStart: "09:00",
          timeEnd: "10:00",
          comment: "constructor",
        },
        {
          id: "t2",
          date: "2026-09-08",
          timeStart: "10:00",
          timeEnd: "10:30",
          comment: "toString",
        },
        {
          id: "t3",
          date: "2026-09-08",
          timeStart: "10:30",
          timeEnd: "",
          comment: "__proto__",
        },
      ]),
    }));
    mockDb.tasks.where.mockReturnValue({ equals });

    const slice = createCommentSlice(set as never, get as never);

    const counts = await slice.getTaskCommentCountsForProject("p1");
    expect(Object.getPrototypeOf(counts)).toBeNull();
    expect(counts["constructor"]).toBe(1);
    expect(counts["toString"]).toBe(1);
    expect(counts["__proto__"]).toBe(1);

    const hours = await slice.getTaskCommentHoursForProject("p1");
    expect(Object.getPrototypeOf(hours)).toBeNull();
    expect(hours["constructor"]).toBe(1);
    expect(hours["toString"]).toBe(0.5);
    expect(hours["__proto__"]).toBeUndefined();
  });

  it("renameTaskCommentForProject rejects conflicts", async () => {
    const set = vi.fn();
    const get = vi.fn(() => ({ tasks: [] }));
    const equals = vi.fn(() => ({
      toArray: vi.fn().mockResolvedValue([
        { id: "t1", comment: "Old" },
        { id: "t2", comment: "New" },
      ]),
    }));
    mockDb.tasks.where.mockReturnValue({ equals });

    const slice = createCommentSlice(set as never, get as never);

    await expect(
      slice.renameTaskCommentForProject("p1", "Old", "New"),
    ).rejects.toThrow("COMMENT_ALREADY_EXISTS");
  });

  it("renameTaskCommentForProject updates matching tasks and refreshes state", async () => {
    const set = vi.fn();
    const get = vi.fn(() => ({ tasks: [] }));

    const tasksForProject = [
      { id: "t1", comment: "Old" },
      { id: "t2", comment: "Keep" },
      { id: "t3", comment: " Old " },
    ];

    const equals = vi.fn(() => ({
      toArray: vi.fn().mockResolvedValue(tasksForProject),
    }));
    mockDb.tasks.where.mockReturnValue({ equals });
    mockDb.transaction.mockImplementation(
      async (_mode: string, _tasks: unknown, fn: () => Promise<void>) => fn(),
    );
    mockDb.tasks.toArray.mockResolvedValue([{ id: "t1", comment: "New" }]);

    const slice = createCommentSlice(set as never, get as never);

    await slice.renameTaskCommentForProject("p1", "Old", "New");

    expect(mockDb.tasks.update).toHaveBeenCalledTimes(2);
    expect(mockDb.tasks.update).toHaveBeenCalledWith("t1", { comment: "New" });
    expect(mockDb.tasks.update).toHaveBeenCalledWith("t3", { comment: "New" });
    expect(set).toHaveBeenCalledWith({ tasks: [{ id: "t1", comment: "New" }] });
  });

  it("getTaskCommentHoursForProject calculates per-comment booked hours from positive durations", async () => {
    const set = vi.fn();
    const get = vi.fn(() => ({ tasks: [] }));

    const equals = vi.fn(() => ({
      toArray: vi.fn().mockResolvedValue([
        {
          id: "t1",
          date: "2026-09-08",
          timeStart: "09:00",
          timeEnd: "10:30",
          comment: "meeting",
        },
        {
          id: "t2",
          date: "2026-09-08",
          timeStart: "11:00",
          timeEnd: "11:30",
          comment: " meeting ",
        },
        {
          id: "t3",
          date: "2026-09-08",
          timeStart: "13:00",
          timeEnd: "12:00",
          comment: "meeting",
        },
        {
          id: "t4",
          date: "2026-09-08",
          timeStart: "14:00",
          timeEnd: "15:15",
          comment: "review",
        },
        {
          id: "t5",
          date: "2026-09-08",
          timeStart: "16:00",
          timeEnd: "",
          comment: "review",
        },
        {
          id: "t6",
          date: "2026-09-08",
          timeStart: "09:00",
          timeEnd: "10:00",
          comment: "   ",
        },
      ]),
    }));
    mockDb.tasks.where.mockReturnValue({ equals });

    const slice = createCommentSlice(set as never, get as never);

    await expect(slice.getTaskCommentHoursForProject("p1")).resolves.toEqual({
      meeting: 2,
      review: 1.25,
    });
  });

  it("getTaskCommentHoursForProject calculates hours across multiple dates without filters", async () => {
    const set = vi.fn();
    const get = vi.fn(() => ({ tasks: [] }));

    const equals = vi.fn(() => ({
      toArray: vi.fn().mockResolvedValue([
        {
          id: "t1",
          date: "2026-09-01",
          timeStart: "09:00",
          timeEnd: "11:00",
          comment: "feature",
        },
        {
          id: "t2",
          date: "2026-09-09",
          timeStart: "13:00",
          timeEnd: "14:30",
          comment: "feature",
        },
      ]),
    }));
    mockDb.tasks.where.mockReturnValue({ equals });

    const slice = createCommentSlice(set as never, get as never);

    await expect(slice.getTaskCommentHoursForProject("p1")).resolves.toEqual({
      feature: 3.5,
    });
  });

  describe("moveTaskCommentToProject", () => {
    const projects = [
      { id: "p1", name: "Project One" },
      { id: "p2", name: "Project Two" },
    ];

    it("rejects blank comments", async () => {
      const set = vi.fn();
      const get = vi.fn(() => ({ projects, tasks: [] }));
      const slice = createCommentSlice(set as never, get as never);

      await expect(
        slice.moveTaskCommentToProject("p1", "p2", "   "),
      ).rejects.toThrow("COMMENT_REQUIRED");
    });

    it("rejects empty targetProjectId", async () => {
      const set = vi.fn();
      const get = vi.fn(() => ({ projects, tasks: [] }));
      const slice = createCommentSlice(set as never, get as never);

      await expect(
        slice.moveTaskCommentToProject("p1", "", "task-a"),
      ).rejects.toThrow("TARGET_PROJECT_REQUIRED");
    });

    it("rejects moving to the same project", async () => {
      const set = vi.fn();
      const get = vi.fn(() => ({ projects, tasks: [] }));
      const slice = createCommentSlice(set as never, get as never);

      await expect(
        slice.moveTaskCommentToProject("p1", "p1", "task-a"),
      ).rejects.toThrow("CANNOT_MOVE_TO_SAME_PROJECT");
    });

    it("rejects when source project does not exist", async () => {
      const set = vi.fn();
      const get = vi.fn(() => ({ projects, tasks: [] }));
      const slice = createCommentSlice(set as never, get as never);

      await expect(
        slice.moveTaskCommentToProject("missing", "p2", "task-a"),
      ).rejects.toThrow("SOURCE_PROJECT_NOT_FOUND");
    });

    it("rejects when target project does not exist", async () => {
      const set = vi.fn();
      const get = vi.fn(() => ({ projects, tasks: [] }));
      const slice = createCommentSlice(set as never, get as never);

      await expect(
        slice.moveTaskCommentToProject("p1", "missing", "task-a"),
      ).rejects.toThrow("TARGET_PROJECT_NOT_FOUND");
    });

    it("rejects when target project already has a matching trimmed comment", async () => {
      const set = vi.fn();
      const get = vi.fn(() => ({ projects, tasks: [] }));

      const equals = vi.fn(() => ({
        toArray: vi
          .fn()
          .mockResolvedValue([{ id: "t-target", comment: " task-a " }]),
      }));
      mockDb.tasks.where.mockReturnValue({ equals });

      const slice = createCommentSlice(set as never, get as never);

      await expect(
        slice.moveTaskCommentToProject("p1", "p2", "task-a"),
      ).rejects.toThrow("TASK_ALREADY_EXISTS_IN_TARGET");

      expect(mockDb.transaction).not.toHaveBeenCalled();
      expect(mockDb.tasks.update).not.toHaveBeenCalled();
    });

    it("moves all matching task instances updating only projectId and project and refreshes state", async () => {
      const set = vi.fn();
      const get = vi.fn(() => ({ projects, tasks: [] }));

      const targetTasks: Array<{ id: string; comment: string }> = [
        { id: "t-other", comment: "other-task" },
      ];
      const sourceTasks = [
        {
          id: "t1",
          date: "2026-09-01",
          timeStart: "09:00",
          timeEnd: "10:00",
          projectId: "p1",
          project: "Project One",
          comment: "task-a",
        },
        {
          id: "t2",
          date: "2026-09-02",
          timeStart: "11:00",
          timeEnd: "12:30",
          projectId: "p1",
          project: "Project One",
          comment: " task-a ",
        },
        {
          id: "t3",
          date: "2026-09-02",
          timeStart: "14:00",
          timeEnd: "15:00",
          projectId: "p1",
          project: "Project One",
          comment: "keep-me",
        },
      ];

      mockDb.tasks.where.mockImplementation(() => ({
        equals: vi.fn((projectId: string) => ({
          toArray: vi
            .fn()
            .mockResolvedValue(projectId === "p2" ? targetTasks : sourceTasks),
        })),
      }));

      mockDb.transaction.mockImplementation(
        async (_mode: string, _tasks: unknown, fn: () => Promise<void>) => fn(),
      );

      const refreshedTasks = [
        { ...sourceTasks[0], projectId: "p2", project: "Project Two" },
        { ...sourceTasks[1], projectId: "p2", project: "Project Two" },
        sourceTasks[2],
        ...targetTasks,
      ];
      mockDb.tasks.toArray.mockResolvedValue(refreshedTasks);

      const slice = createCommentSlice(set as never, get as never);

      await slice.moveTaskCommentToProject("p1", "p2", "task-a");

      expect(mockDb.transaction).toHaveBeenCalledTimes(1);
      expect(mockDb.tasks.update).toHaveBeenCalledTimes(2);
      expect(mockDb.tasks.update).toHaveBeenNthCalledWith(1, "t1", {
        projectId: "p2",
        project: "Project Two",
      });
      expect(mockDb.tasks.update).toHaveBeenNthCalledWith(2, "t2", {
        projectId: "p2",
        project: "Project Two",
      });
      expect(set).toHaveBeenCalledWith({ tasks: refreshedTasks });
    });
  });
});
