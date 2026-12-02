import { StoreGet, StoreSet } from "@/store/types";
import { LazyDataLoader } from "../../services/lazyDataLoader";

export const createUiSlice = (set: StoreSet, get: StoreGet) => ({
  selectedDateRange: [null, null] as [string | null, string | null],
  endTimeOfLastStoppedTask: null,
  isDataLoading: false,

  setSelectedDateRange: (range: [string | null, string | null]) => {
    set({ selectedDateRange: range });
  },

  selectDateRange: async (range: [string | null, string | null]) => {
    const normalizedRange: [string | null, string | null] = range || [
      null,
      null,
    ];
    set({ selectedDateRange: normalizedRange });

    const [startDate, endDate] = normalizedRange;
    if (!startDate || !endDate) {
      return;
    }

    set({ isDataLoading: true });
    try {
      const tasks = await LazyDataLoader.loadTasksForDateRange(
        startDate,
        endDate,
      );
      const [currentStart, currentEnd] = get().selectedDateRange;
      if (currentStart !== startDate || currentEnd !== endDate) {
        return;
      }
      set({ tasks, isDataLoading: false });
    } catch (error) {
      console.error("Failed to load data for date range:", error);
      const [currentStart, currentEnd] = get().selectedDateRange;
      if (currentStart === startDate && currentEnd === endDate) {
        set({ isDataLoading: false });
      }
    }
  },

  setEndTimeOfLastStoppedTask: (time: string | null) => {
    set({ endTimeOfLastStoppedTask: time });
  },
});
