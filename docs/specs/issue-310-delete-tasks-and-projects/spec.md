# Spec: Delete Tasks and Projects by Date Range (#310)

## Objective

Users accumulate historical time tracking entries and completed customer projects over time and need a safe way to clean up old data within a chosen date range
without manually deleting projects one by one.

Issue #310 introduces a **Data Cleanup** screen accessible from the application navigation menu where users can:

1. Select a date range (`Start Date` optional, `End Date` required):
   - When both `Start Date` and `End Date` are provided, tasks whose `date` is between `Start Date` and `End Date` inclusive (`Start Date <= date <= End Date`)
     are targeted.
   - When `Start Date` is left empty, all tasks on or prior to `End Date` (`date <= End Date`) are targeted.
   - Validation rejects missing/invalid `End Date`, invalid `Start Date`, or `Start Date > End Date`.
2. Configure cleanup options:
   - **Remove empty projects**: When enabled, any non-ignored project that has zero remaining tasks after deletion (including existing zero-task projects) is
     also deleted along with all of its existing project budgets. The checkbox explanation explicitly notes that any existing budgets of those deleted projects
     are deleted as well.
   - **Ignore projects**: A multi-select list of projects to exclude from deletion (e.g., ongoing internal/general projects). Ignored projects, their tasks, and
     their budgets are excluded from both the preview overview and deletion, even if "Remove empty projects" is enabled.
3. Budgets within the deletion timeframe:
   - Budgets whose full `[startDate, endDate]` timeframe falls inside the deletion timeframe are marked for deletion and deleted upon confirmation.
   - Budgets that only partially overlap the deletion timeframe are NOT deleted unless their project is empty and "Remove empty projects" is checked.
4. Inspect a live overview before any deletion occurs:
   - Displays each affected project, the number of tasks that will be deleted, the number of remaining tasks, the number of budgets that will be deleted,
     whether the project itself will be deleted, and total deletion counts (tasks, budgets, projects).
5. Confirm deletion explicitly via a confirmation modal:
   - Displays the exact counts of tasks, budgets, and (when applicable) empty projects to be deleted.
   - Nothing is deleted until the user opens the confirmation dialog and clicks "Confirm Delete".
   - Canceling leaves all IndexedDB data untouched.

## Tech Stack

- TypeScript
- React 19 + TanStack Start
- Mantine UI (`@mantine/core`, `@mantine/notifications`, `@tabler/icons-react`)
- Zustand (`useEffortumStore`)
- Dexie.js (via store)
- Dayjs (`dayjs`)

## Commands

- Run checks: `pnpm check:invariants`
- Run unit tests: `pnpm test`
- Run E2E tests: `pnpm test:e2e`
- Typecheck: `pnpm tsc --noEmit`
- Format check: `pnpm prettier --check .`

## Project Structure

- `src/utils/cleanup.ts` (created): Pure date-range validation, task matching (using `normalizeDate` and `dayjs`), and `buildBulkDeletePlan` logic computing
  affected projects, task counts, and empty projects to delete.
- `src/utils/cleanup.test.ts` (created): Unit tests covering inclusive date ranges, open-ended start date, date validation, "Remove empty projects", "Ignore
  projects", and zero-task project preservation.
- `src/store/types.ts` (modified): Add `previewDeleteTasksByDateRange` and `deleteTasksByDateRange` signatures to `EffortumStore`.
- `src/store/slices/taskSlice.ts` (modified): Implement `previewDeleteTasksByDateRange` and transactional `deleteTasksByDateRange` (deleting tasks, empty
  projects, and their budgets, then refreshing `tasks`, `projects`, and `budgets` in store state).
- `src/store/slices/taskSlice.test.ts` (modified): Unit tests for previewing and executing bulk deletion via mocked Dexie transactions.
- `src/pages/DataCleanupPage.tsx` (created): New UI screen for date range selection, cleanup options ("Remove empty projects", "Ignore projects"), live overview
  table, and confirmation modal.
- `src/routes/index.tsx` (modified): Register `Data Cleanup` (`nav-data-cleanup`) in `NAV_ITEMS` after `Tasks`.
- `e2e/data-cleanup.spec.ts` (created): Playwright E2E tests verifying date-range filtering, open-ended start date, overview preview, confirmation/cancellation
  flow, "Remove empty projects" (including budget cleanup), "Ignore projects", and validation.
- `e2e/navigation.spec.ts` (modified): Verify `nav-data-cleanup` appears and navigates to `DataCleanupPage`.
- `docs/architecture.md` (modified): Document the Data Cleanup screen and bulk task/project deletion constraints.
- `src/components/Changelog.tsx` (modified): Add semantic version changelog entry during final staging.

## Effortum Architectural Guard

- **Dexie Schema Migration:** No — uses existing `tasks`, `projects`, and `budgets` tables without schema modifications.
- **Store Slice Boundaries:** Only `src/store/slices/taskSlice.ts` (and `src/store/types.ts`) is modified. `DataCleanupPage.tsx` reads and mutates data
  exclusively through `useEffortumStore` (`projects`, `loadFromIndexedDb`, `previewDeleteTasksByDateRange`, `deleteTasksByDateRange`). No direct Dexie imports
  in UI.
- **Date & Time Operations:** All date parsing, formatting, and day-level comparisons in `src/utils/cleanup.ts` and `src/pages/DataCleanupPage.tsx` use `dayjs`
  and `normalizeDate`. No raw `new Date()`.
- **Single Running Task Invariant:** Preserved — bulk deletion only removes matching tasks (never creates or un-stops tasks), keeping running task count at 0
  or 1.
- **Testing Requirements:** Unit tests in `src/utils/cleanup.test.ts` and `src/store/slices/taskSlice.test.ts`, plus Playwright E2E tests in
  `e2e/data-cleanup.spec.ts` and `e2e/navigation.spec.ts`.

## Boundaries

- Always: Run `pnpm check:invariants`, write tests alongside code, format with Prettier.
- Ask first: Schema changes, new dependencies, deleting existing tests.
- Never: Direct Dexie imports in UI, naked `new Date()`, `@ts-ignore`, `test.skip`.

## Success Criteria

- Navigating to `Data Cleanup` from the sidebar opens the new screen.
- Selecting a start and end date shows an accurate overview of affected projects and task counts to be deleted.
- Leaving `Start Date` empty targets all tasks on or before `End Date`.
- Selecting projects in `Ignore projects` excludes them and their tasks from both the overview and deletion.
- Checking `Remove empty projects` marks projects with zero remaining tasks (including existing zero-task projects) for deletion and deletes them (along with
  all of their budgets) upon confirmation, while keeping projects that retain tasks outside the range or are ignored.
- Budgets fully contained within the deletion timeframe are marked for deletion and deleted upon confirmation, while partially overlapping budgets are kept
  unless their project is removed as empty.
- Deletion confirmation modal clearly displays the number of budgets (alongside tasks and projects) to be deleted; canceling leaves data intact.
- `pnpm check:invariants`, `pnpm tsc --noEmit`, `pnpm test`, `pnpm test:e2e`, and `pnpm prettier --check .` all pass.
