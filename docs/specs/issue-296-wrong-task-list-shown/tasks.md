# Tasks: Issue #296

- [x] Task 1: Centralize Date Range Selection and Task Loading in Store (`uiSlice`)
  - Description: Update `src/services/lazyDataLoader.ts` to import `db` from `@/store/db` (preventing circular dependency). Add `selectDateRange` to
    `EffortumStore` in `src/store/types.ts` and implement it in `src/store/slices/uiSlice.ts` to update `selectedDateRange`, load tasks via
    `LazyDataLoader.loadTasksForDateRange` when both dates are present, guard against stale responses, and manage `isDataLoading`. Add unit tests in
    `src/store/slices/uiSlice.test.ts`.
  - Acceptance: `selectDateRange` loads tasks for valid date ranges, skips loading for null/incomplete ranges, guards against stale out-of-order responses, and
    handles errors without leaving `isDataLoading` stuck `true`. All unit tests in `src/store/slices/uiSlice.test.ts` pass.
  - Verify: `pnpm test src/store/slices/uiSlice.test.ts`, `pnpm tsc --noEmit`, `pnpm check:invariants`
  - Files: `src/services/lazyDataLoader.ts`, `src/store/types.ts`, `src/store/slices/uiSlice.ts`, `src/store/slices/uiSlice.test.ts`

- [x] Task 2: Wire `Calendar` and `TaskList` to `selectDateRange`
  - Description: Update `src/components/Calendar.tsx` (`handleDateChange`) and `src/components/TaskList.tsx` (`handleGoToRunningTaskDate`) to call
    `selectDateRange` from `useEffortumStore`. Remove the direct `LazyDataLoader` import and `useEffortumStore.setState` calls from `Calendar.tsx`.
  - Acceptance: Switching dates in `Calendar` and clicking `"Go to <date>"` in `TaskList`'s active task warning alert both update `selectedDateRange` and reload
    tasks for that range via `selectDateRange`.
  - Verify: `pnpm test`, `pnpm tsc --noEmit`, `pnpm check:invariants`
  - Files: `src/components/Calendar.tsx`, `src/components/TaskList.tsx`

- [x] Task 3: Add E2E Verification and Sync Documentation
  - Description: Add an E2E test in `e2e/multiple-active-tasks-prevention.spec.ts` verifying that when a day has both booked tasks and an active running task,
    switching to another day and clicking `"Go to <date>"` restores all tasks of that day (both booked and active) in the task list. Update
    `docs/architecture.md` if needed and ensure Prettier formatting passes.
  - Acceptance: E2E tests in `e2e/multiple-active-tasks-prevention.spec.ts` and `e2e/calendar.spec.ts` pass headless, invariants pass, typecheck passes, and
    Prettier check passes.
  - Verify: `pnpm test:e2e e2e/multiple-active-tasks-prevention.spec.ts`, `pnpm test:e2e e2e/calendar.spec.ts`, `pnpm check:invariants`, `pnpm tsc --noEmit`,
    `pnpm prettier --check .`
  - Files: `e2e/multiple-active-tasks-prevention.spec.ts`, `docs/architecture.md`
