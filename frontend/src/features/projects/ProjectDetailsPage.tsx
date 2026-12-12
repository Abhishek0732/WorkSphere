import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  Calendar as CalendarIcon,
  CheckCircle2,
  Columns3,
  LayoutGrid,
  List as ListIcon,
  Pencil,
  Plus,
  Search,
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
import { getPriorityBadge } from './TaskCard';
import { useProjectBoard } from './hooks/useProjectBoard';
import type { TaskPriority } from '../../types';

export const ProjectDetailsPage: React.FC = () => {
  const { id, taskId } = useParams<{ id: string; taskId?: string }>();
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();

  const {
    project,
    setProject,
    stages,
    tasks,
    members,
    projectLabels,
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
    handleAssigneeChange,
    handleUpdateTaskFields,
    handleDeleteTask,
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
  const [isAddingStage, setIsAddingStage] = useState(false);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [defaultTaskStageId, setDefaultTaskStageId] = useState('');
  const [viewMode, setViewMode] = useState<'board' | 'list' | 'calendar'>('board');

  const [boardSearch, setBoardSearch] = useState('');
  const [boardPriority, setBoardPriority] = useState<TaskPriority | ''>('');
  const [boardAssignee, setBoardAssignee] = useState('');
  const [boardLabelId, setBoardLabelId] = useState('');
  const [boardOverdueOnly, setBoardOverdueOnly] = useState(false);
  const [boardHideDone, setBoardHideDone] = useState(false);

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
                onChange={setBoardPriority}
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
                onChange={setBoardAssignee}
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
                  onChange={setBoardLabelId}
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
        comments={comments}
        taskActivities={taskActivities}
        loadingActivities={loadingActivities}
        currentUser={currentUser}
        errorBanner={errorBanner}
        onClose={closeTaskDetails}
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
    </div>
  );
};
