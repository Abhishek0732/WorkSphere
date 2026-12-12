import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { labelApi, projectApi, stageApi, taskApi, workspaceApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { EditProjectModal } from './EditProjectModal';
import { ProjectTeamModal } from './ProjectTeamModal';
import { TaskExtrasPanel } from './TaskExtrasPanel';
import { ProjectCalendarView, ProjectListView } from './ProjectViews';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { UserAvatar } from '../../components/UserAvatar';
import { ProjectBoardSkeleton } from '../../components/Skeletons';
import { AssigneeDropdown, CustomSelect } from '../../components/TaskDetailControls';
import { useConfirm } from '../../components/ConfirmDialog';
import type {
  ActivityLogItem,
  Comment,
  LabelItem,
  Project,
  ProjectStage,
  Task,
  TaskPriority,
  WorkspaceMember,
} from '../../types';
import {
  Plus,
  Clock,
  UserPlus,
  UserCheck,
  MessageSquare,
  Building2,
  Trash2,
  X,
  AlertCircle,
  Pencil,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns3,
  CheckCircle2,
  Search,
  Link2,
  Users,
  Eye,
  EyeOff,
  CopyPlus,
  LayoutGrid,
  List as ListIcon,
  Calendar as CalendarIcon,
  History,
  Reply,
  AlertTriangle,
} from 'lucide-react';
import { RichCommentEditor } from '../comments/RichCommentEditor';
import { RichCommentContent, stripMarkdown } from '../comments/RichCommentContent';
import { RichTextEditor } from '../../components/RichTextEditor';

const getPriorityBadge = (priority: TaskPriority) => {
  switch (priority) {
    case 'URGENT':
      return 'bg-rose-100 text-rose-700 border border-rose-200';
    case 'HIGH':
      return 'bg-amber-100 text-amber-700 border border-amber-200';
    case 'MEDIUM':
      return 'bg-blue-100 text-blue-700 border border-blue-200';
    case 'LOW':
    default:
      return 'bg-slate-100 text-slate-700 border border-slate-200';
  }
};

export const ProjectDetailsPage: React.FC = () => {
  const { id, taskId } = useParams<{ id: string; taskId?: string }>();
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const confirm = useConfirm();

  const [project, setProject] = useState<Project | null>(null);
  const [isEditProjectModalOpen, setIsEditProjectModalOpen] = useState(false);
  const [stages, setStages] = useState<ProjectStage[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [projectLabels, setProjectLabels] = useState<LabelItem[]>([]);
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'board' | 'list' | 'calendar'>('board');
  const [loading, setLoading] = useState(true);

  // Stage creation & editing state
  const [isAddingStage, setIsAddingStage] = useState(false);
  const [newStageName, setNewStageName] = useState('');
  const [newStageDone, setNewStageDone] = useState(false);
  const [isSavingStage, setIsSavingStage] = useState(false);

  const [editingStageId, setEditingStageId] = useState<string | null>(null);
  const [editStageName, setEditStageName] = useState('');
  const [editStageDone, setEditStageDone] = useState(false);

  // New task modal
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('MEDIUM');
  const [taskAssignee, setTaskAssignee] = useState<string>('');
  const [taskDueDate, setTaskDueDate] = useState<string>('');
  const [taskStageId, setTaskStageId] = useState<string>('');

  // Selected task detail modal
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  useDocumentTitle(
    selectedTask && project && project.id === id
      ? `${selectedTask.title} - ${project.name}`
      : project && project.id === id
        ? project.name
        : 'Project Board'
  );
  const [comments, setComments] = useState<Comment[]>([]);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [replyToComment, setReplyToComment] = useState<Comment | null>(null);
  const [modalFeedTab, setModalFeedTab] = useState<'comments' | 'history'>('comments');
  const [taskActivities, setTaskActivities] = useState<ActivityLogItem[]>([]);
  const [loadingActivities, setLoadingActivities] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Jira-style inline editing for task title and description
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [isEditingDesc, setIsEditingDesc] = useState(false);
  const [editDesc, setEditDesc] = useState('');
  const [isSavingDetails, setIsSavingDetails] = useState(false);

  // Drag-and-drop state
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverStageId, setDragOverStageId] = useState<string | null>(null);

  // Board search & filter state
  const [boardSearch, setBoardSearch] = useState('');
  const [boardPriority, setBoardPriority] = useState<TaskPriority | ''>('');
  const [boardAssignee, setBoardAssignee] = useState('');
  const [boardLabelId, setBoardLabelId] = useState('');
  const [boardOverdueOnly, setBoardOverdueOnly] = useState(false);
  const [boardHideDone, setBoardHideDone] = useState(false);

  const loadData = async (silent = false) => {
    if (!id) return;
    try {
      if (!silent) setLoading(true);
      const proj = await projectApi.get(id);
      setProject(proj);

      const loadAllProjectTasks = async () => {
        const allTasks: Task[] = [];
        let page = 0;
        let last = false;
        while (!last) {
          const res = await taskApi.list(id, undefined, undefined, page, 100);
          allTasks.push(...res.content);
          last = res.last;
          page += 1;
        }
        return allTasks;
      };

      const [stageRes, allTasks, memRes, labelsRes] = await Promise.all([
        stageApi.list(id),
        loadAllProjectTasks(),
        workspaceApi.listMembers(proj.workspaceId),
        labelApi.listForProject(id).catch(() => []),
      ]);
      setStages(stageRes);
      setTasks(allTasks);
      setMembers(memRes.content);
      setProjectLabels(labelsRes);

      setSelectedTask((prevSelected) => {
        if (!prevSelected) return null;
        const fresh = allTasks.find((t) => t.id === prevSelected.id);
        return fresh || prevSelected;
      });
    } catch {
      // ignore
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [id]);

  useEffect(() => {
    const handleBoardUpdated = () => {
      loadData(true);
    };
    window.addEventListener('board:updated', handleBoardUpdated);
    return () => window.removeEventListener('board:updated', handleBoardUpdated);
  }, [id]);

  const syncSelectedTask = (updated: Task) => {
    if (selectedTask && selectedTask.id === updated.id) {
      setSelectedTask(updated);
      setEditTitle(updated.title);
      setEditDesc(updated.description || '');
    }
  };

  // Stage Management Handlers
  const handleCreateStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !newStageName.trim() || isSavingStage) return;
    setErrorBanner(null);
    setIsSavingStage(true);
    try {
      await stageApi.create(id, {
        name: newStageName.trim(),
        done: newStageDone,
      });
      setNewStageName('');
      setNewStageDone(false);
      setIsAddingStage(false);
      await loadData(true);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to create stage');
    } finally {
      setIsSavingStage(false);
    }
  };

  const startEditStage = (stage: ProjectStage) => {
    setEditingStageId(stage.id);
    setEditStageName(stage.name);
    setEditStageDone(stage.done);
  };

  const handleSaveStage = async (stageId: string) => {
    if (!editStageName.trim() || isSavingStage) return;
    setErrorBanner(null);
    setIsSavingStage(true);
    try {
      await stageApi.update(stageId, {
        name: editStageName.trim(),
        done: editStageDone,
      });
      setEditingStageId(null);
      await loadData(true);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update stage');
    } finally {
      setIsSavingStage(false);
    }
  };

  const handleMoveStage = async (index: number, direction: -1 | 1) => {
    if (!id) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= stages.length) return;

    const reordered = [...stages];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    setStages(reordered);
    setErrorBanner(null);
    try {
      await stageApi.reorder(
        id,
        reordered.map((s) => s.id)
      );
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

  // Task Handlers
  const openCreateTaskModal = (preferredStageId?: string) => {
    if (stages.length === 0) {
      setIsAddingStage(true);
      setErrorBanner('Add at least one stage before creating a task.');
      return;
    }
    setErrorBanner(null);
    setTaskStageId(preferredStageId || stages[0].id);
    setIsTaskModalOpen(true);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    try {
      await taskApi.create(id, {
        title: taskTitle,
        description: taskDesc,
        priority: taskPriority,
        assigneeId: taskAssignee || undefined,
        dueDate: taskDueDate ? new Date(taskDueDate).toISOString() : undefined,
        stageId: taskStageId || stages[0]?.id,
      });

      setTaskTitle('');
      setTaskDesc('');
      setTaskAssignee('');
      setTaskDueDate('');
      setIsTaskModalOpen(false);
      await loadData(true);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to create task');
    }
  };

  const handleStageChange = async (taskId: string, targetStageId: string, version: number) => {
    const targetStage = stages.find((s) => s.id === targetStageId);
    if (!targetStage) return;

    setErrorBanner(null);
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId ? { ...t, stageId: targetStage.id, status: targetStage.name } : t
      )
    );

    try {
      const updated = await taskApi.updateStatus(taskId, {
        stageId: targetStage.id,
        status: targetStage.name,
        version,
      });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
      syncSelectedTask(updated);
      await loadData(true);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to move task');
      await loadData(true);
    }
  };

  const handleTaskDragStart = (e: React.DragEvent<HTMLDivElement>, task: Task) => {
    setDraggedTaskId(task.id);
    e.dataTransfer.setData('text/plain', task.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleTaskDragEnd = () => {
    setDraggedTaskId(null);
    setDragOverStageId(null);
  };

  const handleColumnDragOver = (e: React.DragEvent<HTMLDivElement>, stageId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverStageId !== stageId) {
      setDragOverStageId(stageId);
    }
  };

  const handleColumnDragLeave = (e: React.DragEvent<HTMLDivElement>, stageId: string) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setDragOverStageId((prev) => (prev === stageId ? null : prev));
    }
  };

  const handleColumnDrop = async (e: React.DragEvent<HTMLDivElement>, targetStage: ProjectStage) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
    setDraggedTaskId(null);
    setDragOverStageId(null);

    if (!taskId) return;
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.stageId === targetStage.id) return;

    await handleStageChange(task.id, targetStage.id, task.version);
  };

  const handleAssigneeChange = async (taskId: string, assigneeId: string | null, version: number) => {
    setErrorBanner(null);
    try {
      const updated = await taskApi.assign(taskId, assigneeId, version);
      syncSelectedTask(updated);
      await loadData(true);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update assignee');
      await loadData(true);
    }
  };

  const updateTaskFields = async (
    task: Task,
    overrides: Partial<{
      title: string;
      description: string;
      priority: TaskPriority;
      dueDate: string | undefined;
    }>
  ) => {
    setErrorBanner(null);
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
    return updated;
  };

  const handlePriorityChange = async (task: Task, newPriority: TaskPriority) => {
    try {
      await updateTaskFields(task, { priority: newPriority });
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update priority');
      await loadData(true);
    }
  };

  const handleDueDateChange = async (task: Task, newDueDate: string) => {
    try {
      await updateTaskFields(task, {
        dueDate: newDueDate ? new Date(newDueDate).toISOString() : undefined,
      });
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update due date');
      await loadData(true);
    }
  };

  const handleSaveTitle = async () => {
    if (!selectedTask || !editTitle.trim()) return;
    if (editTitle.trim() === selectedTask.title) {
      setIsEditingTitle(false);
      return;
    }
    setIsSavingDetails(true);
    try {
      await updateTaskFields(selectedTask, { title: editTitle.trim() });
      setIsEditingTitle(false);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update title');
    } finally {
      setIsSavingDetails(false);
    }
  };

  const handleCancelTitle = () => {
    if (selectedTask) setEditTitle(selectedTask.title);
    setIsEditingTitle(false);
  };

  const handleSaveDesc = async () => {
    if (!selectedTask) return;
    setIsSavingDetails(true);
    try {
      await updateTaskFields(selectedTask, { description: editDesc.trim() });
      setIsEditingDesc(false);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update description');
    } finally {
      setIsSavingDetails(false);
    }
  };

  const handleCancelDesc = () => {
    if (selectedTask) setEditDesc(selectedTask.description || '');
    setIsEditingDesc(false);
  };

  const hydrateTaskModal = async (task: Task) => {
    setSelectedTask(task);
    setEditTitle(task.title);
    setEditDesc(task.description || '');
    setIsEditingTitle(false);
    setIsEditingDesc(false);
    setEditingCommentId(null);
    setReplyToComment(null);
    setModalFeedTab('comments');
    setTaskActivities([]);
    setCopiedLink(false);
    setErrorBanner(null);
    try {
      const res = await taskApi.listComments(task.id);
      setComments(res.content);
    } catch {
      setComments([]);
    }
  };

  const openTaskDetails = async (task: Task) => {
    await hydrateTaskModal(task);
    if (id && taskId !== task.id) {
      navigate(`/projects/${id}/tasks/${task.id}`);
    }
  };

  const closeTaskDetails = () => {
    setSelectedTask(null);
    setIsEditingTitle(false);
    setIsEditingDesc(false);
    setEditingCommentId(null);
    setCopiedLink(false);
    if (id && taskId) {
      navigate(`/projects/${id}`);
    }
  };

  // Keep task modal synced with URL parameter (:taskId) for copy-pasted links & browser Back/Forward
  useEffect(() => {
    if (loading || !id) return;

    if (!taskId) {
      if (selectedTask) {
        setSelectedTask(null);
        setIsEditingTitle(false);
        setIsEditingDesc(false);
        setEditingCommentId(null);
      }
      return;
    }

    if (selectedTask?.id === taskId) {
      return;
    }

    const match = tasks.find((t) => t.id === taskId);
    if (match) {
      hydrateTaskModal(match);
    } else {
      taskApi
        .get(taskId)
        .then((fetched) => {
          if (fetched.projectId === id) {
            hydrateTaskModal(fetched);
          } else {
            setErrorBanner('Task does not belong to this project.');
            navigate(`/projects/${id}`, { replace: true });
          }
        })
        .catch(() => {
          setErrorBanner('Task not found.');
          navigate(`/projects/${id}`, { replace: true });
        });
    }
  }, [id, taskId, loading, tasks]);

  const handleCopyTaskLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleAddComment = async (content: string) => {
    if (!selectedTask || !content.trim()) return;
    try {
      await taskApi.addComment(selectedTask.id, content.trim(), replyToComment?.id ?? null);
      setReplyToComment(null);
      const res = await taskApi.listComments(selectedTask.id);
      setComments(res.content);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to add comment');
    }
  };

  const handleToggleReaction = async (commentId: string, emoji: string) => {
    try {
      const updatedReactions = await taskApi.toggleCommentReaction(commentId, emoji);
      setComments((prev) =>
        prev.map((c) => (c.id === commentId ? { ...c, reactions: updatedReactions } : c))
      );
    } catch {
      // ignore
    }
  };

  const handleToggleWatch = async () => {
    if (!selectedTask) return;
    try {
      const updated = selectedTask.watching
        ? await taskApi.unwatch(selectedTask.id)
        : await taskApi.watch(selectedTask.id);
      syncSelectedTask(updated);
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to update watch status');
    }
  };

  const handleCloneTask = async () => {
    if (!selectedTask) return;
    try {
      const cloned = await taskApi.clone(selectedTask.id);
      await loadData(true);
      await openTaskDetails(cloned);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to clone task');
    }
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

  const handleUpdateComment = async (commentId: string, content: string) => {
    if (!selectedTask || !content.trim()) return;
    try {
      await taskApi.updateComment(commentId, content.trim());
      const res = await taskApi.listComments(selectedTask.id);
      setComments(res.content);
      setEditingCommentId(null);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to update comment');
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    const ok = await confirm({
      title: 'Delete Comment',
      message: 'Are you sure you want to delete this comment? This action cannot be undone.',
      confirmLabel: 'Delete Comment',
    });
    if (!ok) return;
    try {
      await taskApi.deleteComment(commentId);
      if (selectedTask) {
        const res = await taskApi.listComments(selectedTask.id);
        setComments(res.content);
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to delete comment');
    }
  };

  const handleDeleteTask = async (targetTaskId: string) => {
    const ok = await confirm({
      title: 'Delete Task',
      message: 'Are you sure you want to delete this task? All comments and details will be removed.',
      confirmLabel: 'Delete Task',
    });
    if (!ok) return;
    try {
      await taskApi.delete(targetTaskId);
      closeTaskDetails();
      await loadData(true);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to delete task');
    }
  };

  if (loading || !project) {
    return <ProjectBoardSkeleton />;
  }

  const boardQ = boardSearch.trim().toLowerCase();
  const visibleTasks = tasks.filter((t) => {
    if (boardPriority && t.priority !== boardPriority) return false;
    if (boardAssignee === 'UNASSIGNED' && t.assigneeId) return false;
    if (boardAssignee && boardAssignee !== 'UNASSIGNED' && t.assigneeId !== boardAssignee) return false;
    if (boardLabelId && !(t.labels || []).some((l) => l.id === boardLabelId)) return false;
    if (boardHideDone && t.stageDone) return false;
    if (boardOverdueOnly) {
      const overdue = Boolean(t.dueDate && !t.stageDone && new Date(t.dueDate).getTime() < Date.now());
      if (!overdue) return false;
    }
    if (boardQ) {
      const hay = `${t.taskKey || ''} ${t.title} ${t.description || ''} ${t.assigneeName || ''}`.toLowerCase();
      if (!hay.includes(boardQ)) return false;
    }
    return true;
  });

  const hasBoardFilters = Boolean(
    boardSearch || boardPriority || boardAssignee || boardLabelId || boardOverdueOnly || boardHideDone
  );

  const unassignedStageTasks = visibleTasks.filter(
    (t) => !t.stageId || !stages.some((s) => s.id === t.stageId)
  );

  const renderTaskCard = (task: Task) => {
    const isDragging = draggedTaskId === task.id;
    const stageIndex = stages.findIndex((s) => s.id === task.stageId);
    const prevStage = stageIndex > 0 ? stages[stageIndex - 1] : null;
    const nextStage = stageIndex >= 0 && stageIndex < stages.length - 1 ? stages[stageIndex + 1] : null;
    const isOverdue = Boolean(
      task.dueDate && !task.stageDone && new Date(task.dueDate).getTime() < Date.now()
    );

    return (
      <div
        key={task.id}
        draggable
        onDragStart={(e) => handleTaskDragStart(e, task)}
        onDragEnd={handleTaskDragEnd}
        onClick={() => openTaskDetails(task)}
        className={`rounded-xl bg-white p-3 shadow-xs border transition-all select-none ${
          isDragging
            ? 'opacity-50 scale-[0.98] border-indigo-400 shadow-md cursor-grabbing'
            : 'cursor-grab border-slate-200/80 hover:border-indigo-400 hover:shadow-sm'
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            {task.taskKey && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 shrink-0">
                {task.taskKey}
              </span>
            )}
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0 ${getPriorityBadge(
                task.priority
              )}`}
            >
              {task.priority}
            </span>
          </div>

          {stages.length > 0 && (
            <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
              {prevStage && (
                <button
                  type="button"
                  onClick={() => handleStageChange(task.id, prevStage.id, task.version)}
                  title={`Move to ${prevStage.name}`}
                  className="md:hidden rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
              )}
              {nextStage && (
                <button
                  type="button"
                  onClick={() => handleStageChange(task.id, nextStage.id, task.version)}
                  title={`Move to ${nextStage.name}`}
                  className="md:hidden rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}
              <CustomSelect
                value={task.stageId || ''}
                options={stages.map((s) => ({ value: s.id, label: s.name }))}
                onChange={(stageId) => handleStageChange(task.id, stageId, task.version)}
                placeholder="Select stage"
                align="right"
                minMenuWidth={165}
                triggerClassName="px-2 py-0.5 text-[11px] font-medium max-w-[115px] border-slate-200"
              />
            </div>
          )}
        </div>

        <h4 className="mt-1.5 text-[13px] font-semibold leading-snug text-slate-900 line-clamp-2">{task.title}</h4>

        {task.labels && task.labels.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {task.labels.slice(0, 3).map((lbl) => (
              <span
                key={lbl.id}
                className="rounded-full px-1.5 py-0.5 text-[9px] font-bold text-white"
                style={{ backgroundColor: lbl.color || '#6366f1' }}
              >
                {lbl.name}
              </span>
            ))}
          </div>
        )}

        <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            {task.dueDate ? (
              <div
                className={`flex items-center gap-1 text-[11px] font-medium ${
                  isOverdue ? 'text-rose-600' : 'text-slate-500'
                }`}
              >
                <Clock className="h-3 w-3" />
                <span>{new Date(task.dueDate).toLocaleDateString([], { month: 'short', day: 'numeric' })}</span>
              </div>
            ) : (
              <span className="text-[11px] text-slate-400">No due date</span>
            )}
            {(task.subtaskCount ?? 0) > 0 && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                ✓ {task.completedSubtaskCount ?? 0}/{task.subtaskCount}
              </span>
            )}
          </div>

          {task.assigneeId ? (
            <UserAvatar
              name={task.assigneeName}
              avatarUrl={task.assigneeAvatarUrl}
              size="sm"
              title={`Assigned to ${task.assigneeName}`}
              className="shadow-2xs"
            />
          ) : (
            <div
              title="Unassigned"
              aria-label="Unassigned"
              className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-slate-300 bg-slate-50 text-slate-400 shrink-0"
            >
              <UserPlus className="h-3 w-3" />
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
      {/* Compact Unified Project Toolbar */}
      <div className="shrink-0 rounded-xl bg-white px-4 py-3 shadow-xs border border-slate-200 space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Link
                to={`/workspaces/${project.workspaceId}`}
                className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors shrink-0"
                title="Back to Workspace"
              >
                <Building2 className="h-3 w-3" />
                <span>Workspace</span>
              </Link>
              <span className="text-slate-300 text-xs">/</span>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 truncate">
                {project.name}
              </h1>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 shrink-0">
                {project.status}
              </span>
              {project.managerName && (
                <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 shrink-0">
                  Lead: {project.managerName}
                </span>
              )}
              <button
                type="button"
                onClick={() => setIsEditProjectModalOpen(true)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 transition-colors cursor-pointer shrink-0"
                title="Edit project details"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
            {project.description && (
              <p
                className="mt-1 text-xs text-slate-500 truncate max-w-3xl"
                title={stripMarkdown(project.description)}
              >
                {stripMarkdown(project.description)}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              {(
                [
                  { mode: 'board', label: 'Board', Icon: LayoutGrid },
                  { mode: 'list', label: 'List', Icon: ListIcon },
                  { mode: 'calendar', label: 'Calendar', Icon: CalendarIcon },
                ] as const
              ).map(({ mode, label, Icon }) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    viewMode === mode
                      ? 'bg-white text-indigo-600 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setIsTeamModalOpen(true)}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
            >
              <Users className="h-3.5 w-3.5 text-indigo-600" />
              <span>Team</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAddingStage(true)}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
            >
              <Columns3 className="h-3.5 w-3.5 text-indigo-600" />
              <span>Add Stage</span>
            </button>

            <button
              type="button"
              onClick={() => openCreateTaskModal()}
              className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors shadow-xs cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Task</span>
            </button>
          </div>
        </div>

        {(stages.length > 0 || tasks.length > 0) && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 border-t border-slate-100 pt-2">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={boardSearch}
                onChange={(e) => setBoardSearch(e.target.value)}
                placeholder="Search tasks on this board..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-8 pr-7 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-hidden"
              />
              {boardSearch && (
                <button
                  type="button"
                  onClick={() => setBoardSearch('')}
                  className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <CustomSelect<TaskPriority | ''>
                value={boardPriority}
                onChange={(val) => setBoardPriority(val)}
                options={[
                  { value: '', label: 'All Priorities' },
                  { value: 'URGENT', label: 'Urgent', badgeClass: getPriorityBadge('URGENT') },
                  { value: 'HIGH', label: 'High', badgeClass: getPriorityBadge('HIGH') },
                  { value: 'MEDIUM', label: 'Medium', badgeClass: getPriorityBadge('MEDIUM') },
                  { value: 'LOW', label: 'Low', badgeClass: getPriorityBadge('LOW') },
                ]}
                minMenuWidth={160}
                triggerClassName="px-2.5 py-1.5 text-xs font-medium border-slate-200 bg-slate-50/60"
              />

              <CustomSelect
                value={boardAssignee}
                onChange={(val) => setBoardAssignee(val)}
                options={[
                  { value: '', label: 'All Assignees' },
                  ...(currentUser
                    ? [{ value: currentUser.id, label: `Assigned to me (${currentUser.name})` }]
                    : []),
                  { value: 'UNASSIGNED', label: 'Unassigned' },
                  ...members
                    .filter((m) => !currentUser || m.userId !== currentUser.id)
                    .map((m) => ({ value: m.userId, label: m.name })),
                ]}
                align="right"
                minMenuWidth={210}
                triggerClassName="px-2.5 py-1.5 text-xs font-medium max-w-[190px] border-slate-200 bg-slate-50/60"
              />

              {projectLabels.length > 0 && (
                <CustomSelect
                  value={boardLabelId}
                  onChange={(val) => setBoardLabelId(val)}
                  options={[
                    { value: '', label: 'All Labels' },
                    ...projectLabels.map((l) => ({ value: l.id, label: l.name })),
                  ]}
                  minMenuWidth={150}
                  triggerClassName="px-2.5 py-1.5 text-xs font-medium border-slate-200 bg-slate-50/60"
                />
              )}

              <button
                type="button"
                onClick={() => setBoardOverdueOnly((prev) => !prev)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  boardOverdueOnly
                    ? 'border-rose-300 bg-rose-50 text-rose-700'
                    : 'border-slate-200 bg-slate-50/60 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <AlertTriangle className="h-3 w-3" />
                <span>Overdue</span>
              </button>

              <button
                type="button"
                onClick={() => setBoardHideDone((prev) => !prev)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  boardHideDone
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-slate-50/60 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <CheckCircle2 className="h-3 w-3" />
                <span>Hide Done</span>
              </button>

              {hasBoardFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setBoardSearch('');
                    setBoardPriority('');
                    setBoardAssignee('');
                    setBoardLabelId('');
                    setBoardOverdueOnly(false);
                    setBoardHideDone(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </button>
              )}

              <span className="hidden md:inline-flex items-center rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600">
                {visibleTasks.length}{hasBoardFilters ? ` / ${tasks.length}` : ''} tasks
              </span>
            </div>
          </div>
        )}
      </div>

      {errorBanner && (
        <div className="shrink-0 flex items-center justify-between gap-2 rounded-lg bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800 border border-amber-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-amber-600 hover:text-amber-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Dynamic User-Defined Kanban Board / Alternate Views */}
      {viewMode === 'list' ? (
        <div className="flex flex-col lg:flex-1 lg:min-h-0 overflow-hidden">
          <ProjectListView
            tasks={visibleTasks}
            stages={stages}
            onOpenTask={openTaskDetails}
            onChangeStage={handleStageChange}
          />
        </div>
      ) : viewMode === 'calendar' ? (
        <div className="flex flex-col lg:flex-1 lg:min-h-0 overflow-hidden">
          <ProjectCalendarView tasks={visibleTasks} onOpenTask={openTaskDetails} />
        </div>
      ) : stages.length === 0 && unassignedStageTasks.length === 0 && !hasBoardFilters ? (
        <div className="flex-1 flex items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white/60 p-5 sm:p-10">
          <div className="w-full max-w-md text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Columns3 className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Your board has no stages yet</h3>
              <p className="mt-1 text-xs text-slate-500">
                Create the exact stages your workflow needs (for example: Backlog, Design, In Progress, QA, Done). Add as many stages as you like.
              </p>
            </div>

            {isAddingStage ? (
              <form
                onSubmit={handleCreateStage}
                className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-700">Stage Name</label>
                  <input
                    type="text"
                    required
                    autoFocus
                    maxLength={100}
                    value={newStageName}
                    onChange={(e) => setNewStageName(e.target.value)}
                    placeholder="e.g., Backlog, In Progress, Done"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={newStageDone}
                    onChange={(e) => setNewStageDone(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                  />
                  <span>Mark tasks in this stage as completed</span>
                </label>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingStage(false);
                      setNewStageName('');
                      setNewStageDone(false);
                    }}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingStage || !newStageName.trim()}
                    className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingStage ? 'Adding...' : 'Create Stage'}
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setIsAddingStage(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors shadow-xs cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Add Your First Stage</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex gap-3 sm:gap-4 overflow-x-auto pb-2 lg:flex-1 lg:min-h-0 items-stretch snap-x snap-mandatory sm:snap-none">
          {/* Conditional tray ONLY when pre-existing tasks have no stage */}
          {unassignedStageTasks.length > 0 && (
            <div className="w-[84vw] max-w-[304px] sm:w-76 shrink-0 snap-start flex flex-col rounded-xl bg-amber-50/80 border border-amber-200/80 p-3 min-h-[320px] max-h-[640px] lg:min-h-0 lg:max-h-none lg:h-full">
              <div className="flex items-center justify-between pb-2 shrink-0">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-800">
                  Unstaged Tasks
                </span>
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-200 text-xs font-bold text-amber-900">
                  {unassignedStageTasks.length}
                </span>
              </div>
              <p className="text-[11px] text-amber-700 pb-2 shrink-0">
                Drag these tasks into any stage you create.
              </p>
              <div className="kanban-column-scroll space-y-2 flex-1 min-h-0 overflow-y-auto pr-1">
                {unassignedStageTasks.map(renderTaskCard)}
              </div>
            </div>
          )}

          {/* User-Created Stage Columns */}
          {stages.map((stage, idx) => {
            const columnTasks = visibleTasks.filter((t) => t.stageId === stage.id);
            const draggedTask = draggedTaskId ? tasks.find((t) => t.id === draggedTaskId) : undefined;
            const isDropTarget = Boolean(
              draggedTask && dragOverStageId === stage.id && draggedTask.stageId !== stage.id
            );
            const isEditingThisStage = editingStageId === stage.id;

            return (
              <div
                key={stage.id}
                onDragOver={(e) => handleColumnDragOver(e, stage.id)}
                onDragLeave={(e) => handleColumnDragLeave(e, stage.id)}
                onDrop={(e) => handleColumnDrop(e, stage)}
                className={`w-[84vw] max-w-[304px] sm:w-76 shrink-0 snap-start flex flex-col rounded-xl p-3 min-h-[320px] max-h-[640px] lg:min-h-0 lg:max-h-none lg:h-full transition-all ${
                  isDropTarget
                    ? 'bg-indigo-50/80 ring-2 ring-indigo-400 ring-inset'
                    : 'bg-slate-100/80'
                }`}
              >
                {/* Stage Column Header */}
                <div className="pb-2 shrink-0">
                  {isEditingThisStage ? (
                    <div className="space-y-2 rounded-xl bg-white p-2.5 border border-indigo-300 shadow-xs">
                      <input
                        type="text"
                        autoFocus
                        maxLength={100}
                        value={editStageName}
                        onChange={(e) => setEditStageName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveStage(stage.id);
                          if (e.key === 'Escape') setEditingStageId(null);
                        }}
                        className="w-full rounded-md border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                      />
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editStageDone}
                          onChange={(e) => setEditStageDone(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                        />
                        <span>Counts as completed</span>
                      </label>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingStageId(null)}
                          className="rounded px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveStage(stage.id)}
                          disabled={isSavingStage || !editStageName.trim()}
                          className="rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 group/header">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-700 truncate" title={stage.name}>
                          {stage.name}
                        </span>
                        <span className="flex h-5 min-w-[20px] px-1.5 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-700 shrink-0">
                          {columnTasks.length}
                        </span>
                        {stage.done && (
                          <span title="Tasks here count as completed" className="text-emerald-600 shrink-0">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5 opacity-70 group-hover/header:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMoveStage(idx, -1)}
                          disabled={idx === 0}
                          className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                          title="Move stage left"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveStage(idx, 1)}
                          disabled={idx === stages.length - 1}
                          className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                          title="Move stage right"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditStage(stage)}
                          className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-indigo-600 cursor-pointer"
                          title="Rename or configure stage"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteStage(stage)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          title="Delete stage"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Independently Scrollable Tasks List */}
                <div className="kanban-column-scroll space-y-2 flex-1 min-h-0 overflow-y-auto pr-1">
                  {columnTasks.length === 0 ? (
                    <div
                      className={`flex h-24 items-center justify-center rounded-xl border-2 border-dashed text-xs font-medium transition-colors ${
                        isDropTarget
                          ? 'border-indigo-400 bg-indigo-50/50 text-indigo-600'
                          : 'border-slate-200 text-slate-400'
                      }`}
                    >
                      {isDropTarget ? `Drop in ${stage.name}` : 'No tasks yet'}
                    </div>
                  ) : (
                    columnTasks.map(renderTaskCard)
                  )}
                </div>

                {/* Quick Add Task inside Stage */}
                <button
                  type="button"
                  onClick={() => openCreateTaskModal(stage.id)}
                  className="mt-2 shrink-0 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 transition-colors cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add task</span>
                </button>
              </div>
            );
          })}

          {/* "+ Add Stage" Slot at End of Board */}
          <div className="w-72 shrink-0">
            {isAddingStage ? (
              <form
                onSubmit={handleCreateStage}
                className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">New Stage</span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingStage(false);
                      setNewStageName('');
                      setNewStageDone(false);
                    }}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={100}
                  value={newStageName}
                  onChange={(e) => setNewStageName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setIsAddingStage(false);
                      setNewStageName('');
                    }
                  }}
                  placeholder="Enter stage name..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                />
                <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={newStageDone}
                    onChange={(e) => setNewStageDone(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                  />
                  <span>Completed stage (analytics)</span>
                </label>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingStage(false);
                      setNewStageName('');
                      setNewStageDone(false);
                    }}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingStage || !newStageName.trim()}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingStage ? 'Adding...' : 'Add Stage'}
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setIsAddingStage(true)}
                className="w-full flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300/80 bg-slate-100/40 p-4 text-xs font-semibold text-slate-600 hover:border-indigo-400 hover:bg-indigo-50/40 hover:text-indigo-700 transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Add Stage</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Create Task Modal */}
      {isTaskModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-2.5 sm:p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-4 sm:p-6 shadow-xl border border-slate-200">
            <h3 className="text-lg font-bold text-slate-900">Create Task</h3>
            <form onSubmit={handleCreateTask} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-700">Title</label>
                <input
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Task title"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-700">Description</label>
                <RichTextEditor
                  rows={4}
                  maxLength={5000}
                  value={taskDesc}
                  onChange={setTaskDesc}
                  placeholder="Task details and acceptance criteria"
                  members={members}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-700">Stage</label>
                <CustomSelect
                  value={taskStageId}
                  options={stages.map((s) => ({ value: s.id, label: s.name }))}
                  onChange={(val) => setTaskStageId(val)}
                  placeholder="Select stage"
                  triggerClassName="w-full px-3 py-2 text-sm font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-700">Priority</label>
                  <CustomSelect<TaskPriority>
                    value={taskPriority}
                    onChange={(val) => setTaskPriority(val)}
                    options={[
                      { value: 'LOW', label: 'Low', badgeClass: getPriorityBadge('LOW') },
                      { value: 'MEDIUM', label: 'Medium', badgeClass: getPriorityBadge('MEDIUM') },
                      { value: 'HIGH', label: 'High', badgeClass: getPriorityBadge('HIGH') },
                      { value: 'URGENT', label: 'Urgent', badgeClass: getPriorityBadge('URGENT') },
                    ]}
                    triggerClassName="w-full px-3 py-2 text-sm font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-700">Due Date</label>
                  <input
                    type="date"
                    value={taskDueDate}
                    onChange={(e) => setTaskDueDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="block text-xs font-semibold uppercase text-slate-700">Assignee</label>
                  {currentUser && taskAssignee !== currentUser.id && (
                    <button
                      type="button"
                      onClick={() => setTaskAssignee(currentUser.id)}
                      className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <UserCheck className="h-3 w-3" />
                      <span>Assign to me</span>
                    </button>
                  )}
                </div>
                <AssigneeDropdown
                  value={taskAssignee || null}
                  members={members}
                  currentUser={currentUser}
                  onChange={(nextId) => setTaskAssignee(nextId || '')}
                  dropUp
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setIsTaskModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  Create Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Jira-style 2-Column Task Details Modal */}
      {selectedTask && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto"
          onClick={closeTaskDetails}
        >
          <div
            className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl border border-slate-200 max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Top Bar */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4 bg-slate-50/50">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 truncate max-w-[140px] sm:max-w-xs">
                  {project.name}
                </span>
                <span className="text-slate-300 shrink-0">/</span>
                {selectedTask.taskKey && (
                  <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 shrink-0">
                    {selectedTask.taskKey}
                  </span>
                )}
                <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700 truncate">
                  {selectedTask.status}
                </span>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleWatch}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    selectedTask.watching
                      ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                  title={selectedTask.watching ? 'Unwatch task' : 'Watch task for notifications'}
                >
                  {selectedTask.watching ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">{selectedTask.watching ? 'Watching' : 'Watch'}</span>
                  <span className="text-[11px]">({selectedTask.watcherCount ?? 0})</span>
                </button>
                <button
                  type="button"
                  onClick={handleCloneTask}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-indigo-600 transition-colors cursor-pointer"
                  title="Duplicate task"
                >
                  <CopyPlus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Clone</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyTaskLink}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-indigo-600 transition-colors cursor-pointer"
                  title="Copy direct link to this task"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span className="text-emerald-600">Copied</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Copy link</span>
                    </>
                  )}
                </button>
                <button
                  onClick={closeTaskDetails}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600 transition-colors cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {errorBanner && (
              <div className="flex items-center gap-2 bg-amber-50 px-6 py-2.5 text-xs font-medium text-amber-800 border-b border-amber-200">
                <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
                <span>{errorBanner}</span>
              </div>
            )}

            {/* Modal Body: 2 Columns */}
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200 overflow-y-auto flex-1">
              {/* Main Content (2 cols) */}
              <div className="md:col-span-2 p-4 sm:p-6 space-y-5 sm:space-y-6">
                {/* Title */}
                <div>
                  {isEditingTitle ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        autoFocus
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveTitle();
                          if (e.key === 'Escape') handleCancelTitle();
                        }}
                        disabled={isSavingDetails}
                        className="w-full rounded-lg border-2 border-indigo-500 bg-white px-3 py-1.5 text-xl font-bold text-slate-900 shadow-xs focus:outline-hidden"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleSaveTitle}
                          disabled={isSavingDetails || !editTitle.trim()}
                          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer shadow-2xs"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{isSavingDetails ? 'Saving...' : 'Save'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelTitle}
                          disabled={isSavingDetails}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <span className="text-[11px] text-slate-400 ml-1">Press Enter to save, Esc to cancel</span>
                      </div>
                    </div>
                  ) : (
                    <div
                      onClick={() => {
                        setEditTitle(selectedTask.title);
                        setIsEditingTitle(true);
                      }}
                      className="group relative cursor-pointer rounded-lg p-2 -ml-2 hover:bg-slate-100 transition-colors"
                      title="Click to edit task title"
                    >
                      <h2 className="text-xl font-bold tracking-tight text-slate-900 break-words pr-6">
                        {selectedTask.title}
                      </h2>
                      <div className="absolute right-2 top-3 opacity-0 group-hover:opacity-100 transition-opacity text-slate-400">
                        <Pencil className="h-4 w-4" />
                      </div>
                    </div>
                  )}
                </div>

                {/* Description */}
                <div>
                  <div className="flex items-center justify-between pb-1.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Description</h4>
                    {!isEditingDesc && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditDesc(selectedTask.description || '');
                          setIsEditingDesc(true);
                        }}
                        className="text-xs font-medium text-slate-500 hover:text-indigo-600 flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                    )}
                  </div>

                  {isEditingDesc ? (
                    <div className="space-y-2">
                      <RichTextEditor
                        rows={5}
                        maxLength={5000}
                        autoFocus
                        value={editDesc}
                        onChange={setEditDesc}
                        onEscape={handleCancelDesc}
                        placeholder="Add a more detailed description..."
                        disabled={isSavingDetails}
                        members={members}
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleSaveDesc}
                          disabled={isSavingDetails}
                          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer shadow-2xs"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{isSavingDetails ? 'Saving...' : 'Save'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelDesc}
                          disabled={isSavingDetails}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      onClick={() => {
                        setEditDesc(selectedTask.description || '');
                        setIsEditingDesc(true);
                      }}
                      className="group cursor-pointer rounded-xl bg-slate-50 p-4 text-sm text-slate-700 border border-slate-200/80 hover:border-indigo-400 hover:bg-slate-100/50 transition-all min-h-[90px]"
                      title="Click to edit description"
                    >
                      {selectedTask.description ? (
                        <RichCommentContent content={selectedTask.description} members={members} />
                      ) : (
                        <p className="text-slate-400 italic">Add a description...</p>
                      )}
                    </div>
                  )}
                </div>

                {/* Labels, Subtasks Checklist & File Attachments */}
                <TaskExtrasPanel
                  task={selectedTask}
                  projectLabels={projectLabels}
                  onProjectLabelsChanged={() => loadData(true)}
                  onTaskMetaChanged={() => loadData(true)}
                />

                {/* Activity & Comments */}
                <div className="space-y-3.5 pt-2">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setModalFeedTab('comments')}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                          modalFeedTab === 'comments'
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'text-slate-500 hover:bg-slate-100'
                        }`}
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>Comments ({comments.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setModalFeedTab('history');
                          loadTaskActivities(selectedTask.id);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                          modalFeedTab === 'history'
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'text-slate-500 hover:bg-slate-100'
                        }`}
                      >
                        <History className="h-3.5 w-3.5" />
                        <span>History</span>
                      </button>
                    </div>
                  </div>

                  {modalFeedTab === 'history' ? (
                    <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                      {loadingActivities ? (
                        <p className="text-xs text-slate-400 py-3">Loading change history...</p>
                      ) : taskActivities.length === 0 ? (
                        <p className="text-xs text-slate-400 italic py-3">No activity recorded for this task yet.</p>
                      ) : (
                        taskActivities.map((act) => (
                          <div key={act.id} className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 border border-slate-100">
                            <UserAvatar name={act.userName} avatarUrl={act.userAvatarUrl} size="sm" />
                            <div className="min-w-0">
                              <p className="text-xs text-slate-800">
                                <span className="font-semibold">{act.userName}</span>{' '}
                                <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600 mx-1">
                                  {act.action.replace(/_/g, ' ')}
                                </span>
                                {act.details}
                              </p>
                              <p className="text-[10px] text-slate-400 mt-0.5">
                                {new Date(act.createdAt).toLocaleString()}
                              </p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                        {comments.length === 0 ? (
                          <p className="text-xs text-slate-400 italic py-2">No comments yet. Start the conversation!</p>
                        ) : (
                          comments.map((c) => {
                            const parent = c.parentCommentId
                              ? comments.find((p) => p.id === c.parentCommentId)
                              : undefined;
                            return (
                              <div
                                key={c.id}
                                className="group relative flex items-start gap-3 rounded-xl bg-slate-50 p-3.5 border border-slate-100 hover:border-slate-200 transition-colors"
                              >
                                <UserAvatar name={c.authorName} avatarUrl={c.authorAvatarUrl} size="md" />
                                <div className="flex-1 space-y-1.5 min-w-0">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="font-semibold text-slate-900">{c.authorName}</span>
                                    <div className="flex items-center gap-2">
                                      <span className="text-[11px] text-slate-400">
                                        {new Date(c.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{' '}
                                        •{' '}
                                        {new Date(c.createdAt).toLocaleDateString([], {
                                          month: 'short',
                                          day: 'numeric',
                                        })}
                                        {c.updatedAt && c.updatedAt !== c.createdAt && (
                                          <span className="ml-1 italic text-slate-400">(edited)</span>
                                        )}
                                      </span>
                                      <div className="flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                                        <button
                                          type="button"
                                          onClick={() => setReplyToComment(c)}
                                          className="rounded p-1 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 transition-colors cursor-pointer"
                                          title="Reply to comment"
                                        >
                                          <Reply className="h-3 w-3" />
                                        </button>
                                        {currentUser && currentUser.id === c.authorId && editingCommentId !== c.id && (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() => setEditingCommentId(c.id)}
                                              className="rounded p-1 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 transition-colors cursor-pointer"
                                              title="Edit comment"
                                              aria-label="Edit comment"
                                            >
                                              <Pencil className="h-3 w-3" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => handleDeleteComment(c.id)}
                                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
                                              title="Delete comment"
                                              aria-label="Delete comment"
                                            >
                                              <Trash2 className="h-3 w-3" />
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  {parent && (
                                    <div className="rounded-lg border-l-2 border-indigo-400 bg-white/80 px-2.5 py-1 text-[11px] text-slate-500 line-clamp-1">
                                      Replying to <span className="font-semibold text-slate-700">{parent.authorName}</span>: {stripMarkdown(parent.content)}
                                    </div>
                                  )}

                                  {editingCommentId === c.id ? (
                                    <RichCommentEditor
                                      key={`edit-${c.id}`}
                                      members={members}
                                      currentUser={currentUser}
                                      initialContent={c.content}
                                      initialExpanded
                                      submitLabel="Save"
                                      onCancel={() => setEditingCommentId(null)}
                                      onSubmit={(updatedContent) => handleUpdateComment(c.id, updatedContent)}
                                    />
                                  ) : (
                                    <RichCommentContent content={c.content} members={members} />
                                  )}

                                  {/* Emoji Reactions */}
                                  <div className="flex flex-wrap items-center gap-1 pt-1">
                                    {['👍', '❤️', '🎉', '👀'].map((emoji) => {
                                      const existing = (c.reactions || []).find((r) => r.emoji === emoji);
                                      const count = existing?.count ?? 0;
                                      const active = Boolean(existing?.reactedByMe);
                                      if (count === 0) {
                                        return (
                                          <button
                                            key={emoji}
                                            type="button"
                                            onClick={() => handleToggleReaction(c.id, emoji)}
                                            className="rounded-full border border-transparent px-1.5 py-0.5 text-[11px] opacity-0 group-hover:opacity-100 hover:border-slate-200 hover:bg-white transition-all cursor-pointer"
                                            title={`React with ${emoji}`}
                                          >
                                            {emoji}
                                          </button>
                                        );
                                      }
                                      return (
                                        <button
                                          key={emoji}
                                          type="button"
                                          onClick={() => handleToggleReaction(c.id, emoji)}
                                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                                            active
                                              ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                                          }`}
                                        >
                                          <span>{emoji}</span>
                                          <span>{count}</span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      <div className="pt-2 space-y-1.5">
                        {replyToComment && (
                          <div className="flex items-center justify-between rounded-lg bg-indigo-50 px-3 py-1.5 text-xs text-indigo-700">
                            <span className="truncate">
                              Replying to <strong>{replyToComment.authorName}</strong>
                            </span>
                            <button
                              type="button"
                              onClick={() => setReplyToComment(null)}
                              className="text-indigo-500 hover:text-indigo-800 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                        <RichCommentEditor
                          members={members}
                          currentUser={currentUser}
                          onSubmit={handleAddComment}
                          placeholder="Add a comment... (Type @ to mention, paste images directly)"
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Sidebar Details (1 col) */}
              <div className="p-4 sm:p-6 space-y-5 bg-slate-50/40">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Details</h4>

                {/* Dynamic Stage */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Stage</label>
                  <CustomSelect
                    value={selectedTask.stageId || ''}
                    options={stages.map((s) => ({ value: s.id, label: s.name }))}
                    onChange={(stageId) => handleStageChange(selectedTask.id, stageId, selectedTask.version)}
                    disabled={stages.length === 0}
                    placeholder={`Unstaged (${selectedTask.status})`}
                  />
                </div>

                {/* Assignee */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-600">Assignee</label>
                    {currentUser && selectedTask.assigneeId !== currentUser.id && (
                      <button
                        type="button"
                        onClick={() => handleAssigneeChange(selectedTask.id, currentUser.id, selectedTask.version)}
                        className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer flex items-center gap-1"
                      >
                        <UserCheck className="h-3 w-3" />
                        <span>Assign to me</span>
                      </button>
                    )}
                  </div>

                  <AssigneeDropdown
                    value={selectedTask.assigneeId || null}
                    members={members}
                    currentUser={currentUser}
                    selectedName={selectedTask.assigneeName}
                    selectedEmail={selectedTask.assigneeEmail}
                    selectedAvatarUrl={selectedTask.assigneeAvatarUrl}
                    onChange={(nextId) => handleAssigneeChange(selectedTask.id, nextId, selectedTask.version)}
                  />
                </div>

                {/* Reporter */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Reporter</label>
                  <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5">
                    <UserAvatar
                      name={selectedTask.createdByName}
                      avatarUrl={selectedTask.createdByAvatarUrl}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-900 truncate">{selectedTask.createdByName}</p>
                      <p className="text-[10px] text-slate-400">Creator</p>
                    </div>
                  </div>
                </div>

                {/* Priority */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Priority</label>
                  <CustomSelect<TaskPriority>
                    dropUp
                    value={selectedTask.priority}
                    options={[
                      { value: 'LOW', label: 'Low', badgeClass: getPriorityBadge('LOW') },
                      { value: 'MEDIUM', label: 'Medium', badgeClass: getPriorityBadge('MEDIUM') },
                      { value: 'HIGH', label: 'High', badgeClass: getPriorityBadge('HIGH') },
                      { value: 'URGENT', label: 'Urgent', badgeClass: getPriorityBadge('URGENT') },
                    ]}
                    onChange={(p) => handlePriorityChange(selectedTask, p)}
                  />
                </div>

                {/* Due Date */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Due Date</label>
                  <input
                    type="date"
                    value={selectedTask.dueDate ? selectedTask.dueDate.substring(0, 10) : ''}
                    onChange={(e) => handleDueDateChange(selectedTask, e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 shadow-2xs focus:border-indigo-500 focus:outline-hidden cursor-pointer"
                  />
                </div>

                {/* Metadata */}
                <div className="pt-3 border-t border-slate-200 text-[11px] text-slate-400 space-y-1">
                  <div className="flex justify-between">
                    <span>Created</span>
                    <span>{new Date(selectedTask.createdAt).toLocaleDateString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Version</span>
                    <span className="font-mono">v{selectedTask.version}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between border-t border-slate-200 px-6 py-3.5 bg-slate-50/50">
              <button
                onClick={() => handleDeleteTask(selectedTask.id)}
                className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700 transition-colors cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>Delete Task</span>
              </button>
              <button
                onClick={closeTaskDetails}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Project Modal */}
      <EditProjectModal
        project={isEditProjectModalOpen ? project : null}
        members={members}
        onClose={() => setIsEditProjectModalOpen(false)}
        onUpdated={(updated) => setProject(updated)}
        onDeleted={() => navigate(`/workspaces/${project.workspaceId}`)}
      />

      {/* Project Team Modal */}
      <ProjectTeamModal
        projectId={project.id}
        projectName={project.name}
        workspaceMembers={members}
        isOpen={isTeamModalOpen}
        onClose={() => setIsTeamModalOpen(false)}
      />
    </div>
  );
};
