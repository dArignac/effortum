# Plan: Delete Tasks and Projects by Date Range (#310)

## 1. Component Dependency Graph

```text
src/utils/cleanup.ts (pure validation, date matching, bulk delete planning)
        │
        ▼
src/store/types.ts + src/store/slices/taskSlice.ts (preview & transactional delete in Dexie)
        │
        ▼
src/pages/DataCleanupPage.tsx (date range, options, overview table, confirmation modal)
        │
        ▼
src/routes/index.tsx (add Data Cleanup item to NAV_ITEMS)
        │
        ▼
e2e/data-cleanup.spec.ts + e2e/navigation.spec.ts (Playwright end-to-end verification)
```

## 2. Implementation Order

1. **Task 1 — Cleanup Planning Utilities (`src/utils/cleanup.ts`, `src/utils/cleanup.test.ts`)**
   - Implement date range validation (`validateBulkDeleteDateRange`), inclusive day-level task matching (`isTaskInCleanupDateRange`), and plan generation
     (`buildBulkDeletePlan`) supporting optional `startDate`, `removeEmptyProjects`, and `ignoredProjectIds`.
   - Write comprehensive unit tests covering all boundary conditions and edge cases.
2. **Task 2 — Store Slice Actions (`src/store/types.ts`, `src/store/slices/taskSlice.ts`, `src/store/slices/taskSlice.test.ts`)**
   - Add `previewDeleteTasksByDateRange` and `deleteTasksByDateRange` to `EffortumStore` and `createTaskSlice`.
   - Execute deletions atomically in `db.transaction("rw", db.tasks, db.projects, db.budgets, ...)` and refresh `tasks`, `projects`, and `budgets` in store
     state.
   - Add unit tests verifying preview queries, transactional deletes, budget cleanup, ignored projects, and state updates.
3. **Task 3 — Data Cleanup Page & Menu Navigation (`src/pages/DataCleanupPage.tsx`, `src/routes/index.tsx`)**
   - Build `DataCleanupPage` using Mantine components (`TextInput type="date"`, `Checkbox`, `MultiSelect`, `Table`, `Badge`, `Modal`, `Button`, `Alert`,
     `notifications`).
   - Wire `Data Cleanup` (`nav-data-cleanup`) into `NAV_ITEMS` in `src/routes/index.tsx`.
4. **Task 4 — E2E Verification (`e2e/data-cleanup.spec.ts`, `e2e/navigation.spec.ts`)**
   - Add Playwright E2E tests covering navigation, date-range deletion, open-ended start date, preview & cancel/confirm modal, "Remove empty projects" (with
     budget cleanup), "Ignore projects", and date validation.

## 3. Risks & Mitigations

- **Risk: Accidental data loss if users click delete too quickly or defaults pre-select dates.**
  - _Mitigation:_ Default `Start Date` and `End Date` to empty, default `Remove empty projects` to unchecked, show a clear per-project overview before deletion,
    and require confirmation in a dedicated modal.
- **Risk: Store `tasks` holds only lazy-loaded date-range tasks while IndexedDB holds full history.**
  - _Mitigation:_ Both `previewDeleteTasksByDateRange` and `deleteTasksByDateRange` query `db.tasks` and `db.projects` directly from IndexedDB inside the store
    slice so counts and remaining-task checks are always accurate across all dates.
- **Risk: Deleting empty projects could leave orphaned `budgets` in IndexedDB.**
  - _Mitigation:_ Delete matching `db.budgets` rows for every deleted project inside the same Dexie read-write transaction and refresh `budgets` in Zustand
    state.
- **Risk: Date comparison mismatches between `YYYY-MM-DD` and ISO datetime strings.**
  - _Mitigation:_ Use `normalizeDate` from `src/utils/date.ts` and `dayjs` day-level comparisons (`isBefore(..., "day")`, `isAfter(..., "day")`).

## 4. Verification Checkpoints

- After Task 1: `pnpm test src/utils/cleanup.test.ts && pnpm tsc --noEmit && pnpm check:invariants`
- After Task 2: `pnpm test src/store/slices/taskSlice.test.ts && pnpm tsc --noEmit && pnpm check:invariants`
- After Task 3: `pnpm test && pnpm tsc --noEmit && pnpm check:invariants`
- After Task 4: `pnpm test:e2e e2e/data-cleanup.spec.ts` and `pnpm test:e2e e2e/navigation.spec.ts`
