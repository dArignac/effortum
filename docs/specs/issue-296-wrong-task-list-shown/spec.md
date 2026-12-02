# Spec: Wrong Task List Shown When Navigating From Active Task Warning (#296)

## Objective

When an active task is running on day A alongside other completed (already booked) tasks on day A, and the user switches the calendar to day B, `Calendar` calls
`LazyDataLoader.loadTasksForDateRange(B, B)`, which replaces `store.tasks` with only day B's tasks plus any active running tasks.

On day B, `TaskList` displays the "Active Task Running" warning alert containing a `"Go to <date>"` button (`button-go-to-active-task-date`). Clicking that
button currently calls `setSelectedDateRange([taskDate, taskDate])`, which updates `selectedDateRange` in Zustand without reloading `tasks` from IndexedDB for
`[taskDate, taskDate]`. As a result, the calendar highlights day A, the alert disappears, and `TaskList` only renders the single active running task for day A
while all other booked tasks of day A are missing.

### Acceptance Criteria

1. Clicking `"Go to <date>"` in the active task warning panel selects `[taskDate, taskDate]` in the calendar AND loads all tasks for `taskDate` (both completed
   booked tasks and the active running task) from IndexedDB into the store.
2. Both `TaskList` and `Summary` display all tasks belonging to `taskDate` after navigating via `"Go to <date>"`.
3. Date-range selection and task loading are centralized in a Zustand store action (`selectDateRange`), removing direct `LazyDataLoader` / `setState` access
   from `Calendar.tsx`.
4. Rapid consecutive date range selections do not overwrite newer results with stale async responses.

## Tech Stack

- TypeScript
- React 19 + TanStack Start
- Mantine UI (`@mantine/core`, `@mantine/dates`)
- Zustand (`useEffortumStore`)
- Dexie.js (via `LazyDataLoader` and store)
- Dayjs (`dayjs`)

## Commands

- Run checks: `pnpm check:invariants`
- Run unit tests: `pnpm test`
- Run E2E tests: `pnpm test:e2e`
- Typecheck: `pnpm tsc --noEmit`
- Format check: `pnpm prettier --check .`

## Project Structure

- `src/services/lazyDataLoader.ts` (modified): Import `db` from `@/store/db` instead of `@/store` to avoid circular imports when used by `uiSlice.ts`.
- `src/store/types.ts` (modified): Add `selectDateRange: (range: [string | null, string | null]) => Promise<void>` to `EffortumStore`.
- `src/store/slices/uiSlice.ts` (modified): Add `selectDateRange` action that updates `selectedDateRange` and, when both range bounds are non-null, sets
  `isDataLoading: true`, loads tasks via `LazyDataLoader.loadTasksForDateRange`, guards against stale out-of-order responses, and updates `tasks` and
  `isDataLoading: false`.
- `src/store/slices/uiSlice.test.ts` (modified): Add unit tests covering `selectDateRange` (full range load, null/incomplete range skip, stale response guard,
  error handling).
- `src/components/Calendar.tsx` (modified): Delegate `handleDateChange` to `selectDateRange` instead of directly invoking `LazyDataLoader` and
  `useEffortumStore.setState`.
- `src/components/TaskList.tsx` (modified): Update `handleGoToRunningTaskDate` to call `selectDateRange([taskDate, taskDate])` instead of
  `setSelectedDateRange`.
- `e2e/multiple-active-tasks-prevention.spec.ts` (modified): Add E2E test verifying that clicking `"Go to <date>"` on the active task warning alert displays all
  booked tasks and the active task for that date.
- `docs/architecture.md` (modified, if needed): Clarify that date range navigation loads tasks through the store's `selectDateRange` action.

## Effortum Architectural Guard

- **Dexie Schema Migration:** No — uses existing `tasks` table and `LazyDataLoader.loadTasksForDateRange` query.
- **Store Slice Boundaries:** Only `uiSlice` (`src/store/slices/uiSlice.ts`) and `src/store/types.ts` are modified. UI components (`Calendar.tsx` and
  `TaskList.tsx`) access data exclusively through `useEffortumStore` actions, with zero direct Dexie imports.
- **Date & Time Operations:** All date formatting uses `dayjs`. No raw `new Date()`.
- **Single Running Task Invariant:** Preserved untouched; active task detection and stopping continue to work as before.
- **Testing Requirements:** Unit tests in `src/store/slices/uiSlice.test.ts` and Playwright E2E test in `e2e/multiple-active-tasks-prevention.spec.ts`.

## Boundaries

- Always: Run `pnpm check:invariants`, write tests alongside code, format with Prettier.
- Ask first: Schema changes, new dependencies, deleting existing tests.
- Never: Direct Dexie imports in UI, naked `new Date()`, `@ts-ignore`, `test.skip`.

## Success Criteria

- Navigating via `"Go to <date>"` in the active task warning panel shows all tasks (both completed and active) for that date in `TaskList` and `Summary`.
- `Calendar.tsx` no longer imports `LazyDataLoader` or calls `useEffortumStore.setState` directly.
- All unit tests (`pnpm test`), E2E tests (`pnpm test:e2e`), invariant checks (`pnpm check:invariants`), typecheck (`pnpm tsc --noEmit`), and formatting
  (`pnpm prettier --check .`) pass.
