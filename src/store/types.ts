import { Overtime } from "@/models/Overtime";
import { Project } from "@/models/Project";
import { ProjectBudget } from "@/models/ProjectBudget";
import { Settings } from "@/models/Settings";
import { Task } from "@/models/Task";
import { BulkDeleteOptions, BulkDeletePlan } from "@/utils/cleanup";

export type TaskInput = Omit<Task, "projectId"> & {
  projectId?: string;
  projectName?: string;
};

export type TaskUpdateInput = Partial<Omit<Task, "projectId">> & {
  projectId?: string;
  projectName?: string;
};

export type ProjectBudgetInput = Omit<ProjectBudget, "id"> & {
  id?: string;
};

export type ProjectBudgetUpdateInput = Partial<
  Omit<ProjectBudget, "id" | "projectId">
>;

export type DeleteProjectOptions =
  | { taskAction: "delete" }
  | { taskAction: "move"; destinationProjectId: string };

export interface EffortumStore {
  tasks: Task[];
  projects: Project[];
  overtime: Overtime[];
  settings: Settings[];
  budgets: ProjectBudget[];
  selectedDateRange: [string | null, string | null];
  endTimeOfLastStoppedTask: string | null;
  isDataLoading: boolean;

  loadFromIndexedDb: () => Promise<void>;
  backfillProjectRelationsIfMissing: () => Promise<void>;

  addTask: (task: TaskInput) => Promise<void>;
  updateTask: (id: string, updates: TaskUpdateInput) => Promise<void>;
  previewDeleteTasksByDateRange: (
    options: BulkDeleteOptions,
  ) => Promise<BulkDeletePlan>;
  deleteTasksByDateRange: (
    options: BulkDeleteOptions,
  ) => Promise<BulkDeletePlan>;
  getRecentProjectNames: () => Promise<string[]>;
  getRecentTaskCommentsForProject: (projectId: string) => Promise<string[]>;

  getCommentsForProject: (projectId: string) => string[];
  getUniqueTaskCommentsForProject: (projectId: string) => Promise<string[]>;
  getTaskCommentCountsForProject: (
    projectId: string,
  ) => Promise<Record<string, number>>;
  getTaskCommentHoursForProject: (
    projectId: string,
  ) => Promise<Record<string, number>>;
  renameTaskCommentForProject: (
    projectId: string,
    oldComment: string,
    newComment: string,
  ) => Promise<void>;
  moveTaskCommentToProject: (
    sourceProjectId: string,
    targetProjectId: string,
    comment: string,
  ) => Promise<void>;

  addProject: (project: Project) => Promise<void>;
  updateProjectName: (id: string, name: string) => Promise<void>;
  getProjectTaskCount: (projectId: string) => Promise<number>;
  deleteProject: (
    projectId: string,
    options?: DeleteProjectOptions,
  ) => Promise<void>;

  setSelectedDateRange: (range: [string | null, string | null]) => void;
  selectDateRange: (range: [string | null, string | null]) => Promise<void>;

  setEndTimeOfLastStoppedTask: (time: string | null) => void;

  updateOvertime: (
    currentBalance: number,
    workingHoursPerDay: number,
  ) => Promise<void>;

  updateSettings: (roundToNearest5Minutes: boolean) => Promise<void>;

  getProjectBookedTimeHours: (projectId: string) => Promise<number>;

  addProjectBudget: (budget: ProjectBudgetInput) => Promise<void>;
  updateProjectBudget: (
    id: string,
    updates: ProjectBudgetUpdateInput,
  ) => Promise<void>;
  deleteProjectBudget: (id: string) => Promise<void>;
  getProjectBookedTimeHoursInRange: (
    projectId: string,
    startDate: string,
    endDate: string,
  ) => Promise<number>;
  getProjectBudgetSpentHours: (
    projectId: string,
    selectedDateRange: [string | null, string | null],
  ) => Promise<number>;
}

export interface StoreSet {
  (
    partial:
      | Partial<EffortumStore>
      | ((state: EffortumStore) => Partial<EffortumStore>),
  ): void;
}

export interface StoreGet {
  (): EffortumStore;
}
