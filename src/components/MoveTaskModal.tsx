import { Project } from "@/models/Project";
import { useEffortumStore } from "@/store";
import {
  Alert,
  Button,
  Group,
  Loader,
  Modal,
  Select,
  Stack,
  Text,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useCallback, useEffect, useMemo, useState } from "react";

const DUPLICATE_TASK_ERROR_MESSAGE =
  "The target project already contains a task with the same name of the task you want to move. Rename either task and try again.";

interface MoveTaskModalProps {
  sourceProject: Project | null;
  taskComment: string | null;
  onClose: () => void;
  onMoved?: () => void | Promise<void>;
}

export function MoveTaskModal({
  sourceProject,
  taskComment,
  onClose,
  onMoved,
}: MoveTaskModalProps) {
  const projects = useEffortumStore((state) => state.projects);
  const getUniqueTaskCommentsForProject = useEffortumStore(
    (state) => state.getUniqueTaskCommentsForProject,
  );
  const moveTaskCommentToProject = useEffortumStore(
    (state) => state.moveTaskCommentToProject,
  );

  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [hasConflict, setHasConflict] = useState(false);
  const [isCheckingConflict, setIsCheckingConflict] = useState(false);
  const [isMoving, setIsMoving] = useState(false);

  const targetOptions = useMemo(
    () =>
      projects
        .filter((project) => project.id !== sourceProject?.id)
        .sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
        )
        .map((project) => ({
          value: project.id,
          label: project.name,
        })),
    [projects, sourceProject?.id],
  );

  const resetSelection = useCallback(() => {
    setSelectedTargetId(null);
    setHasConflict(false);
    setIsCheckingConflict(false);
  }, []);

  useEffect(() => {
    resetSelection();
  }, [sourceProject?.id, taskComment, resetSelection]);

  useEffect(() => {
    let isActive = true;

    const checkConflict = async () => {
      if (!sourceProject || !taskComment || !selectedTargetId) {
        setHasConflict(false);
        setIsCheckingConflict(false);
        return;
      }

      setIsCheckingConflict(true);
      try {
        const targetComments =
          await getUniqueTaskCommentsForProject(selectedTargetId);
        if (isActive) {
          const normalizedTaskComment = taskComment.trim();
          setHasConflict(
            targetComments.some(
              (comment) => comment.trim() === normalizedTaskComment,
            ),
          );
        }
      } catch {
        if (isActive) {
          setHasConflict(false);
        }
      } finally {
        if (isActive) {
          setIsCheckingConflict(false);
        }
      }
    };

    void checkConflict();

    return () => {
      isActive = false;
    };
  }, [
    sourceProject,
    taskComment,
    selectedTargetId,
    getUniqueTaskCommentsForProject,
  ]);

  const handleClose = () => {
    if (isMoving) {
      return;
    }
    resetSelection();
    onClose();
  };

  const handleConfirmMove = async () => {
    if (
      !sourceProject ||
      !taskComment ||
      !selectedTargetId ||
      hasConflict ||
      isMoving
    ) {
      return;
    }

    setIsMoving(true);
    try {
      await moveTaskCommentToProject(
        sourceProject.id,
        selectedTargetId,
        taskComment,
      );

      notifications.show({
        message: "Task moved successfully!",
        "data-testid": "toast-move-task-success",
      });

      await onMoved?.();
      resetSelection();
      onClose();
    } catch (error) {
      const isDuplicate =
        error instanceof Error &&
        error.message === "TASK_ALREADY_EXISTS_IN_TARGET";

      if (isDuplicate) {
        setHasConflict(true);
      }

      notifications.show({
        message: isDuplicate
          ? DUPLICATE_TASK_ERROR_MESSAGE
          : "Failed to move task. Please try again.",
        color: "red",
        "data-testid": isDuplicate
          ? "toast-move-task-error-duplicate"
          : "toast-move-task-error-generic",
      });
    } finally {
      setIsMoving(false);
    }
  };

  if (!sourceProject || !taskComment) {
    return null;
  }

  const isConfirmDisabled =
    targetOptions.length === 0 ||
    !selectedTargetId ||
    isCheckingConflict ||
    hasConflict ||
    isMoving;

  return (
    <Modal
      opened
      onClose={handleClose}
      title="Move Task"
      closeOnClickOutside={!isMoving}
      closeOnEscape={!isMoving}
    >
      <div data-testid="modal-move-task">
        <Stack gap="md">
          <Text size="sm" data-testid="text-move-task-summary">
            Move task{" "}
            <Text span fw={700}>
              "{taskComment}"
            </Text>{" "}
            from{" "}
            <Text span fw={700}>
              "{sourceProject.name}"
            </Text>{" "}
            to another project.
          </Text>

          {targetOptions.length === 0 ? (
            <Text size="sm" c="dimmed" data-testid="text-no-other-projects">
              No other projects available to move this task to.
            </Text>
          ) : (
            <Select
              label="Target Project"
              placeholder="Select target project"
              data={targetOptions}
              value={selectedTargetId}
              onChange={setSelectedTargetId}
              searchable
              clearable
              disabled={isMoving}
              clearButtonProps={{
                "aria-label": "Clear target project",
              }}
              data-testid="select-target-project"
            />
          )}

          {isCheckingConflict && (
            <Group gap="xs">
              <Loader size="xs" />
              <Text size="xs" c="dimmed">
                Checking target project tasks...
              </Text>
            </Group>
          )}

          {selectedTargetId && !isCheckingConflict && hasConflict && (
            <Alert
              color="red"
              variant="light"
              data-testid="alert-move-task-conflict"
            >
              {DUPLICATE_TASK_ERROR_MESSAGE}
            </Alert>
          )}

          <Group justify="flex-end" gap="sm">
            <Button
              variant="default"
              onClick={handleClose}
              data-testid="button-cancel-move-task"
              disabled={isMoving}
            >
              Cancel
            </Button>
            <Button
              onClick={handleConfirmMove}
              data-testid="button-confirm-move-task"
              loading={isMoving}
              disabled={isConfirmDisabled}
            >
              Move Task
            </Button>
          </Group>
        </Stack>
      </div>
    </Modal>
  );
}
