# Tasks: Issue #130

- [x] Task 1: Add `moveTaskCommentToProject` Store Action and Unit Tests
  - Description: Add `moveTaskCommentToProject` to `EffortumStore` in `src/store/types.ts` and implement it in `src/store/slices/commentSlice.ts`. Validate
    non-empty trimmed comment, existing source and target projects, `sourceProjectId !== targetProjectId`, and duplicate trimmed comment absence in the target
    project (`TASK_ALREADY_EXISTS_IN_TARGET`). Update matching source project tasks transactionally in `db.tasks` setting only `projectId` and `project`
    (leaving `date`, `timeStart`, `timeEnd`, `comment` untouched), and refresh `tasks` in store state. Add comprehensive unit tests in
    `src/store/slices/commentSlice.test.ts`.
  - Acceptance: All unit tests in `src/store/slices/commentSlice.test.ts` pass, verifying multi-instance move, field preservation, and all error paths.
  - Verify: `pnpm test src/store/slices/commentSlice.test.ts`
  - Files: `src/store/types.ts`, `src/store/slices/commentSlice.ts`, `src/store/slices/commentSlice.test.ts`

- [x] Task 2: Build `MoveTaskModal` and Integrate into `TasksPage`
  - Description: Create `src/components/MoveTaskModal.tsx` with Mantine `Modal`, `Select` (excluding source project, sorted case-insensitively alphabetically),
    live duplicate-comment check displaying an `Alert` with the exact error message
    `The target project already contains a task with the same name of the task you want to move. Rename either task and try again.` and disabling confirmation,
    plus `TASK_ALREADY_EXISTS_IN_TARGET` fallback toast handling. Update `src/pages/TasksPage.tsx` to extract `loadComments`, add a `Move` button per row, and
    render `MoveTaskModal` with `onMoved={loadComments}`.
  - Acceptance: Users can open the Move modal from any task row on `TasksPage`, see valid target projects, are blocked with the exact error message on duplicate
    task names, and see the source project view refresh upon successful move.
  - Verify: `pnpm check:invariants`
  - Files: `src/components/MoveTaskModal.tsx`, `src/pages/TasksPage.tsx`

- [x] Task 3: Add Playwright E2E Tests for Moving Tasks Between Projects
  - Description: Create `e2e/move-task.spec.ts` covering moving a task with multiple instances to another existing project, verifying source project view
    refresh and empty-state transition, verifying target project view and reload persistence, validating in IndexedDB that `date`, `timeStart`, `timeEnd`, and
    `comment` remain unchanged while `projectId` and `project` are updated, verifying source project exclusion and empty-target-projects message, and verifying
    duplicate task name prohibition (including trimmed whitespace) with the exact error message.
  - Acceptance: All tests in `e2e/move-task.spec.ts` and `e2e/tasks.spec.ts` pass headless.
  - Verify: `pnpm test:e2e e2e/move-task.spec.ts`
  - Files: `e2e/move-task.spec.ts`

- [x] Task 4: Update Architecture Docs, Changelog, and Run Full Verification
  - Description: Update `docs/architecture.md` to document moving tasks between projects in the Tasks view. Add a changelog entry in
    `src/components/Changelog.tsx` for issue #130. Format all modified files with Prettier and verify invariants, typecheck, unit tests, and E2E tests.
  - Acceptance: All invariant checks, typecheck, unit tests, E2E tests, and Prettier checks pass cleanly.
  - Verify: `pnpm prettier --check .`
  - Files: `docs/architecture.md`, `src/components/Changelog.tsx`
