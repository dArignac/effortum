# Effortum Architecture

## Purpose

Effortum is a local-first time tracker. User data is persisted in IndexedDB via Dexie and mirrored in app state via Zustand.

## Main Architecture Pillars

1. Local-first persistence: all core data is stored in IndexedDB (Dexie), no backend required.
2. Single state layer: UI reads and writes through a centralized Zustand store.
3. Typed domain model: entities are defined as TypeScript model types in `src/models`.
4. Route-driven UI: TanStack Start + React pages and components organize interaction flows.
5. Validation and utility boundaries: input validation and date/time logic live in dedicated modules.
6. Test coverage by layer: Vitest for utilities/components, Playwright for end-to-end user flows.

## Entity Relationship Diagram

```mermaid
erDiagram
  PROJECT ||--o{ TASK : "project id"
  PROJECT ||--o{ PROJECT_BUDGET : "project id"

  PROJECT {
    string id PK
    string name UK
  }

  TASK {
    string id PK
    string date
    string timeStart
    string timeEnd
    string projectId FK
    string project
    string comment
  }

  PROJECT_BUDGET {
    string id PK
    string projectId FK
    string startDate
    string endDate
    string purpose
    number hours
  }

  OVERTIME {
    string id PK
    number currentBalance
    number workingHoursPerDay
  }

  SETTINGS {
    string id PK
    boolean roundToNearest5Minutes
  }
```

## Runtime Structure

- Server/HTTP boundary: `vite.config.ts` configures Nitro `routeRules` to attach baseline HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`,
  `X-XSS-Protection`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, and static-asset CSP) across all
  responses, while `src/start.ts` (`startInstance`) registers request middleware that generates a per-request cryptographic CSP nonce passed into `getRouter`
  (`src/router.tsx`) for HTML document responses.
- UI layer: routes (`src/routes`) render pages (`src/pages`) composed from reusable components (`src/components`), including the Projects page for
  alphabetically ordered project renaming with per-row save controls and project deletion (supporting zero-task deletion or modal-based task deletion/migration
  with comment conflict checks), the Budgets page (`BudgetsPage`) for per-project time-bounded budget management, the Tasks page (`TasksPage`) for per-project
  task-comment management (renaming task comments and moving tasks between projects via `MoveTaskModal`), and the Data Cleanup page (`DataCleanupPage`,
  registered in the sidebar navigation as `Data Cleanup` / `nav-data-cleanup` in `src/routes/index.tsx`) for date-range bulk deletion of tasks and empty
  projects.
- State layer: `src/store.ts` is a thin facade that re-exports the composed store from `src/store/index.ts`. The composed store is organized into focused slices
  under `src/store/slices`: `taskSlice`, `projectSlice`, `budgetSlice`, `commentSlice`, `settingsOvertimeSlice`, `uiSlice`, and `loadingMigrationSlice`. This
  keeps domain logic isolated while preserving a single Zustand store for consumers.
- Persistence layer: `src/db.ts` defines Dexie schema versions and object stores.
- Domain layer: `src/models` contains strongly typed entities used across store and UI.
- Logic layer: `src/utils` contains date, time, budget metrics/sorting, filtering, bulk cleanup planning, and usage-recency sorting behavior.

## Data Flow

1. UI events trigger store actions (including `selectDateRange` for date-range selection and task loading via `LazyDataLoader`).
2. Store actions write/read Dexie tables.
3. Store refreshes in-memory state from persisted records.
4. React components re-render from Zustand state.

## Key Constraints

- Task-to-project relations are canonical by project ID.
- Comment suggestions are derived from persisted `task.comment` values; no dedicated comment entity is used.
- Project and comment autocomplete dropdowns in task entry and row editing (`AddEntryRow` and `TaskListRow`) are ordered by most recently used first across full
  IndexedDB task history (with unused projects and identical-timestamp ties ordered case-insensitively alphabetically), while management views (`ProjectsPage`,
  `TasksPage`, `DeleteProjectModal`, and `MoveTaskModal`) retain alphabetical ordering.
- Project deletion requires handling associated tasks: zero-task projects can be deleted directly with confirmation; task-bearing projects require choosing
  between permanently deleting associated tasks or reassigning them to a destination project. Project budgets belonging to the deleted project follow the same
  action (deleted when tasks are deleted or when the project has no tasks, and moved to the destination project when tasks are moved).
- Each project can have multiple time-bounded budgets (`startDate`, `endDate`, `purpose` up to 50 characters, and `0 < hours <= 17520`), sorted by `startDate`
  descending (newest first). Per-budget rows enforce uniform column widths across all rows, display spent vs. budgeted hours, days in brackets based on
  `workingHoursPerDay`, and depletion percentage, and guard budget deletion with a confirmation modal.
- Summary panel displays overall project budget depletion percentage (`Budget: X%` formatted to at most 1 decimal place, e.g. `1.5%` or `17%`) with an
  `X/Y hours` hover tooltip below the project name when grouped by project (`List by task` unchecked) for projects having overlapping budgets (`hours > 0`)
  within the selected date range. The used budget hours are calculated cumulatively from each active budget's start date up to and including the end date of the
  selected date range (or the budget end date, whichever is earlier). The project allocation percentage checkbox is labeled `Project allocation (%)`. Summary
  percentage formatting is standardized without space (`X%`). When `List by task` is checked or when overlapping budget hours equal zero, the depletion
  indicator is hidden.
- Moving tasks during project deletion checks for conflicting task comments between projects, warning the user and guiding them to the Task Management page if
  needed.
- Moving individual tasks from the Tasks page (`MoveTaskModal` / `moveTaskCommentToProject`) updates `projectId` and `project` on all task instances matching
  the trimmed comment in the source project while preserving `date`, `timeStart`, `timeEnd`, and `comment`, and prohibits moving if the target project already
  contains a task with the same trimmed name.
- Legacy project-name fields are kept during rollout for import/export compatibility and recovery.
- Overtime and settings are single-record entities identified by fixed IDs.
- Date filtering must normalize date-only and ISO datetime values for day-level comparisons.
- Only one active (running) task without an end time is permitted across the application at any time. When an active task is running outside the current date
  range, it is surfaced to the user with an alert and guidance to stop it before a new active task can be started; navigating to the active task's date updates
  `selectedDateRange` and reloads that date's tasks through the store's `selectDateRange` action.
- Tasks can be restarted from the task list actions column via a quick start button that launches a new running task for the current date with matching project
  and comment, applying 5-minute rounding if enabled. Completed tasks retain the restart button even when another task is actively running; clicking it stops
  the currently running task (assigning its end time with rounding applied) before starting the new task.
- Stopping an active task or manually adding a finished task (when no active task is running) resets the task addition row (`AddEntryRow`) and prefills its
  start time with that task's persisted end time via `endTimeOfLastStoppedTask` while keeping end, project, and comment empty and preserving the selected date.
- Bulk data cleanup (`DataCleanupPage`, backed by `previewDeleteTasksByDateRange` and `deleteTasksByDateRange` in `taskSlice` and `buildBulkDeletePlan` in
  `src/utils/cleanup.ts`) requires an `End Date` and accepts an optional `Start Date` (targeting tasks with `Start Date <= date <= End Date` inclusive at day
  precision, or `date <= End Date` when `Start Date` is omitted). Budgets whose full `[startDate, endDate]` timeframe falls within the deletion range are marked
  for deletion, while partially overlapping budgets are kept unless their project is removed as empty. Users can exclude projects (along with their tasks and
  budgets) via `Ignore projects` and optionally enable `Remove empty projects` to delete projects with zero remaining tasks (including existing empty projects)
  along with all of their associated project budgets inside a single Dexie read-write transaction. Deletion executes only after explicit confirmation in a modal
  that displays task, budget, and project deletion counts.

## Architectural Invariant Enforcement

The repository enforces four non-negotiable architectural invariants via `pnpm check:invariants` (`scripts/check-invariants.ts`):

1. `no-direct-dexie-in-ui`: UI components and pages must query state exclusively via Zustand store slices, never importing `dexie` or `src/db` directly
   (whitelisted: `ExportData.tsx` and `ImportData.tsx`).
2. `enforce-dayjs`: All date and time operations across application code in `src/` must use `dayjs` rather than raw `new Date()`.
3. `dexie-migration-immutability`: Historical database schema versions in `src/db.ts` must never be modified in-place; schema changes must append a new
   `version(N + 1)` block.
4. `no-suppressed-tests-or-types`: Prohibits introducing `@ts-ignore`, `@ts-nocheck`, `it.skip`, `test.skip`, `describe.skip`, and test isolation (`.only`).

## Autonomous Development Pipeline & Spec Archiving

Autonomous issue implementation is driven through Antigravity CLI via `/implement-issue` (`skills/implement-issue/SKILL.md`) using a Separation-of-Powers model:

- **Lead Architect (Orchestrator)**: Triages GitHub issues labeled `ready-for-implementation`, evaluates sizing heuristics, drafts the contract, and pauses for
  Human Gate 1.
- **Builder Subagent (`feature-implementer`)**: Defined in `agents/feature-implementer.md`. Executes vertical slices task-by-task using
  `incremental-implementation` with up to 3 self-healing cycles.
- **Simplifier Subagent (`code-simplifier`)**: Defined in `agents/code-simplifier.md`. Applies `code-simplification` to files created or modified by the Builder
  before auditing, reducing complexity while preserving exact behavior, test coverage, and architectural invariants.
- **Independent Auditor Subagent (`architectural-auditor`)**: Defined in `agents/architectural-auditor.md`. Runs in a clean context to verify invariants
  (`pnpm check:invariants`), execute test suites, update documentation, and stage the PR for Human Gate 2.

All feature and bug specifications are stored immutably in issue-scoped directories under `docs/specs/issue-<id>-<slug>/` containing `spec.md`, `plan.md`,
`tasks.md`, and `audit-report.md`. This ensures specs never overwrite each other, while `docs/architecture.md` remains the unified living source of truth.

## Documentation and Formatting

- Update files in `docs` whenever architecture or entity behavior changes.
- Markdown is formatted with Prettier using max line length 160 for prose; tables and diagrams are left structurally intact.
