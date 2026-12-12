import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { labelApi, projectApi, savedViewApi, stageApi, taskApi, workspaceApi } from '../../../api/endpoints';
import { useConfirm } from '../../../components/ConfirmDialog';
import type {
  ActivityLogItem,
  Comment,
  LabelItem,
  Project,
  ProjectStage,
  SavedBoardView,
  Task,
  TaskPriority,
  WorkspaceMember,
} from '../../../types';

export function useProjectBoard(projectId: string | undefined, taskId: string | undefined) {
  const navigate = useNavigate();
  const confirm = useConfirm();

  const [project, setProject] = useState<Project | null>(null);
  const [stages, setStages] = useState<ProjectStage[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [projectLabels, setProjectLabels] = useState<LabelItem[]>([]);
  const [savedViews, setSavedViews] = useState<SavedBoardView[]>([]);
  const [deletedTasks, setDeletedTasks] = useState<Task[]>([]);
  const [loadingTrash, setLoadingTrash] = useState(false);
  const [lastDeletedTask, setLastDeletedTask] = useState<{ id: string; title: string; taskKey?: string } | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const [loading, setLoading] = useState(true);

  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [taskActivities, setTaskActivities] = useState<ActivityLogItem[]>([]);
  const [loadingActivities, setLoadingActivities] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const activeModalTaskIdRef = useRef<string | null>(null);

  const loadData = useCallback(
    async (silent = false) => {
      if (!projectId) return;
      try {
        if (!silent) setLoading(true);
        const proj = await projectApi.get(projectId);
        setProject(proj);

        const loadAllProjectTasks = async () => {
          const allTasks: Task[] = [];
          let page = 0;
          let last = false;
          while (!last) {
            const res = await taskApi.list(projectId, undefined, undefined, page, 100);
            allTasks.push(...res.content);
            last = res.last;
            page += 1;
          }
          return allTasks;
        };

        const [stageRes, allTasks, memRes, labelsRes, viewsRes] = await Promise.all([
          stageApi.list(projectId),
          loadAllProjectTasks(),
          workspaceApi.listMembers(proj.workspaceId),
          labelApi.listForProject(projectId).catch(() => []),
          savedViewApi.list(projectId).catch(() => []),
        ]);
        setStages(stageRes);
        setTasks(allTasks);
        setMembers(memRes.content);
        setProjectLabels(labelsRes);
        setSavedViews(viewsRes);

        setSelectedTask((prevSelected) => {
          if (!prevSelected) return null;
          const fresh = allTasks.find((t) => t.id === prevSelected.id);
          return fresh || prevSelected;
        });
      } catch {
        // ignore transient fetch errors
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [projectId]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const handleBoardUpdated = () => loadData(true);
    window.addEventListener('board:updated', handleBoardUpdated);
    return () => window.removeEventListener('board:updated', handleBoardUpdated);
  }, [loadData]);

  const hydrateTaskModal = useCallback(async (task: Task) => {
    activeModalTaskIdRef.current = task.id;
    setSelectedTask(task);
    setComments([]);
    setTaskActivities([]);
    setErrorBanner(null);
    try {
      const res = await taskApi.listComments(task.id);
      if (activeModalTaskIdRef.current === task.id) {
        setComments(res.content);
      }
    } catch {
      if (activeModalTaskIdRef.current === task.id) {
        setComments([]);
      }
    }
  }, []);

  const openTaskDetails = useCallback(
    async (task: Task) => {
      const hydratePromise = hydrateTaskModal(task);
      if (projectId && taskId !== task.id) {
        navigate(`/projects/${projectId}/tasks/${task.id}`);
      }
      await hydratePromise;
    },
    [hydrateTaskModal, navigate, projectId, taskId]
  );

  const closeTaskDetails = useCallback(() => {
    activeModalTaskIdRef.current = null;
    if (projectId && taskId) {
      navigate(`/projects/${projectId}`);
      return;
    }
    setSelectedTask(null);
    setComments([]);
  }, [navigate, projectId, taskId]);

  useEffect(() => {
    if (loading || !projectId) return;
    if (!taskId) {
      activeModalTaskIdRef.current = null;
      if (selectedTask) {
        setSelectedTask(null);
        setComments([]);
      }
      return;
    }
    if (selectedTask?.id === taskId) return;

    const match = tasks.find((t) => t.id === taskId);
    if (match) {
      hydrateTaskModal(match);
    } else {
      taskApi
        .get(taskId)
        .then((fetched) => {
          if (fetched.projectId === projectId) {
            hydrateTaskModal(fetched);
          } else {
            setErrorBanner('Task does not belong to this project.');
            navigate(`/projects/${projectId}`, { replace: true });
          }
        })
        .catch(() => {
          setErrorBanner('Task not found.');
          navigate(`/projects/${projectId}`, { replace: true });
        });
    }
  }, [projectId, taskId, loading, tasks, selectedTask, hydrateTaskModal, navigate]);

  const syncSelectedTask = (updated: Task) => {
    if (selectedTask && selectedTask.id === updated.id) {
      setSelectedTask(updated);
    }
  };

  const handleCreateStage = async (name: string, done: boolean) => {
    if (!projectId) return;
    setErrorBanner(null);
    try {
      await stageApi.create(projectId, { name, done });
      await loadData(true);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to create stage');
      throw err;
    }
  };

  const handleSaveStage = async (stageId: string, name: string, done: boolean) => {
    setErrorBanner(null);
    try {
      await stageApi.update(stageId, { name, done });
      await loadData(true);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update stage');
      throw err;
    }
  };

  const handleMoveStage = async (index: number, direction: -1 | 1) => {
    if (!projectId) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= stages.length) return;
    const reordered = [...stages];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    setStages(reordered);
    setErrorBanner(null);
    try {
      await stageApi.reorder(projectId, reordered.map((s) => s.id));
      await loadData(true);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to reorder stages');
      await loadData(true);
    }
  };

  const handleDeleteStage = async (stage: ProjectStage) => {
    const countInStage = tasks.filter((t) => t.stageId === stage.id).length;
    if (countInStage > 0) {
      setErrorBanner(`Move or delete the ${countInStage} task(s) in "${stage.name}" before removing this stage.`);
      return;
    }
    const ok = await confirm({
      title: 'Delete Stage',
      message: `Are you sure you want to delete stage "${stage.name}"?`,
      confirmLabel: 'Delete Stage',
    });
    if (!ok) return;
    setErrorBanner(null);
    try {
      await stageApi.delete(stage.id);
      await loadData(true);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to delete stage');
    }
  };

  const handleCreateTask = async (payload: {
    title: string;
    description: string;
    priority: TaskPriority;
    assigneeId?: string;
    dueDate?: string;
    stageId?: string;
  }) => {
    if (!projectId) return;
    await taskApi.create(projectId, payload);
    await loadData(true);
  };

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  const handleStageChange = async (
    targetTaskId: string,
    targetStageId: string,
    version: number,
    targetPosition?: number
  ) => {
    const targetStage = stages.find((s) => s.id === targetStageId);
    if (!targetStage) return;
    setErrorBanner(null);
    setTasks((prev) =>
      prev.map((t) =>
        t.id === targetTaskId
          ? {
              ...t,
              stageId: targetStage.id,
              status: targetStage.name,
              stageDone: targetStage.done,
              ...(targetPosition !== undefined ? { position: targetPosition } : {}),
            }
          : t
      )
    );
    try {
      const updated = await taskApi.updateStatus(targetTaskId, {
        stageId: targetStage.id,
        status: targetStage.name,
        version,
        ...(targetPosition !== undefined ? { targetPosition } : {}),
      });
      setTasks((prev) => prev.map((t) => (t.id === targetTaskId ? updated : t)));
      syncSelectedTask(updated);
      await loadData(true);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to move task');
      await loadData(true);
    }
  };

  const handleReorderStageTasks = async (stageId: string, orderedTaskIds: string[]) => {
    if (!projectId || orderedTaskIds.length === 0) return;
    setErrorBanner(null);
    const posById = new Map<string, number>();
    orderedTaskIds.forEach((tid, index) => posById.set(tid, index));
    setTasks((prev) =>
      prev.map((t) =>
        t.stageId === stageId && posById.has(t.id) ? { ...t, position: posById.get(t.id)! } : t
      )
    );
    try {
      await taskApi.reorder(projectId, stageId, orderedTaskIds);
      await loadData(true);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to reorder tasks');
      await loadData(true);
    }
  };

  const handleAssigneeChange = async (targetTaskId: string, assigneeId: string | null, version: number) => {
    setErrorBanner(null);
    try {
      const updated = await taskApi.assign(targetTaskId, assigneeId, version);
      syncSelectedTask(updated);
      await loadData(true);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update assignee');
      await loadData(true);
    }
  };

  const handleUpdateTaskFields = async (
    task: Task,
    overrides: Partial<{
      title: string;
      description: string;
      priority: TaskPriority;
      dueDate: string | undefined;
    }>
  ) => {
    setErrorBanner(null);
    try {
      const updated = await taskApi.update(task.id, {
        title: overrides.title ?? task.title,
        description: overrides.description ?? task.description,
        status: task.status,
        stageId: task.stageId || undefined,
        priority: overrides.priority ?? task.priority,
        dueDate: 'dueDate' in overrides ? overrides.dueDate : task.dueDate,
        version: task.version,
      });
      syncSelectedTask(updated);
      await loadData(true);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update task');
      await loadData(true);
      throw err;
    }
  };

  const handleDeleteTask = async (targetTaskId: string) => {
    const victim = tasks.find((t) => t.id === targetTaskId) || selectedTask;
    const ok = await confirm({
      title: 'Move Task to Trash',
      message:
        'This task will be moved to the project Trash. You can undo right after deleting or restore it later from Trash.',
      confirmLabel: 'Move to Trash',
    });
    if (!ok) return;
    await taskApi.delete(targetTaskId);
    closeTaskDetails();
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    if (victim) {
      setLastDeletedTask({ id: victim.id, title: victim.title, taskKey: victim.taskKey });
      undoTimerRef.current = window.setTimeout(() => {
        setLastDeletedTask(null);
        undoTimerRef.current = null;
      }, 8000);
    }
    await loadData(true);
  };

  const dismissUndoDelete = () => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setLastDeletedTask(null);
  };

  const handleUndoDelete = async () => {
    if (!lastDeletedTask) return;
    const restoreId = lastDeletedTask.id;
    dismissUndoDelete();
    try {
      await taskApi.restore(restoreId);
      await loadData(true);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to restore task');
    }
  };

  const loadTrash = useCallback(async () => {
    if (!projectId) return;
    try {
      setLoadingTrash(true);
      const list = await taskApi.listTrash(projectId);
      setDeletedTasks(list);
    } catch {
      setDeletedTasks([]);
    } finally {
      setLoadingTrash(false);
    }
  }, [projectId]);

  const handleRestoreTask = async (targetTaskId: string) => {
    await taskApi.restore(targetTaskId);
    setDeletedTasks((prev) => prev.filter((t) => t.id !== targetTaskId));
    await loadData(true);
  };

  const handlePermanentDeleteTask = async (targetTaskId: string) => {
    const ok = await confirm({
      title: 'Permanently Delete Task',
      message: 'This cannot be undone. All comments, subtasks, and attachments on this task will be erased.',
      confirmLabel: 'Delete Forever',
    });
    if (!ok) return;
    await taskApi.permanentDelete(targetTaskId);
    setDeletedTasks((prev) => prev.filter((t) => t.id !== targetTaskId));
  };

  const handleCreateSavedView = async (name: string, filtersJson: string) => {
    if (!projectId) return;
    const created = await savedViewApi.create(projectId, { name, filtersJson });
    setSavedViews((prev) => [...prev, created]);
  };

  const handleDeleteSavedView = async (viewId: string) => {
    await savedViewApi.delete(viewId);
    setSavedViews((prev) => prev.filter((v) => v.id !== viewId));
  };

  const handleToggleWatch = async () => {
    if (!selectedTask) return;
    const updated = selectedTask.watching
      ? await taskApi.unwatch(selectedTask.id)
      : await taskApi.watch(selectedTask.id);
    syncSelectedTask(updated);
    setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
  };

  const handleCloneTask = async () => {
    if (!selectedTask) return;
    const cloned = await taskApi.clone(selectedTask.id);
    await loadData(true);
    await openTaskDetails(cloned);
  };

  const loadTaskActivities = async (targetTaskId: string) => {
    try {
      setLoadingActivities(true);
      const res = await taskApi.listActivities(targetTaskId, 0, 50);
      setTaskActivities(res.content);
    } catch {
      setTaskActivities([]);
    } finally {
      setLoadingActivities(false);
    }
  };

  const handleAddComment = async (content: string, parentCommentId?: string | null) => {
    if (!selectedTask || !content.trim()) return;
    await taskApi.addComment(selectedTask.id, content.trim(), parentCommentId);
    const res = await taskApi.listComments(selectedTask.id);
    setComments(res.content);
  };

  const handleUpdateComment = async (commentId: string, content: string) => {
    if (!selectedTask || !content.trim()) return;
    await taskApi.updateComment(commentId, content.trim());
    const res = await taskApi.listComments(selectedTask.id);
    setComments(res.content);
  };

  const handleDeleteComment = async (commentId: string) => {
    const ok = await confirm({
      title: 'Delete Comment',
      message: 'Are you sure you want to delete this comment? This action cannot be undone.',
      confirmLabel: 'Delete Comment',
    });
    if (!ok) return;
    await taskApi.deleteComment(commentId);
    if (selectedTask) {
      const res = await taskApi.listComments(selectedTask.id);
      setComments(res.content);
    }
  };

  const handleToggleReaction = async (commentId: string, emoji: string) => {
    const updatedReactions = await taskApi.toggleCommentReaction(commentId, emoji);
    setComments((prev) =>
      prev.map((c) => (c.id === commentId ? { ...c, reactions: updatedReactions } : c))
    );
  };

  return {
    project,
    setProject,
    stages,
    tasks,
    members,
    projectLabels,
    savedViews,
    deletedTasks,
    loadingTrash,
    lastDeletedTask,
    loading,
    selectedTask,
    comments,
    taskActivities,
    loadingActivities,
    errorBanner,
    setErrorBanner,
    loadData,
    openTaskDetails,
    closeTaskDetails,
    handleCreateStage,
    handleSaveStage,
    handleMoveStage,
    handleDeleteStage,
    handleCreateTask,
    handleStageChange,
    handleReorderStageTasks,
    handleAssigneeChange,
    handleUpdateTaskFields,
    handleDeleteTask,
    dismissUndoDelete,
    handleUndoDelete,
    loadTrash,
    handleRestoreTask,
    handlePermanentDeleteTask,
    handleCreateSavedView,
    handleDeleteSavedView,
    handleToggleWatch,
    handleCloneTask,
    loadTaskActivities,
    handleAddComment,
    handleUpdateComment,
    handleDeleteComment,
    handleToggleReaction,
  };
}
