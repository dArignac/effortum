# Spec: Move Task from One Project to Another (#130)

## Objective

In the "Tasks" view (`TasksPage`), users manage distinct task comments grouped per project. Currently, users can rename a task comment within a project, but
cannot move a task (all task instances sharing that comment) from one project to another.

Issue #130 adds the ability to move a task from its current source project to another existing target project:

1. From the Tasks view for a selected source project, each task row provides a "Move" action that opens a Move Task modal (`MoveTaskModal`).
2. The user selects an existing target project (excluding the source project).
3. Moving a task disconnects all matching task instances (matching trimmed `comment` under `sourceProjectId`) from the source project and attaches them to the
   target project by updating `projectId` and `project` (denormalized project name).
4. All other fields on every moved task instance (`id`, `date`, `timeStart`, `timeEnd`, `comment`) remain completely unchanged.
5. Moving a task whose trimmed name already exists in the target project (e.g., moving `task-a` when the target project already has `task-a` or ` task-a`) must
   be prohibited with the exact error message:
   `The target project already contains a task with the same name of the task you want to move. Rename either task and try again.`
6. After a successful move, the Tasks view refreshes to reflect the updated state of the selected source project (removing the moved task row and displaying the
   empty state if no commented tasks remain).

## Tech Stack

- TypeScript
- React 19 + TanStack Start
- Mantine UI (`@mantine/core`, `@mantine/notifications`)
- Zustand (`useEffortumStore`)
- Dexie.js (via store)
- Dayjs (`dayjs`)

## Commands

- Run checks: `pnpm check:invariants`
- Run unit tests: `pnpm test`
- Run E2E tests: `pnpm test:e2e`
- Typecheck: `pnpm tsc --noEmit`

## Project Structure

- `src/store/types.ts` (modified): Add `moveTaskCommentToProject(sourceProjectId: string, targetProjectId: string, comment: string): Promise<void>` to
  `EffortumStore`.
- `src/store/slices/commentSlice.ts` (modified): Implement `moveTaskCommentToProject` with validation (non-empty comment, existing source and target projects,
  target project distinct from source project, duplicate task-name conflict check in target project) and transactional Dexie `db.tasks` updates preserving
  `date`, `timeStart`, `timeEnd`, and `comment`.
- `src/store/slices/commentSlice.test.ts` (modified): Add unit tests covering successful multi-instance moves, field preservation, state refresh, missing/same
  project errors, and duplicate task conflict rejection (including whitespace normalization).
- `src/components/MoveTaskModal.tsx` (created): Mantine modal allowing the user to pick an existing target project (excluding source), detecting duplicate
  task-name conflicts in the target project, displaying the exact prohibition error message when a conflict exists, and invoking `moveTaskCommentToProject`.
- `src/pages/TasksPage.tsx` (modified): Add a "Move" button per task row, render `MoveTaskModal`, and refresh the source project's task rows after a successful
  move.
- `e2e/move-task.spec.ts` (created): Playwright E2E tests verifying moving tasks across projects, refreshing the source project view, verifying persisted
  IndexedDB fields (`date`, `timeStart`, `timeEnd`, `comment`, `projectId`, `project`), excluding source project from target choices, and prohibiting duplicate
  names with the exact error message.
- `docs/architecture.md` (modified): Document moving tasks between projects in the Tasks view.
- `src/components/Changelog.tsx` (modified): Add changelog entry for issue #130.

## Effortum Architectural Guard

- **Dexie Schema Migration:** No — uses existing `tasks` and `projects` tables without schema changes.
- **Store Slice Boundaries:** Only `commentSlice` is modified. UI components (`TasksPage.tsx`, `MoveTaskModal.tsx`) access and mutate data exclusively via
  `useEffortumStore` (`projects`, `getUniqueTaskCommentsForProject`, `moveTaskCommentToProject`). No direct Dexie imports in UI.
- **Date & Time Operations:** No new date/time parsing needed; existing `dayjs` usage in `commentSlice.ts` is preserved. No raw `new Date()`.
- **Single Running Task Invariant:** Preserved — moving a task only updates `projectId` and `project` and never creates or un-stops tasks, leaving the count of
  running tasks unchanged.
- **Testing Requirements:** Unit tests in `src/store/slices/commentSlice.test.ts` and Playwright E2E tests in `e2e/move-task.spec.ts`.

## Boundaries

- Always: Run `pnpm check:invariants`, write tests alongside code, format with Prettier.
- Ask first: Schema changes, new dependencies, deleting existing tests.
- Never: Direct Dexie imports in UI, naked `new Date()`, `@ts-ignore`, `test.skip`.

## Success Criteria

- Moving a task from Project 1 to Project 2 updates `projectId` and `project` on all matching task instances while preserving `date`, `timeStart`, `timeEnd`,
  and `comment`.
- The target project selector only allows existing projects other than the source project, and store validation enforces that the target project exists and is
  not the source project.
- Attempting to move a task whose trimmed name already exists in the target project is prohibited and displays:
  `The target project already contains a task with the same name of the task you want to move. Rename either task and try again.`
- After a successful move, `TasksPage` refreshes to show the updated task list (or empty state) for the source project, and the moved task appears under the
  target project with its accumulated count and booked hours.
- `pnpm check:invariants`, `pnpm tsc --noEmit`, `pnpm test`, `pnpm test:e2e`, and `pnpm prettier --check .` all pass.
