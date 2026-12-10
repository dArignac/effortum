# Tasks: Issue #310

- [x] Task 1: Add pure bulk-delete planning utilities
  - Description: Create `src/utils/cleanup.ts` with `validateBulkDeleteDateRange`, `isTaskInCleanupDateRange`, and `buildBulkDeletePlan` (supporting optional
    start date, inclusive end date, `removeEmptyProjects`, and `ignoredProjectIds`), and unit-test all cases in `src/utils/cleanup.test.ts`.
  - Acceptance: Pure planner accurately computes affected projects, task deletion counts, remaining task counts, and empty projects to remove while respecting
    ignored projects and date bounds.
  - Verify: `pnpm test src/utils/cleanup.test.ts`
  - Files: `src/utils/cleanup.ts`, `src/utils/cleanup.test.ts`

- [x] Task 2: Add preview and transactional bulk-delete actions to store
  - Description: Add `previewDeleteTasksByDateRange` and `deleteTasksByDateRange` to `src/store/types.ts` and `src/store/slices/taskSlice.ts`, deleting tasks,
    empty projects, and their budgets inside a Dexie `rw` transaction and refreshing `tasks`, `projects`, and `budgets` state; add unit tests in
    `src/store/slices/taskSlice.test.ts`.
  - Acceptance: Store actions query full IndexedDB history, perform atomic deletion, clean up budgets of deleted projects, refresh store state, and pass all
    unit tests.
  - Verify: `pnpm test src/store/slices/taskSlice.test.ts`
  - Files: `src/store/types.ts`, `src/store/slices/taskSlice.ts`, `src/store/slices/taskSlice.test.ts`

- [x] Task 3: Create DataCleanupPage and register sidebar navigation item
  - Description: Implement `src/pages/DataCleanupPage.tsx` with optional Start Date, required End Date, validation, "Remove empty projects" checkbox, "Ignore
    projects" multi-select list, live affected-projects overview table, and confirmation modal; register `Data Cleanup` (`nav-data-cleanup`) in
    `src/routes/index.tsx`.
  - Acceptance: UI renders via the sidebar menu, previews affected projects and task counts before deletion, enforces confirmation modal before applying
    changes, and satisfies `pnpm tsc --noEmit` and `pnpm check:invariants`.
  - Verify: `pnpm test`
  - Files: `src/pages/DataCleanupPage.tsx`, `src/routes/index.tsx`

- [x] Task 4: Add Playwright E2E tests for Data Cleanup and navigation
  - Description: Create `e2e/data-cleanup.spec.ts` testing date range deletion, open-ended start date, preview & cancel/confirm modal, "Remove empty projects"
    (including budget removal), "Ignore projects", and validation; update `e2e/navigation.spec.ts` to verify `nav-data-cleanup`.
  - Acceptance: All E2E tests in `e2e/data-cleanup.spec.ts` and `e2e/navigation.spec.ts` pass headless.
  - Verify: `pnpm test:e2e e2e/data-cleanup.spec.ts`
  - Files: `e2e/data-cleanup.spec.ts`, `e2e/navigation.spec.ts`
