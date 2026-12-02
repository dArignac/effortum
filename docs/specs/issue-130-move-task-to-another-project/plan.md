# Plan: Move Task from One Project to Another (#130)

## Technical Approach

### 1. Component Dependency Graph

```
        [useEffortumStore (projects, tasks, commentSlice)]
                              ▲
                              │
    ┌─────────────────────────┴──────────────────────────┐
    │                                                    │
[TasksPage (src/pages/TasksPage.tsx)]       [MoveTaskModal (src/components/MoveTaskModal.tsx)]
 ├── Lists task rows for selectedProject     ├── Displays taskComment & sourceProject.name
 ├── Extracts `loadComments` callback        ├── Lists target projects != sourceProject.id
 ├── Renders "Move" button per row           ├── Checks `getUniqueTaskCommentsForProject(targetId)`
 └── Passes `onMoved={loadComments}`         ├── Prohibits duplicate with exact Alert/toast message
                                             └── Calls `moveTaskCommentToProject(src, target, comment)`
                                                          │
                                                          ▼
                                       [commentSlice (src/store/slices/commentSlice.ts)]
                                         ├── Validates comment, sourceProject, targetProject (!== source)
                                         ├── Checks target tasks for trimmed comment conflict
                                         ├── Transactionally updates matching source tasks (`projectId`, `project`)
                                         └── Refreshes `tasks` slice from `db.tasks.toArray()`
                                                          │
                                                          ▼
                                       [Tests: commentSlice.test.ts & e2e/move-task.spec.ts]
```

### 2. Implementation Order

1. **Store Contract & Slice Action (`src/store/types.ts`, `src/store/slices/commentSlice.ts`, `src/store/slices/commentSlice.test.ts`):**
   - Add `moveTaskCommentToProject` signature to `EffortumStore`.
   - Implement `moveTaskCommentToProject(sourceProjectId, targetProjectId, comment)` in `commentSlice.ts`:
     - Trim `comment`; throw `"COMMENT_REQUIRED"` if blank.
     - Throw `"TARGET_PROJECT_REQUIRED"` if `!targetProjectId`.
     - Throw `"CANNOT_MOVE_TO_SAME_PROJECT"` if `sourceProjectId === targetProjectId`.
     - Resolve `sourceProject` and `targetProject` from `get().projects`; throw `"SOURCE_PROJECT_NOT_FOUND"` / `"TARGET_PROJECT_NOT_FOUND"` if missing.
     - Query `db.tasks.where("projectId").equals(targetProjectId).toArray()`; if any task's `(task.comment ?? "").trim() === normalizedComment`, throw
       `"TASK_ALREADY_EXISTS_IN_TARGET"`.
     - Query `db.tasks.where("projectId").equals(sourceProjectId).toArray()`, filter `(task.comment ?? "").trim() === normalizedComment`, and inside
       `db.transaction("rw", db.tasks, ...)` update each matching task with `{ projectId: targetProject.id, project: targetProject.name }`.
     - Refresh `tasks` in store via `await db.tasks.toArray()` and `set({ tasks })`.
   - Add unit tests in `src/store/slices/commentSlice.test.ts`.
2. **Move Task Modal & Tasks Page Integration (`src/components/MoveTaskModal.tsx`, `src/pages/TasksPage.tsx`):**
   - Create `MoveTaskModal` using Mantine `Modal`, `Select`, `Alert`, `Button`, `Group`, `Stack`, `Text`, and `@mantine/notifications`.
   - When a target project is selected, check `getUniqueTaskCommentsForProject(selectedTargetId)` for a trimmed match with `taskComment`. If a conflict is
     found, render a red `Alert` (`data-testid="alert-move-task-conflict"`) with the exact message:
     `The target project already contains a task with the same name of the task you want to move. Rename either task and try again.` and disable the confirm
     button (`data-testid="button-confirm-move-task"`).
   - On confirm, call `moveTaskCommentToProject`, handle `TASK_ALREADY_EXISTS_IN_TARGET` fallback toast with the exact same error message, show success toast,
     invoke `onMoved()`, and close.
   - Update `TasksPage.tsx` to extract `loadComments` (`useCallback`), add a `Move` button (`data-testid="button-move-task-${index}"`) to each task row, and
     mount `MoveTaskModal`.
3. **E2E Verification (`e2e/move-task.spec.ts`):**
   - Test moving a task with multiple instances (preserving `date`, `timeStart`, `timeEnd`, `comment`, and updating `projectId` and `project`), verifying source
     project refresh, empty-state fallback, target project reflection, and persistence across reload.
   - Test duplicate task name prohibition (including trimmed-whitespace match) showing the exact error message and leaving source/target tasks unmodified.
   - Test source project exclusion and no-other-projects state.
4. **Documentation & Changelog (`docs/architecture.md`, `src/components/Changelog.tsx`):**
   - Update `docs/architecture.md` to document moving tasks between projects on the Tasks page.
   - Add semantic version `0.24.0` changelog entry in `src/components/Changelog.tsx`.

### 3. Risks & Mitigations

- **Risk: Stale `TasksPage` state after moving a task:**
  - _Context:_ Since `selectedProjectId` remains unchanged on the Tasks page after moving a task away from it, `useEffect` on `selectedProjectId` would not
    re-run automatically.
  - _Mitigation:_ Extract `loadComments` in `TasksPage.tsx` with `useCallback` and pass it as `onMoved` to `MoveTaskModal`, ensuring `commentRows` reloads from
    IndexedDB immediately after a successful move.
- **Risk: Unsaved rename input in `TasksPage` when clicking Move:**
  - _Context:_ A user might edit `row.current` in the text input without saving, then click Move.
  - _Mitigation:_ Move operates on the persisted task name (`row.original`) and displays `row.original` explicitly in `MoveTaskModal` so there is no ambiguity.
- **Risk: Whitespace differences in duplicate detection (`"task-a"` vs `" task-a"`):**
  - _Mitigation:_ Both `commentSlice.moveTaskCommentToProject` and `MoveTaskModal` compare `(comment ?? "").trim()`, matching existing `commentSlice` and
    `DeleteProjectModal` behavior while keeping the original `task.comment` string intact during `db.tasks.update`.
- **Risk: Breaking existing `TasksPage` E2E row-width/layout assertions:**
  - _Mitigation:_ Keep the `Move` button `flex: "0 0 auto"` alongside `Save` so `task-comment-input-*` remains `flex: "1 1 0"` with uniform width across all
    rows and positioned before `task-comment-count-*` and `Save`.

### 4. Verification Checkpoints

1. `pnpm check:invariants`
2. `pnpm tsc --noEmit`
3. `pnpm test`
4. `pnpm test:e2e e2e/move-task.spec.ts`
5. `pnpm test:e2e e2e/tasks.spec.ts`
6. `pnpm prettier --check .`
