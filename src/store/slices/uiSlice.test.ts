import { Task } from "../../models/Task";
import { LazyDataLoader } from "../../services/lazyDataLoader";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createUiSlice } from "./uiSlice";

vi.mock("../../services/lazyDataLoader", () => ({
  LazyDataLoader: {
    loadTasksForDateRange: vi.fn(),
  },
}));

function createTestStore(initialTasks: Task[] = []) {
  const state: {
    selectedDateRange: [string | null, string | null];
    endTimeOfLastStoppedTask: string | null;
    isDataLoading: boolean;
    tasks: Task[];
  } = {
    selectedDateRange: [null, null],
    endTimeOfLastStoppedTask: null,
    isDataLoading: false,
    tasks: initialTasks,
  };

  const set = vi.fn((partial: Record<string, unknown>) => {
    Object.assign(state, partial);
  });
  const get = vi.fn(() => state);
  const slice = createUiSlice(set as never, get as never);

  return { state, set, get, slice };
}

describe("createUiSlice", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("initializes default UI state", () => {
    const set = vi.fn();
    const get = vi.fn(() => ({}));

    const slice = createUiSlice(set as never, get as never);

    expect(slice.selectedDateRange).toEqual([null, null]);
    expect(slice.endTimeOfLastStoppedTask).toBeNull();
    expect(slice.isDataLoading).toBe(false);
  });

  it("updates selected date range", () => {
    const set = vi.fn();
    const get = vi.fn(() => ({}));

    const slice = createUiSlice(set as never, get as never);
    slice.setSelectedDateRange(["2026-09-01", "2026-09-08"]);

    expect(set).toHaveBeenCalledWith({
      selectedDateRange: ["2026-09-01", "2026-09-08"],
    });
  });

  it("updates end time of last stopped task", () => {
    const set = vi.fn();
    const get = vi.fn(() => ({}));

    const slice = createUiSlice(set as never, get as never);
    slice.setEndTimeOfLastStoppedTask("17:30");

    expect(set).toHaveBeenCalledWith({ endTimeOfLastStoppedTask: "17:30" });
  });

  it("loads tasks and toggles isDataLoading for a complete date range", async () => {
    const loadedTasks: Task[] = [
      {
        id: "t1",
        date: "2026-09-01",
        timeStart: "09:00",
        timeEnd: "10:00",
        projectId: "p1",
        comment: "Booked task",
      },
      {
        id: "t2",
        date: "2026-09-01",
        timeStart: "10:30",
        projectId: "p1",
        comment: "Active task",
      },
    ];
    const loadMock = vi
      .mocked(LazyDataLoader.loadTasksForDateRange)
      .mockResolvedValue(loadedTasks);

    const { state, set, slice } = createTestStore();

    await slice.selectDateRange(["2026-09-01", "2026-09-01"]);

    expect(loadMock).toHaveBeenCalledWith("2026-09-01", "2026-09-01");
    expect(set).toHaveBeenNthCalledWith(1, {
      selectedDateRange: ["2026-09-01", "2026-09-01"],
    });
    expect(set).toHaveBeenNthCalledWith(2, { isDataLoading: true });
    expect(set).toHaveBeenNthCalledWith(3, {
      tasks: loadedTasks,
      isDataLoading: false,
    });
    expect(state.selectedDateRange).toEqual(["2026-09-01", "2026-09-01"]);
    expect(state.tasks).toEqual(loadedTasks);
    expect(state.isDataLoading).toBe(false);
  });

  it("skips loading for null or incomplete date ranges", async () => {
    const loadMock = vi.mocked(LazyDataLoader.loadTasksForDateRange);
    const existingTasks: Task[] = [
      {
        id: "existing",
        date: "2026-09-01",
        timeStart: "08:00",
        timeEnd: "09:00",
        projectId: "p1",
      },
    ];
    const { state, slice } = createTestStore(existingTasks);

    await slice.selectDateRange(["2026-09-01", null]);
    expect(state.selectedDateRange).toEqual(["2026-09-01", null]);
    expect(loadMock).not.toHaveBeenCalled();

    await slice.selectDateRange([null, null]);
    expect(state.selectedDateRange).toEqual([null, null]);
    expect(loadMock).not.toHaveBeenCalled();
    expect(state.tasks).toEqual(existingTasks);
    expect(state.isDataLoading).toBe(false);
  });

  it("ignores stale out-of-order responses from earlier range selections", async () => {
    let resolveFirst!: (tasks: Task[]) => void;
    let resolveSecond!: (tasks: Task[]) => void;

    const firstTasks: Task[] = [
      {
        id: "stale-task",
        date: "2026-09-01",
        timeStart: "09:00",
        timeEnd: "10:00",
        projectId: "p1",
      },
    ];
    const secondTasks: Task[] = [
      {
        id: "fresh-task",
        date: "2026-09-02",
        timeStart: "11:00",
        timeEnd: "12:00",
        projectId: "p1",
      },
    ];

    vi.mocked(LazyDataLoader.loadTasksForDateRange)
      .mockImplementationOnce(
        () =>
          new Promise<Task[]>((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<Task[]>((resolve) => {
            resolveSecond = resolve;
          }),
      );

    const { state, slice } = createTestStore();

    const firstPromise = slice.selectDateRange(["2026-09-01", "2026-09-01"]);
    const secondPromise = slice.selectDateRange(["2026-09-02", "2026-09-02"]);

    expect(state.isDataLoading).toBe(true);

    resolveSecond(secondTasks);
    await secondPromise;

    expect(state.selectedDateRange).toEqual(["2026-09-02", "2026-09-02"]);
    expect(state.tasks).toEqual(secondTasks);
    expect(state.isDataLoading).toBe(false);

    resolveFirst(firstTasks);
    await firstPromise;

    expect(state.selectedDateRange).toEqual(["2026-09-02", "2026-09-02"]);
    expect(state.tasks).toEqual(secondTasks);
    expect(state.isDataLoading).toBe(false);
  });

  it("resets isDataLoading when loading fails for the active range", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(LazyDataLoader.loadTasksForDateRange).mockRejectedValueOnce(
      new Error("IndexedDB failure"),
    );

    const initialTasks: Task[] = [
      {
        id: "t0",
        date: "2026-09-01",
        timeStart: "08:00",
        timeEnd: "09:00",
        projectId: "p1",
      },
    ];
    const { state, slice } = createTestStore(initialTasks);

    await slice.selectDateRange(["2026-09-02", "2026-09-02"]);

    expect(consoleSpy).toHaveBeenCalled();
    expect(state.selectedDateRange).toEqual(["2026-09-02", "2026-09-02"]);
    expect(state.tasks).toEqual(initialTasks);
    expect(state.isDataLoading).toBe(false);
  });
});
