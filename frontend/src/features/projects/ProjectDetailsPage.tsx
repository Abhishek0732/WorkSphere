import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Bookmark,
  Building2,
  Calendar as CalendarIcon,
  CheckCircle2,
  Columns3,
  LayoutGrid,
  List as ListIcon,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ProjectBoardSkeleton } from '../../components/Skeletons';
import { CustomSelect } from '../../components/TaskDetailControls';
import { stripMarkdown } from '../comments/RichCommentContent';
import { EditProjectModal } from './EditProjectModal';
import { ProjectTeamModal } from './ProjectTeamModal';
import { ProjectCalendarView, ProjectListView } from './ProjectViews';
import { KanbanBoard } from './KanbanBoard';
import { CreateTaskModal } from './CreateTaskModal';
import { TaskDetailModal } from './TaskDetailModal';
import { TaskTrashModal } from './TaskTrashModal';
import { getPriorityBadge } from './TaskCard';
import { useProjectBoard } from './hooks/useProjectBoard';
import type { TaskPriority } from '../../types';

interface SavedFilterPayload {
  view?: 'board' | 'list' | 'calendar';
  q?: string;
  priority?: TaskPriority | '';
  assignee?: string;
  label?: string;
  overdue?: boolean;
  hideDone?: boolean;
  blocked?: boolean;
}

export const ProjectDetailsPage: React.FC = () => {
  const { id, taskId } = useParams<{ id: string; taskId?: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user: currentUser } = useAuth();

  const {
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
  } = useProjectBoard(id, taskId);

  useDocumentTitle(
    selectedTask && project && project.id === id
      ? `${selectedTask.title} - ${project.name}`
      : project && project.id === id
        ? project.name
        : 'Project Board'
  );

  const [isEditProjectModalOpen, setIsEditProjectModalOpen] = useState(false);
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [isTrashModalOpen, setIsTrashModalOpen] = useState(false);
  const [isAddingStage, setIsAddingStage] = useState(false);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [defaultTaskStageId, setDefaultTaskStageId] = useState('');

  const [viewsOpen, setViewsOpen] = useState(false);
  const [newViewName, setNewViewName] = useState('');
  const [savingView, setSavingView] = useState(false);
  const [viewError, setViewError] = useState<string | null>(null);
  const viewsMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!viewsOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (viewsMenuRef.current && !viewsMenuRef.current.contains(e.target as Node)) {
        setViewsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [viewsOpen]);

  const rawView = searchParams.get('view');
  const viewMode: 'board' | 'list' | 'calendar' =
    rawView === 'list' || rawView === 'calendar' ? rawView : 'board';
  const boardSearch = searchParams.get('q') || '';
  const rawPriority = searchParams.get('priority');
  const boardPriority: TaskPriority | '' =
    rawPriority === 'URGENT' || rawPriority === 'HIGH' || rawPriority === 'MEDIUM' || rawPriority === 'LOW'
      ? rawPriority
      : '';
  const boardAssignee = searchParams.get('assignee') || '';
  const boardLabelId = searchParams.get('label') || '';
  const boardOverdueOnly = searchParams.get('overdue') === '1';
  const boardHideDone = searchParams.get('hideDone') === '1';
  const boardBlockedOnly = searchParams.get('blocked') === '1';

  const updateUrlFilter = (updates: Record<string, string | null>) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        Object.entries(updates).forEach(([key, val]) => {
          if (!val) next.delete(key);
          else next.set(key, val);
        });
        return next;
      },
      { replace: true }
    );
  };

  const applySavedView = (filtersJson: string) => {
    try {
      const parsed = JSON.parse(filtersJson) as SavedFilterPayload;
      updateUrlFilter({
        view: parsed.view && parsed.view !== 'board' ? parsed.view : null,
        q: parsed.q || null,
        priority: parsed.priority || null,
        assignee: parsed.assignee || null,
        label: parsed.label || null,
        overdue: parsed.overdue ? '1' : null,
        hideDone: parsed.hideDone ? '1' : null,
        blocked: parsed.blocked ? '1' : null,
      });
      setViewsOpen(false);
    } catch {
      setViewError('Could not apply saved view.');
    }
  };

  const handleSaveCurrentView = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newViewName.trim() || savingView) return;
    setViewError(null);
    setSavingView(true);
    try {
      const payload: SavedFilterPayload = {
        view: viewMode,
        ...(boardSearch ? { q: boardSearch } : {}),
        ...(boardPriority ? { priority: boardPriority } : {}),
        ...(boardAssignee ? { assignee: boardAssignee } : {}),
        ...(boardLabelId ? { label: boardLabelId } : {}),
        ...(boardOverdueOnly ? { overdue: true } : {}),
        ...(boardHideDone ? { hideDone: true } : {}),
        ...(boardBlockedOnly ? { blocked: true } : {}),
      };
      await handleCreateSavedView(newViewName.trim(), JSON.stringify(payload));
      setNewViewName('');
    } catch (err: unknown) {
      setViewError(err instanceof Error ? err.message : 'Unable to save view');
    } finally {
      setSavingView(false);
    }
  };

  if (loading || !project) {
    return <ProjectBoardSkeleton />;
  }

  const openCreateTaskModal = (preferredStageId?: string) => {
    if (stages.length === 0) {
      setIsAddingStage(true);
      setErrorBanner('Add at least one stage before creating a task.');
      return;
    }
    setErrorBanner(null);
    setDefaultTaskStageId(preferredStageId || stages[0].id);
    setIsTaskModalOpen(true);
  };

  const boardQ = boardSearch.trim().toLowerCase();
  const visibleTasks = tasks.filter((t) => {
    if (boardPriority && t.priority !== boardPriority) return false;
    if (boardAssignee === 'UNASSIGNED' && t.assigneeId) return false;
    if (boardAssignee && boardAssignee !== 'UNASSIGNED' && t.assigneeId !== boardAssignee) return false;
    if (boardLabelId && !(t.labels || []).some((l) => l.id === boardLabelId)) return false;
    if (boardHideDone && t.stageDone) return false;
    if (boardBlockedOnly && (t.blockedByCount ?? 0) === 0) return false;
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
    boardSearch ||
      boardPriority ||
      boardAssignee ||
      boardLabelId ||
      boardOverdueOnly ||
      boardHideDone ||
      boardBlockedOnly
  );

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
              <h1 className="text-lg font-bold tracking-tight text-slate-900 truncate">{project.name}</h1>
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
                  onClick={() => updateUrlFilter({ view: mode === 'board' ? null : mode })}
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
              onClick={() => {
                setIsTrashModalOpen(true);
                loadTrash();
              }}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
              title="View deleted tasks & restore"
            >
              <Trash2 className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden sm:inline">Trash</span>
            </button>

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
                onChange={(e) => updateUrlFilter({ q: e.target.value || null })}
                placeholder="Search tasks on this board..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-8 pr-7 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-hidden"
              />
              {boardSearch && (
                <button
                  type="button"
                  onClick={() => updateUrlFilter({ q: null })}
                  className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <CustomSelect<TaskPriority | ''>
                value={boardPriority}
                onChange={(val) => updateUrlFilter({ priority: val || null })}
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
                onChange={(val) => updateUrlFilter({ assignee: val || null })}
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
                  onChange={(val) => updateUrlFilter({ label: val || null })}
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
                onClick={() => updateUrlFilter({ overdue: boardOverdueOnly ? null : '1' })}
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
                onClick={() => updateUrlFilter({ hideDone: boardHideDone ? null : '1' })}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  boardHideDone
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-slate-50/60 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <CheckCircle2 className="h-3 w-3" />
                <span>Hide Done</span>
              </button>

              <button
                type="button"
                onClick={() => updateUrlFilter({ blocked: boardBlockedOnly ? null : '1' })}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  boardBlockedOnly
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-slate-50/60 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <ShieldAlert className="h-3 w-3" />
                <span>Blocked</span>
              </button>

              <div className="relative" ref={viewsMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setViewError(null);
                    setViewsOpen((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  title="Saved filter presets"
                >
                  <Bookmark className="h-3 w-3 text-indigo-600" />
                  <span>Views{savedViews.length > 0 ? ` (${savedViews.length})` : ''}</span>
                </button>

                {viewsOpen && (
                  <div className="absolute right-0 top-full z-30 mt-1.5 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Saved Board Views
                      </span>
                      <button
                        type="button"
                        onClick={() => setViewsOpen(false)}
                        className="rounded p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {savedViews.length > 0 ? (
                      <div className="max-h-40 overflow-y-auto app-scroll space-y-1">
                        {savedViews.map((v) => (
                          <div
                            key={v.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/60 px-2.5 py-1.5"
                          >
                            <button
                              type="button"
                              onClick={() => applySavedView(v.filtersJson)}
                              className="flex-1 text-left text-xs font-semibold text-slate-700 hover:text-indigo-600 truncate cursor-pointer"
                            >
                              {v.name}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSavedView(v.id)}
                              className="rounded p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                              title="Delete saved view"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">No saved views yet.</p>
                    )}

                    <form onSubmit={handleSaveCurrentView} className="border-t border-slate-100 pt-2 space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={newViewName}
                          onChange={(e) => setNewViewName(e.target.value)}
                          placeholder="Save current filters as..."
                          maxLength={80}
                          className="flex-1 min-w-0 rounded-lg border border-slate-200 px-2.5 py-1 text-xs focus:border-indigo-500 focus:outline-hidden"
                        />
                        <button
                          type="submit"
                          disabled={!newViewName.trim() || savingView}
                          className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          Save
                        </button>
                      </div>
                      {viewError && <p className="text-[11px] font-medium text-rose-600">{viewError}</p>}
                    </form>
                  </div>
                )}
              </div>

              {hasBoardFilters && (
                <button
                  type="button"
                  onClick={() =>
                    updateUrlFilter({
                      q: null,
                      priority: null,
                      assignee: null,
                      label: null,
                      overdue: null,
                      hideDone: null,
                      blocked: null,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </button>
              )}

              <span className="hidden md:inline-flex items-center rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600">
                {visibleTasks.length}
                {hasBoardFilters ? ` / ${tasks.length}` : ''} tasks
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
      ) : (
        <KanbanBoard
          stages={stages}
          tasks={tasks}
          visibleTasks={visibleTasks}
          hasBoardFilters={hasBoardFilters}
          isAddingStage={isAddingStage}
          onSetIsAddingStage={setIsAddingStage}
          onCreateStage={handleCreateStage}
          onSaveStage={handleSaveStage}
          onMoveStage={handleMoveStage}
          onDeleteStage={handleDeleteStage}
          onOpenCreateTask={openCreateTaskModal}
          onOpenTask={openTaskDetails}
          onStageChange={handleStageChange}
          onReorderTasks={handleReorderStageTasks}
        />
      )}

      <CreateTaskModal
        isOpen={isTaskModalOpen}
        stages={stages}
        defaultStageId={defaultTaskStageId}
        members={members}
        currentUser={currentUser}
        onClose={() => setIsTaskModalOpen(false)}
        onSubmit={async (payload) => {
          try {
            await handleCreateTask(payload);
            setIsTaskModalOpen(false);
          } catch (err: unknown) {
            alert(err instanceof Error ? err.message : 'Failed to create task');
          }
        }}
      />

      <TaskDetailModal
        task={selectedTask}
        projectName={project.name}
        stages={stages}
        members={members}
        projectLabels={projectLabels}
        projectTasks={tasks}
        comments={comments}
        taskActivities={taskActivities}
        loadingActivities={loadingActivities}
        currentUser={currentUser}
        errorBanner={errorBanner}
        onClose={closeTaskDetails}
        onOpenTask={openTaskDetails}
        onLoadActivities={loadTaskActivities}
        onRefreshBoard={() => loadData(true)}
        onToggleWatch={handleToggleWatch}
        onCloneTask={handleCloneTask}
        onUpdateTaskFields={handleUpdateTaskFields}
        onStageChange={handleStageChange}
        onAssigneeChange={handleAssigneeChange}
        onDeleteTask={handleDeleteTask}
        onAddComment={handleAddComment}
        onUpdateComment={handleUpdateComment}
        onDeleteComment={handleDeleteComment}
        onToggleReaction={handleToggleReaction}
      />

      <EditProjectModal
        project={isEditProjectModalOpen ? project : null}
        members={members}
        onClose={() => setIsEditProjectModalOpen(false)}
        onUpdated={setProject}
        onDeleted={() => navigate(`/workspaces/${project.workspaceId}`)}
      />

      <ProjectTeamModal
        projectId={project.id}
        projectName={project.name}
        workspaceMembers={members}
        isOpen={isTeamModalOpen}
        onClose={() => setIsTeamModalOpen(false)}
      />

      <TaskTrashModal
        isOpen={isTrashModalOpen}
        loading={loadingTrash}
        deletedTasks={deletedTasks}
        onClose={() => setIsTrashModalOpen(false)}
        onRestore={handleRestoreTask}
        onPermanentDelete={handlePermanentDeleteTask}
      />

      {lastDeletedTask && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 rounded-xl bg-slate-900 px-4 py-2.5 text-xs text-white shadow-xl border border-slate-700 max-w-[92vw]"
        >
          <span className="truncate">
            Moved{' '}
            <span className="font-semibold">
              {lastDeletedTask.taskKey ? `[${lastDeletedTask.taskKey}] ` : ''}
              {lastDeletedTask.title}
            </span>{' '}
            to Trash
          </span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-400 cursor-pointer shrink-0"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={dismissUndoDelete}
            className="rounded p-0.5 text-slate-400 hover:text-white cursor-pointer shrink-0"
            aria-label="Dismiss undo notice"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
