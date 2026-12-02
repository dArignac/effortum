# Plan: Wrong Task List Shown When Navigating From Active Task Warning (#296)

## Technical Approach

### 1. Component Dependency Graph

```
[TaskList (src/components/TaskList.tsx)]       [Calendar (src/components/Calendar.tsx)]
  └── handleGoToRunningTaskDate(taskDate)        └── handleDateChange(value)
        │                                              │
        └──────────────────────┬───────────────────────┘
                               ▼
         [uiSlice: selectDateRange (src/store/slices/uiSlice.ts)]
           1. set({ selectedDateRange: normalizedRange })
           2. If both start & end are non-null:
              a. set({ isDataLoading: true })
              b. LazyDataLoader.loadTasksForDateRange(start, end)
              c. Guard against stale selection (check get().selectedDateRange)
              d. set({ tasks, isDataLoading: false })
                               │
                               ▼
         [LazyDataLoader (src/services/lazyDataLoader.ts)]
           └── Queries db from @/store/db (Dexie tasks table)
                               │
                               ▼
       [TaskList & Summary re-render from Zustand tasks + selectedDateRange]
```

### 2. Implementation Order

1. **Store & Service Foundation (`src/services/lazyDataLoader.ts`, `src/store/types.ts`, `src/store/slices/uiSlice.ts`, `src/store/slices/uiSlice.test.ts`):**
   - Update `src/services/lazyDataLoader.ts` to import `db` from `@/store/db` so `uiSlice` can import `LazyDataLoader` without a circular dependency through
     `@/store`.
   - Add `selectDateRange` to `EffortumStore` in `src/store/types.ts`.
   - Implement `selectDateRange` in `src/store/slices/uiSlice.ts`, keeping `setSelectedDateRange` intact for initial mount in `Calendar.tsx` and existing unit
     tests.
   - Add comprehensive unit tests in `src/store/slices/uiSlice.test.ts` mocking `LazyDataLoader.loadTasksForDateRange`.
2. **UI Component Updates (`src/components/Calendar.tsx`, `src/components/TaskList.tsx`):**
   - Update `Calendar.tsx` `handleDateChange` to call `selectDateRange(value || [null, null])` and remove direct `LazyDataLoader` and
     `useEffortumStore.setState` usage.
   - Update `TaskList.tsx` `handleGoToRunningTaskDate` to call `selectDateRange([taskDate, taskDate])`.
3. **E2E Verification (`e2e/multiple-active-tasks-prevention.spec.ts`):**
   - Add an E2E test that creates completed tasks plus an active running task on yesterday, switches the calendar to today, clicks `"Go to <yesterday>"` on the
     active task warning alert, and verifies that all tasks from yesterday (completed + active) are displayed in the task list.
4. **Documentation & Full Verification:**
   - Check/update `docs/architecture.md` if needed to note store-mediated date range task loading.
   - Format modified files with Prettier and run `pnpm check:invariants`, `pnpm tsc --noEmit`, `pnpm test`, `pnpm test:e2e`, and `pnpm prettier --check .`.

### 3. Risks & Mitigations

- **Risk: Circular import between `src/store/index.ts`, `src/store/slices/uiSlice.ts`, and `src/services/lazyDataLoader.ts`:**
  - _Context:_ `lazyDataLoader.ts` currently imports `db` from `@/store`, which re-exports from `src/store/index.ts`.
  - _Mitigation:_ Update `lazyDataLoader.ts` to import `db` directly from `@/store/db`, matching `loadingMigrationSlice.ts` and `taskSlice.ts`.
- **Risk: Duplicate IndexedDB fetch on initial app startup:**
  - _Context:_ `Calendar.tsx` runs a mount `useEffect` setting `selectedDateRange` to `[today, today]`, while `__root.tsx` calls `loadFromIndexedDb()`.
  - _Mitigation:_ Keep `setSelectedDateRange([today, today])` in `Calendar.tsx`'s mount `useEffect` so initial boot behavior and `isDataLoading` transitions
    remain untouched, and use `selectDateRange` for user-driven range transitions (`handleDateChange` and `handleGoToRunningTaskDate`).
- **Risk: Stale async task load overwriting a newer date selection:**
  - _Mitigation:_ In `selectDateRange`, compare `get().selectedDateRange` after awaiting `LazyDataLoader.loadTasksForDateRange` before committing `tasks` or
    clearing `isDataLoading`.

### 4. Verification Checkpoints

1. `pnpm check:invariants`
2. `pnpm tsc --noEmit`
3. `pnpm test`
4. `pnpm test:e2e e2e/multiple-active-tasks-prevention.spec.ts`
5. `pnpm test:e2e e2e/calendar.spec.ts`
6. `pnpm prettier --check .`
