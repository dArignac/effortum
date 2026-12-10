import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTaskSlice } from "./taskSlice";

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    tasks: {
      toArray: vi.fn(),
      where: vi.fn(),
      add: vi.fn(),
      update: vi.fn(),
      bulkDelete: vi.fn(),
    },
    projects: {
      add: vi.fn(),
      toArray: vi.fn(),
      bulkDelete: vi.fn(),
    },
    budgets: {
      where: vi.fn(),
      toArray: vi.fn(),
      bulkDelete: vi.fn(),
    },
    transaction: vi.fn(),
  },
}));

vi.mock("@/store/db", () => ({
  db: mockDb,
}));

describe("createTaskSlice", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calculates project booked hours from positive durations", async () => {
    const set = vi.fn();
    const get = vi.fn(() => ({ projects: [], tasks: [] }));
    const slice = createTaskSlice(set as never, get as never);

    const equals = vi.fn(() => ({
      toArray: vi.fn().mockResolvedValue([
        {
          id: "t1",
          date: "2026-09-08",
          timeStart: "09:00",
          timeEnd: "10:30",
          projectId: "p1",
        },
        {
          id: "t2",
          date: "2026-09-08",
          timeStart: "11:00",
          timeEnd: "11:30",
          projectId: "p1",
        },
        {
          id: "t3",
          date: "2026-09-08",
          timeStart: "13:00",
          timeEnd: "12:00",
          projectId: "p1",
        },
      ]),
    }));
    mockDb.tasks.where.mockReturnValue({ equals });

    await expect(slice.getProjectBookedTimeHours("p1")).resolves.toBe(2);
    expect(mockDb.tasks.where).toHaveBeenCalledWith("projectId");
    expect(equals).toHaveBeenCalledWith("p1");
  });

  it("addTask creates missing project and persists normalized task", async () => {
    const set = vi.fn();
    const state = {
      projects: [],
      tasks: [],
    };
    const get = vi.fn(() => state);
    const slice = createTaskSlice(set as never, get as never);

    mockDb.tasks.toArray.mockResolvedValue([{ id: "t1" }]);

    await slice.addTask({
      id: "t1",
      date: "2026-09-08",
      timeStart: "09:00",
      projectName: "  Alpha  ",
      comment: "Work",
    });

    expect(mockDb.projects.add).toHaveBeenCalledTimes(1);
    expect(mockDb.tasks.add).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "t1",
        date: "2026-09-08",
        timeStart: "09:00",
        project: "Alpha",
        comment: "Work",
        timeEnd: "",
      }),
    );
    expect(set).toHaveBeenCalledWith({ tasks: [{ id: "t1" }] });
  });

  it("updateTask no-ops when task is missing", async () => {
    const set = vi.fn();
    const get = vi.fn(() => ({ projects: [], tasks: [] }));
    const slice = createTaskSlice(set as never, get as never);

    const errorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await slice.updateTask("missing", { comment: "x" });

    expect(mockDb.tasks.update).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("updateTask applies provided fields and refreshes tasks", async () => {
    const set = vi.fn();
    const state = {
      projects: [{ id: "p1", name: "Alpha" }],
      tasks: [
        {
          id: "t1",
          date: "2026-09-08",
          timeStart: "09:00",
          timeEnd: "10:00",
          projectId: "p1",
          project: "Alpha",
          comment: "A",
        },
      ],
    };
    const get = vi.fn(() => state);
    const slice = createTaskSlice(set as never, get as never);

    mockDb.tasks.toArray.mockResolvedValue([{ id: "t1", comment: "Updated" }]);

    await slice.updateTask("t1", {
      projectName: "Alpha",
      comment: "Updated",
      timeEnd: "11:00",
    });

    expect(mockDb.tasks.update).toHaveBeenCalledWith(
      "t1",
      expect.objectContaining({
        projectId: "p1",
        project: "Alpha",
        comment: "Updated",
        timeEnd: "11:00",
      }),
    );
    expect(set).toHaveBeenCalledWith({
      tasks: [{ id: "t1", comment: "Updated" }],
    });
  });

  it("addTask rejects adding an active task when an active task is already running", async () => {
    const set = vi.fn();
    const state = {
      projects: [{ id: "p1", name: "Alpha" }],
      tasks: [
        {
          id: "t1",
          date: "2026-09-08",
          timeStart: "09:00",
          timeEnd: "",
          projectId: "p1",
          project: "Alpha",
          comment: "Existing running task",
        },
      ],
    };
    const get = vi.fn(() => state);
    const slice = createTaskSlice(set as never, get as never);

    await expect(
      slice.addTask({
        id: "t2",
        date: "2026-09-09",
        timeStart: "10:00",
        projectName: "Alpha",
        comment: "Second running task",
      }),
    ).rejects.toThrow("Only one active task is allowed");

    expect(mockDb.tasks.add).not.toHaveBeenCalled();
  });

  it("addTask allows adding a completed task when an active task is running", async () => {
    const set = vi.fn();
    const state = {
      projects: [{ id: "p1", name: "Alpha" }],
      tasks: [
        {
          id: "t1",
          date: "2026-09-08",
          timeStart: "09:00",
          timeEnd: "",
          projectId: "p1",
          project: "Alpha",
          comment: "Existing running task",
        },
      ],
    };
    const get = vi.fn(() => state);
    const slice = createTaskSlice(set as never, get as never);

    mockDb.tasks.toArray.mockResolvedValue([
      state.tasks[0],
      { id: "t2", timeEnd: "11:00" },
    ]);

    await slice.addTask({
      id: "t2",
      date: "2026-09-09",
      timeStart: "10:00",
      timeEnd: "11:00",
      projectName: "Alpha",
      comment: "Completed task",
    });

    expect(mockDb.tasks.add).toHaveBeenCalledTimes(1);
  });

  it("updateTask rejects clearing timeEnd when another active task is already running", async () => {
    const set = vi.fn();
    const state = {
      projects: [{ id: "p1", name: "Alpha" }],
      tasks: [
        {
          id: "t1",
          date: "2026-09-08",
          timeStart: "09:00",
          timeEnd: "",
          projectId: "p1",
          project: "Alpha",
          comment: "Running task",
        },
        {
          id: "t2",
          date: "2026-09-08",
          timeStart: "10:00",
          timeEnd: "11:00",
          projectId: "p1",
          project: "Alpha",
          comment: "Completed task",
        },
      ],
    };
    const get = vi.fn(() => state);
    const slice = createTaskSlice(set as never, get as never);

    await expect(
      slice.updateTask("t2", {
        timeEnd: "",
      }),
    ).rejects.toThrow("Only one active task is allowed");

    expect(mockDb.tasks.update).not.toHaveBeenCalled();
  });

  it("getRecentProjectNames sorts store projects by full IndexedDB task history even when state.tasks is empty", async () => {
    const set = vi.fn();
    const state = {
      projects: [
        { id: "p1", name: "Alpha" },
        { id: "p2", name: "Beta" },
        { id: "p3", name: "Gamma" },
        { id: "p4", name: "Delta" },
      ],
      tasks: [],
    };
    const get = vi.fn(() => state);
    const slice = createTaskSlice(set as never, get as never);

    mockDb.tasks.toArray.mockResolvedValue([
      {
        id: "t1",
        date: "2026-08-10",
        timeStart: "09:00",
        timeEnd: "10:00",
        projectId: "p1",
      },
      {
        id: "t2",
        date: "2026-09-20",
        timeStart: "14:00",
        timeEnd: "15:00",
        projectId: "p3",
      },
    ]);

    await expect(slice.getRecentProjectNames()).resolves.toEqual([
      "Gamma",
      "Alpha",
      "Beta",
      "Delta",
    ]);
    expect(mockDb.tasks.toArray).toHaveBeenCalledTimes(1);
  });

  it("getRecentTaskCommentsForProject queries tasks by projectId and orders comments by last used", async () => {
    const set = vi.fn();
    const get = vi.fn(() => ({ projects: [], tasks: [] }));
    const slice = createTaskSlice(set as never, get as never);

    const equals = vi.fn(() => ({
      toArray: vi.fn().mockResolvedValue([
        {
          id: "t1",
          date: "2026-09-01",
          timeStart: "09:00",
          timeEnd: "10:00",
          projectId: "p1",
          comment: "Initial setup",
        },
        {
          id: "t2",
          date: "2026-09-05",
          timeStart: "11:00",
          timeEnd: "12:00",
          projectId: "p1",
          comment: "  Bug triage  ",
        },
        {
          id: "t3",
          date: "2026-09-06",
          timeStart: "08:30",
          timeEnd: "09:00",
          projectId: "p1",
          comment: "Initial setup",
        },
      ]),
    }));
    mockDb.tasks.where.mockReturnValue({ equals });

    await expect(slice.getRecentTaskCommentsForProject("p1")).resolves.toEqual([
      "Initial setup",
      "Bug triage",
    ]);
    expect(mockDb.tasks.where).toHaveBeenCalledWith("projectId");
    expect(equals).toHaveBeenCalledWith("p1");
  });

  it("getRecentTaskCommentsForProject returns empty array when projectId is empty", async () => {
    const set = vi.fn();
    const get = vi.fn(() => ({ projects: [], tasks: [] }));
    const slice = createTaskSlice(set as never, get as never);

    await expect(slice.getRecentTaskCommentsForProject("")).resolves.toEqual(
      [],
    );
    expect(mockDb.tasks.where).not.toHaveBeenCalled();
  });

  it("previewDeleteTasksByDateRange validates date range before querying IndexedDB", async () => {
    const set = vi.fn();
    const get = vi.fn(() => ({ projects: [], tasks: [] }));
    const slice = createTaskSlice(set as never, get as never);

    await expect(
      slice.previewDeleteTasksByDateRange({
        startDate: "2026-02-01",
        endDate: "2026-01-01",
      }),
    ).rejects.toThrow("START_AFTER_END");

    expect(mockDb.tasks.toArray).not.toHaveBeenCalled();
    expect(mockDb.projects.toArray).not.toHaveBeenCalled();
    expect(mockDb.budgets.toArray).not.toHaveBeenCalled();
  });

  it("previewDeleteTasksByDateRange queries full IndexedDB history and computes plan including budgets", async () => {
    const set = vi.fn();
    const get = vi.fn(() => ({ projects: [], tasks: [] }));
    const slice = createTaskSlice(set as never, get as never);

    mockDb.tasks.toArray.mockResolvedValue([
      {
        id: "t1",
        date: "2026-01-10",
        timeStart: "09:00",
        timeEnd: "10:00",
        projectId: "p1",
        project: "Alpha",
      },
      {
        id: "t2",
        date: "2026-01-12",
        timeStart: "09:00",
        timeEnd: "10:00",
        projectId: "p2",
        project: "Beta",
      },
    ]);
    mockDb.projects.toArray.mockResolvedValue([
      { id: "p1", name: "Alpha" },
      { id: "p2", name: "Beta" },
    ]);
    mockDb.budgets.toArray.mockResolvedValue([
      {
        id: "b1",
        projectId: "p1",
        startDate: "2026-01-01",
        endDate: "2026-02-15",
        purpose: "Overlapping on empty project",
        hours: 10,
      },
      {
        id: "b2",
        projectId: "p2",
        startDate: "2026-01-01",
        endDate: "2026-01-15",
        purpose: "Ignored project budget",
        hours: 10,
      },
    ]);

    const plan = await slice.previewDeleteTasksByDateRange({
      startDate: null,
      endDate: "2026-01-31",
      removeEmptyProjects: true,
      ignoredProjectIds: ["p2"],
    });

    expect(plan).toEqual({
      taskIdsToDelete: ["t1"],
      projectIdsToDelete: ["p1"],
      budgetIdsToDelete: ["b1"],
      affectedProjects: [
        {
          projectId: "p1",
          projectName: "Alpha",
          tasksToDeleteCount: 1,
          remainingTaskCount: 0,
          budgetsToDeleteCount: 1,
          willDeleteProject: true,
        },
      ],
      totalTasksToDelete: 1,
      totalProjectsToDelete: 1,
      totalBudgetsToDelete: 1,
    });
  });

  it("deleteTasksByDateRange deletes tasks, empty projects, and matching budgets in a transaction and refreshes state", async () => {
    const set = vi.fn();
    const get = vi.fn(() => ({ projects: [], tasks: [], budgets: [] }));
    const slice = createTaskSlice(set as never, get as never);

    mockDb.transaction.mockImplementation(async (...args: unknown[]) => {
      const fn = args[args.length - 1] as () => Promise<void>;
      return fn();
    });

    const initialTasks = [
      {
        id: "t1",
        date: "2026-01-10",
        timeStart: "09:00",
        timeEnd: "10:00",
        projectId: "p1",
        project: "Alpha",
      },
      {
        id: "t2",
        date: "2026-02-10",
        timeStart: "09:00",
        timeEnd: "10:00",
        projectId: "p2",
        project: "Beta",
      },
      {
        id: "t3",
        date: "2026-01-15",
        timeStart: "09:00",
        timeEnd: "10:00",
        projectId: "p3",
        project: "Ignored",
      },
    ];
    const initialProjects = [
      { id: "p1", name: "Alpha" },
      { id: "p2", name: "Beta" },
      { id: "p3", name: "Ignored" },
    ];
    const initialBudgets = [
      {
        id: "b1-empty-project",
        projectId: "p1",
        startDate: "2026-01-20",
        endDate: "2026-02-20",
        purpose: "Overlap deleted with project",
        hours: 20,
      },
      {
        id: "b2-inside",
        projectId: "p2",
        startDate: "2026-01-05",
        endDate: "2026-01-25",
        purpose: "Fully inside range",
        hours: 15,
      },
      {
        id: "b3-overlap",
        projectId: "p2",
        startDate: "2026-01-20",
        endDate: "2026-02-15",
        purpose: "Partially overlapping kept",
        hours: 25,
      },
      {
        id: "b4-ignored",
        projectId: "p3",
        startDate: "2026-01-01",
        endDate: "2026-01-31",
        purpose: "Ignored project budget kept",
        hours: 30,
      },
    ];
    const remainingTasks = [initialTasks[1], initialTasks[2]];
    const remainingProjects = [initialProjects[1], initialProjects[2]];
    const remainingBudgets = [initialBudgets[2], initialBudgets[3]];

    mockDb.tasks.toArray
      .mockResolvedValueOnce(initialTasks)
      .mockResolvedValueOnce(remainingTasks);
    mockDb.projects.toArray
      .mockResolvedValueOnce(initialProjects)
      .mockResolvedValueOnce(remainingProjects);
    mockDb.budgets.toArray
      .mockResolvedValueOnce(initialBudgets)
      .mockResolvedValueOnce(remainingBudgets);

    const plan = await slice.deleteTasksByDateRange({
      startDate: "2026-01-01",
      endDate: "2026-01-31",
      removeEmptyProjects: true,
      ignoredProjectIds: ["p3"],
    });

    expect(mockDb.transaction).toHaveBeenCalledWith(
      "rw",
      mockDb.tasks,
      mockDb.projects,
      mockDb.budgets,
      expect.any(Function),
    );
    expect(mockDb.tasks.bulkDelete).toHaveBeenCalledWith(["t1"]);
    expect(mockDb.budgets.bulkDelete).toHaveBeenCalledWith([
      "b1-empty-project",
      "b2-inside",
    ]);
    expect(mockDb.projects.bulkDelete).toHaveBeenCalledWith(["p1"]);
    expect(set).toHaveBeenCalledWith({
      tasks: remainingTasks,
      projects: remainingProjects,
      budgets: remainingBudgets,
    });
    expect(plan.totalTasksToDelete).toBe(1);
    expect(plan.totalBudgetsToDelete).toBe(2);
    expect(plan.totalProjectsToDelete).toBe(1);
  });

  it("deleteTasksByDateRange keeps projects when removeEmptyProjects is false and skips writes when nothing matches", async () => {
    const set = vi.fn();
    const get = vi.fn(() => ({ projects: [], tasks: [], budgets: [] }));
    const slice = createTaskSlice(set as never, get as never);

    mockDb.transaction.mockImplementation(async (...args: unknown[]) => {
      const fn = args[args.length - 1] as () => Promise<void>;
      return fn();
    });

    mockDb.tasks.toArray.mockResolvedValue([
      {
        id: "t1",
        date: "2026-03-01",
        timeStart: "09:00",
        timeEnd: "10:00",
        projectId: "p1",
        project: "Alpha",
      },
    ]);
    mockDb.projects.toArray.mockResolvedValue([{ id: "p1", name: "Alpha" }]);
    mockDb.budgets.toArray.mockResolvedValue([
      {
        id: "b1",
        projectId: "p1",
        startDate: "2026-01-15",
        endDate: "2026-02-15",
        purpose: "Partially overlapping",
        hours: 10,
      },
    ]);

    const emptyPlan = await slice.deleteTasksByDateRange({
      endDate: "2026-01-31",
      removeEmptyProjects: false,
    });

    expect(emptyPlan.totalTasksToDelete).toBe(0);
    expect(emptyPlan.totalBudgetsToDelete).toBe(0);
    expect(mockDb.tasks.bulkDelete).not.toHaveBeenCalled();
    expect(mockDb.projects.bulkDelete).not.toHaveBeenCalled();
    expect(mockDb.budgets.bulkDelete).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
  });
});
