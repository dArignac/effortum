import { useEffortumStore } from "@/store";
import { BulkDeletePlan, validateBulkDeleteDateRange } from "@/utils/cleanup";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Group,
  Modal,
  MultiSelect,
  Paper,
  Stack,
  Table,
  Text,
  TextInput,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconInfoCircle } from "@tabler/icons-react";
import { useEffect, useMemo, useRef, useState } from "react";

function pluralize(count: number, singular: string): string {
  return count === 1 ? singular : `${singular}s`;
}

/**
 * Allows bulk deletion of tasks, budgets, and empty projects by date range.
 */
export function DataCleanupPage() {
  const projects = useEffortumStore((state) => state.projects);
  const budgets = useEffortumStore((state) => state.budgets);
  const loadFromIndexedDb = useEffortumStore(
    (state) => state.loadFromIndexedDb,
  );
  const previewDeleteTasksByDateRange = useEffortumStore(
    (state) => state.previewDeleteTasksByDateRange,
  );
  const deleteTasksByDateRange = useEffortumStore(
    (state) => state.deleteTasksByDateRange,
  );

  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [hasTouchedEndDate, setHasTouchedEndDate] = useState(false);
  const [removeEmptyProjects, setRemoveEmptyProjects] = useState(false);
  const [ignoredProjectIds, setIgnoredProjectIds] = useState<string[]>([]);
  const [plan, setPlan] = useState<BulkDeletePlan | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [previewRefreshKey, setPreviewRefreshKey] = useState(0);
  const isMutatingRef = useRef(false);

  useEffect(() => {
    if (projects.length === 0) {
      void loadFromIndexedDb();
    }
  }, [loadFromIndexedDb, projects.length]);

  const projectOptions = useMemo(
    () =>
      [...projects]
        .sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
        )
        .map((project) => ({
          value: String(project.id),
          label: project.name,
        })),
    [projects],
  );

  const dateValidation = useMemo(
    () => validateBulkDeleteDateRange(startDate, endDate),
    [startDate, endDate],
  );

  const shouldShowValidationError =
    !dateValidation.valid &&
    (hasTouchedEndDate ||
      startDate.trim().length > 0 ||
      endDate.trim().length > 0);

  const displayedValidationError = shouldShowValidationError
    ? dateValidation.error
    : null;

  const startDateError =
    shouldShowValidationError &&
    (dateValidation.code === "START_DATE_INVALID" ||
      dateValidation.code === "START_AFTER_END")
      ? dateValidation.error
      : undefined;

  const endDateError =
    shouldShowValidationError &&
    (dateValidation.code === "END_DATE_REQUIRED" ||
      dateValidation.code === "END_DATE_INVALID")
      ? dateValidation.error
      : undefined;

  useEffect(() => {
    let isActive = true;

    const loadPreview = async () => {
      if (!dateValidation.valid) {
        setPlan(null);
        setIsLoadingPreview(false);
        return;
      }

      setIsLoadingPreview(true);
      try {
        const nextPlan = await previewDeleteTasksByDateRange({
          startDate: startDate || null,
          endDate,
          removeEmptyProjects,
          ignoredProjectIds,
        });
        if (isActive) {
          setPlan(nextPlan);
        }
      } catch {
        if (isActive) {
          setPlan(null);
        }
      } finally {
        if (isActive) {
          setIsLoadingPreview(false);
        }
      }
    };

    void loadPreview();

    return () => {
      isActive = false;
    };
  }, [
    dateValidation.valid,
    startDate,
    endDate,
    removeEmptyProjects,
    ignoredProjectIds,
    projects,
    budgets,
    previewRefreshKey,
    previewDeleteTasksByDateRange,
  ]);

  const handleConfirmDelete = async () => {
    if (isMutatingRef.current || !dateValidation.valid) {
      return;
    }

    isMutatingRef.current = true;
    setIsDeleting(true);

    try {
      const deletedPlan = await deleteTasksByDateRange({
        startDate: startDate || null,
        endDate,
        removeEmptyProjects,
        ignoredProjectIds,
      });

      setIsConfirmModalOpen(false);
      setPreviewRefreshKey((current) => current + 1);

      const summaryParts = [
        `${deletedPlan.totalTasksToDelete} ${pluralize(deletedPlan.totalTasksToDelete, "task")}`,
        `${deletedPlan.totalBudgetsToDelete} ${pluralize(deletedPlan.totalBudgetsToDelete, "budget")}`,
      ];
      if (deletedPlan.totalProjectsToDelete > 0) {
        summaryParts.push(
          `${deletedPlan.totalProjectsToDelete} empty ${pluralize(deletedPlan.totalProjectsToDelete, "project")}`,
        );
      }

      notifications.show({
        message: `Deleted ${summaryParts.join(", ")}.`,
        color: "green",
        "data-testid": "toast-cleanup-success",
      });
    } catch {
      notifications.show({
        message: "Failed to delete tasks. Please try again.",
        color: "red",
        "data-testid": "toast-cleanup-error",
      });
    } finally {
      isMutatingRef.current = false;
      setIsDeleting(false);
    }
  };

  const totalTasksToDelete = plan?.totalTasksToDelete ?? 0;
  const totalBudgetsToDelete = plan?.totalBudgetsToDelete ?? 0;
  const totalProjectsToDelete = plan?.totalProjectsToDelete ?? 0;

  const isDeleteDisabled =
    !dateValidation.valid ||
    (totalTasksToDelete === 0 &&
      totalBudgetsToDelete === 0 &&
      totalProjectsToDelete === 0) ||
    isLoadingPreview ||
    isDeleting;

  return (
    <Stack data-testid="data-cleanup-page" gap="md">
      <Text fw={700}>Data Cleanup</Text>

      <Alert
        variant="outline"
        color="yellow"
        title="Important Note"
        icon={<IconInfoCircle />}
      >
        Before deleting tasks or projects, consider creating a backup on the
        Import &amp; Export Data page.
      </Alert>

      <Paper withBorder p="sm" radius="sm">
        <Stack gap="sm">
          <Group align="flex-start" wrap="wrap" gap="sm">
            <TextInput
              type="date"
              label="Start Date (optional)"
              value={startDate}
              onChange={(event) => setStartDate(event.currentTarget.value)}
              error={startDateError}
              data-testid="cleanup-input-start-date"
              w={200}
            />
            <TextInput
              type="date"
              label="End Date"
              withAsterisk
              value={endDate}
              onChange={(event) => setEndDate(event.currentTarget.value)}
              onBlur={() => setHasTouchedEndDate(true)}
              error={endDateError}
              data-testid="cleanup-input-end-date"
              w={200}
            />
          </Group>

          <MultiSelect
            data-testid="cleanup-ignore-projects"
            label="Ignore projects"
            placeholder="Select projects to exclude from cleanup"
            data={projectOptions}
            value={ignoredProjectIds}
            onChange={setIgnoredProjectIds}
            searchable
            clearable
          />

          <Checkbox
            data-testid="cleanup-checkbox-remove-empty-projects"
            label="Remove empty projects"
            description="Also delete projects with no remaining tasks (including existing empty projects). Any existing budgets belonging to those deleted projects are deleted as well."
            checked={removeEmptyProjects}
            onChange={(event) =>
              setRemoveEmptyProjects(event.currentTarget.checked)
            }
          />
        </Stack>
      </Paper>

      {displayedValidationError && (
        <Alert
          color="red"
          variant="light"
          data-testid="cleanup-validation-error"
        >
          {displayedValidationError}
        </Alert>
      )}

      {!dateValidation.valid && !displayedValidationError && (
        <Text c="dimmed" data-testid="cleanup-empty-date-hint">
          Select an end date to preview tasks, budgets, and projects eligible
          for deletion.
        </Text>
      )}

      <Group justify="space-between" align="center" wrap="wrap" gap="sm">
        <Group gap="md">
          <Text size="sm" fw={600} data-testid="cleanup-summary-tasks-count">
            Tasks to delete: {totalTasksToDelete}
          </Text>
          <Text size="sm" fw={600} data-testid="cleanup-summary-budgets-count">
            Budgets to delete: {totalBudgetsToDelete}
          </Text>
          <Text size="sm" fw={600} data-testid="cleanup-summary-projects-count">
            Projects to delete: {totalProjectsToDelete}
          </Text>
        </Group>

        <Button
          color="red"
          data-testid="button-open-delete-modal"
          disabled={isDeleteDisabled}
          onClick={() => setIsConfirmModalOpen(true)}
        >
          Delete Matching Data
        </Button>
      </Group>

      {dateValidation.valid &&
        plan &&
        plan.affectedProjects.length === 0 &&
        !isLoadingPreview && (
          <Text c="dimmed" data-testid="cleanup-no-matches">
            No tasks, budgets, or empty projects match the selected date range
            and filters.
          </Text>
        )}

      {dateValidation.valid && plan && plan.affectedProjects.length > 0 && (
        <Table
          striped
          highlightOnHover
          withTableBorder
          data-testid="cleanup-overview-table"
        >
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Project</Table.Th>
              <Table.Th>Tasks to Delete</Table.Th>
              <Table.Th>Remaining Tasks</Table.Th>
              <Table.Th>Budgets to Delete</Table.Th>
              <Table.Th>Project Action</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {plan.affectedProjects.map((row) => (
              <Table.Tr
                key={row.projectId}
                data-testid={`cleanup-row-${row.projectId}`}
              >
                <Table.Td>{row.projectName}</Table.Td>
                <Table.Td
                  data-testid={`cleanup-row-delete-count-${row.projectId}`}
                >
                  {row.tasksToDeleteCount}
                </Table.Td>
                <Table.Td
                  data-testid={`cleanup-row-remaining-count-${row.projectId}`}
                >
                  {row.remainingTaskCount}
                </Table.Td>
                <Table.Td
                  data-testid={`cleanup-row-budget-delete-count-${row.projectId}`}
                >
                  {row.budgetsToDeleteCount}
                </Table.Td>
                <Table.Td>
                  <Badge
                    color={row.willDeleteProject ? "red" : "gray"}
                    variant="light"
                    data-testid={`cleanup-project-action-${row.projectId}`}
                  >
                    {row.willDeleteProject ? "Will be deleted" : "Keep project"}
                  </Badge>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}

      <Modal
        opened={isConfirmModalOpen}
        onClose={() => {
          if (!isDeleting) {
            setIsConfirmModalOpen(false);
          }
        }}
        title="Confirm Data Cleanup"
        closeOnClickOutside={!isDeleting}
        closeOnEscape={!isDeleting}
      >
        <Stack gap="md" data-testid="cleanup-confirm-modal">
          <Text size="sm">
            You are about to permanently delete{" "}
            <strong data-testid="cleanup-confirm-tasks-count">
              {totalTasksToDelete}
            </strong>{" "}
            {pluralize(totalTasksToDelete, "task")},{" "}
            <strong data-testid="cleanup-confirm-budgets-count">
              {totalBudgetsToDelete}
            </strong>{" "}
            {pluralize(totalBudgetsToDelete, "budget")}
            {totalProjectsToDelete > 0 && (
              <>
                , and{" "}
                <strong data-testid="cleanup-confirm-projects-count">
                  {totalProjectsToDelete}
                </strong>{" "}
                empty {pluralize(totalProjectsToDelete, "project")} (along with
                any remaining budgets of those projects)
              </>
            )}
            .
          </Text>
          <Alert color="red" variant="light">
            This action cannot be undone.
          </Alert>
          <Group justify="flex-end" gap="sm">
            <Button
              variant="default"
              data-testid="button-cancel-cleanup"
              onClick={() => setIsConfirmModalOpen(false)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              color="red"
              data-testid="button-confirm-cleanup"
              loading={isDeleting}
              onClick={() => void handleConfirmDelete()}
            >
              Confirm Delete
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
