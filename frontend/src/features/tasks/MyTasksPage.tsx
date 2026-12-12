import React, { useEffect, useState } from 'react';
import { stageApi, taskApi } from '../../api/endpoints';
import { GridToolbar } from '../../components/GridToolbar';
import { MyTasksTableSkeleton } from '../../components/Skeletons';
import { CustomSelect } from '../../components/TaskDetailControls';
import { stripMarkdown } from '../comments/RichCommentContent';
import type { ProjectStage, Task, TaskPriority, TaskStatus } from '../../types';
import {
  CheckSquare,
  Clock,
  ArrowUpRight,
  FolderKanban,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { Link } from 'react-router-dom';

const MY_TASKS_PAGE_SIZE = 12;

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

export const MyTasksPage: React.FC = () => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [stagesByProject, setStagesByProject] = useState<Record<string, ProjectStage[]>>({});
  const [knownStageNames, setKnownStageNames] = useState<string[]>([]);

  // Filters & Search
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedStage, setSelectedStage] = useState<TaskStatus>('');
  const [selectedPriority, setSelectedPriority] = useState<TaskPriority | ''>('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'default' | 'dueAsc' | 'priorityDesc' | 'newest'>('default');

  // Pagination
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadTasks = async (targetPage = page, silent = false) => {
    try {
      if (!silent) setLoading(true);
      setErrorBanner(null);

      const res = await taskApi.myTasks({
        status: selectedStage || undefined,
        priority: selectedPriority || undefined,
        q: debouncedSearch || undefined,
        page: targetPage,
        size: MY_TASKS_PAGE_SIZE,
      });

      setTasks(res.content);
      setPage(res.page);
      setTotalPages(res.totalPages);
      setTotalElements(res.totalElements);

      const uniqueProjectIds = Array.from(new Set(res.content.map((t) => t.projectId)));
      let latestStageMap = stagesByProject;

      const missingProjectIds = uniqueProjectIds.filter((pid) => !stagesByProject[pid]);
      if (missingProjectIds.length > 0) {
        const entries = await Promise.all(
          missingProjectIds.map(async (pid) => {
            try {
              const stages = await stageApi.list(pid);
              return [pid, stages] as const;
            } catch {
              return [pid, []] as const;
            }
          })
        );
        latestStageMap = { ...stagesByProject, ...Object.fromEntries(entries) };
        setStagesByProject(latestStageMap);
      }

      // Collect unique stage labels across fetched projects & tasks for the Stage filter dropdown
      const stageSet = new Set<string>(knownStageNames);
      res.content.forEach((t) => {
        if (t.status) stageSet.add(t.status);
      });
      Object.values(latestStageMap).forEach((stageList) => {
        stageList.forEach((s) => stageSet.add(s.name));
      });
      setKnownStageNames(Array.from(stageSet));
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to load assigned tasks');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks(page);
  }, [selectedStage, selectedPriority, debouncedSearch, page]);

  const handleStageChange = async (task: Task, targetStageId: string) => {
    const projectStages = stagesByProject[task.projectId] || [];
    const targetStage = projectStages.find((s) => s.id === targetStageId);
    if (!targetStage) return;

    setErrorBanner(null);
    setTasks((prev) =>
      prev.map((t) =>
        t.id === task.id
          ? { ...t, stageId: targetStage.id, status: targetStage.name, stageDone: targetStage.done }
          : t
      )
    );

    try {
      await taskApi.updateStatus(task.id, {
        stageId: targetStage.id,
        status: targetStage.name,
        version: task.version,
      });
      await loadTasks(page, true);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update task stage');
      await loadTasks(page, true);
    }
  };

  const hasActiveFilters = Boolean(searchInput || selectedStage || selectedPriority || overdueOnly || sortBy !== 'default');

  const resetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setSelectedStage('');
    setSelectedPriority('');
    setOverdueOnly(false);
    setSortBy('default');
    setPage(0);
  };

  const nowMs = Date.now();
  const priorityOrder: Record<TaskPriority, number> = { URGENT: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };

  const visibleTasks = tasks
    .filter((task) => {
      if (!overdueOnly) return true;
      return Boolean(
        task.dueDate &&
          !task.stageDone &&
          task.status.toUpperCase() !== 'DONE' &&
          new Date(task.dueDate).getTime() < nowMs
      );
    })
    .slice()
    .sort((a, b) => {
      if (sortBy === 'dueAsc') {
        const ta = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        const tb = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        return ta - tb;
      }
      if (sortBy === 'priorityDesc') {
        return priorityOrder[b.priority] - priorityOrder[a.priority];
      }
      if (sortBy === 'newest') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      return 0;
    });

  return (
    <div className="flex flex-col gap-5 lg:flex-1 lg:min-h-0">
      {/* Header */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Tasks</h1>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 border border-indigo-200/60">
              {totalElements} {totalElements === 1 ? 'task' : 'tasks'}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Track, search, and update all deliverables assigned to you across projects.
          </p>
        </div>
      </div>

      {/* Search, Filter & Inline Pagination Toolbar */}
      <GridToolbar
        searchValue={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder="Search tasks or projects..."
        hasFilters={hasActiveFilters}
        onResetFilters={resetFilters}
        pagination={{
          page,
          totalPages,
          totalElements,
          pageSize: MY_TASKS_PAGE_SIZE,
          onPageChange: setPage,
        }}
      >
        <CustomSelect
          value={selectedStage}
          onChange={(val) => {
            setSelectedStage(val);
            setPage(0);
          }}
          options={[
            { value: '', label: 'All Stages' },
            ...knownStageNames.map((stageName) => ({ value: stageName, label: stageName })),
          ]}
          minMenuWidth={170}
          triggerClassName="px-3 py-2 text-xs font-semibold"
        />

        <CustomSelect<TaskPriority | ''>
          value={selectedPriority}
          onChange={(val) => {
            setSelectedPriority(val);
            setPage(0);
          }}
          options={[
            { value: '', label: 'All Priorities' },
            { value: 'URGENT', label: 'Urgent', badgeClass: getPriorityBadge('URGENT') },
            { value: 'HIGH', label: 'High', badgeClass: getPriorityBadge('HIGH') },
            { value: 'MEDIUM', label: 'Medium', badgeClass: getPriorityBadge('MEDIUM') },
            { value: 'LOW', label: 'Low', badgeClass: getPriorityBadge('LOW') },
          ]}
          minMenuWidth={165}
          triggerClassName="px-3 py-2 text-xs font-semibold"
        />

        <button
          type="button"
          onClick={() => setOverdueOnly((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            overdueOnly
              ? 'border-rose-300 bg-rose-50 text-rose-700'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          <span>Overdue</span>
        </button>

        <CustomSelect<'default' | 'dueAsc' | 'priorityDesc' | 'newest'>
          value={sortBy}
          onChange={(val) => setSortBy(val)}
          options={[
            { value: 'default', label: 'Sort: Default' },
            { value: 'dueAsc', label: 'Due Date (Soonest)' },
            { value: 'priorityDesc', label: 'Priority (Highest)' },
            { value: 'newest', label: 'Newest First' },
          ]}
          minMenuWidth={170}
          triggerClassName="px-3 py-2 text-xs font-semibold"
        />
      </GridToolbar>

      {errorBanner && (
        <div className="rounded-lg bg-amber-50 p-3.5 text-xs font-medium text-amber-800 border border-amber-200">
          {errorBanner}
        </div>
      )}

      {loading ? (
        <MyTasksTableSkeleton />
      ) : visibleTasks.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-6 sm:p-12 text-center">
          <CheckSquare className="mx-auto h-12 w-12 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-800">No matching tasks found</h3>
          <p className="mt-1 text-sm text-slate-500">
            {hasActiveFilters
              ? 'Try clearing your search or filters to view all assigned tasks.'
              : 'You do not have any tasks assigned to you right now.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col lg:flex-1 lg:min-h-0">
          <div className="flex flex-col lg:flex-1 lg:min-h-0 overflow-hidden rounded-2xl bg-white shadow-xs border border-slate-200">
            {/* Desktop Column Header (Pinned) */}
            <div className="shrink-0 hidden lg:grid lg:grid-cols-12 gap-4 border-b border-slate-200 bg-slate-50 px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <div className="col-span-5">Task</div>
              <div className="col-span-2">Project</div>
              <div className="col-span-1">Priority</div>
              <div className="col-span-2">Due Date</div>
              <div className="col-span-2 text-right">Stage & Action</div>
            </div>

            <div className="divide-y divide-slate-100 lg:flex-1 lg:min-h-0 lg:overflow-y-auto app-scroll">
              {visibleTasks.map((task) => {
                const projectStages = stagesByProject[task.projectId] || [];
                const isOverdue = Boolean(
                  task.dueDate &&
                    !task.stageDone &&
                    task.status.toUpperCase() !== 'DONE' &&
                    new Date(task.dueDate).getTime() < nowMs
                );

                return (
                  <div
                    key={task.id}
                    className="flex flex-col gap-2.5 lg:grid lg:grid-cols-12 lg:gap-4 lg:items-center px-3.5 py-3 sm:px-5 sm:py-4 hover:bg-slate-50/70 transition-colors"
                  >
                    {/* Task Title, Description & Reporter */}
                    <div className="lg:col-span-5 space-y-1 min-w-0">
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                          {task.stageDone && (
                            <span title="Completed stage" className="text-emerald-600 shrink-0">
                              <CheckCircle2 className="h-4 w-4" />
                            </span>
                          )}
                          {task.taskKey && (
                            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                              {task.taskKey}
                            </span>
                          )}
                          <Link
                            to={`/projects/${task.projectId}/tasks/${task.id}`}
                            className="text-sm font-semibold text-slate-900 hover:text-indigo-600 transition-colors truncate"
                            title={task.title}
                          >
                            {task.title}
                          </Link>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 lg:hidden">
                          <span
                            className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${getPriorityBadge(
                              task.priority
                            )}`}
                          >
                            {task.priority}
                          </span>
                          <Link
                            to={`/projects/${task.projectId}/tasks/${task.id}`}
                            className="rounded-md p-1 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 transition-colors"
                            title="Open Task Details"
                          >
                            <ArrowUpRight className="h-4 w-4" />
                          </Link>
                        </div>
                      </div>

                      {task.labels && task.labels.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {task.labels.slice(0, 4).map((lbl) => (
                            <span
                              key={lbl.id}
                              className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                              style={{ backgroundColor: lbl.color || '#6366f1' }}
                            >
                              {lbl.name}
                            </span>
                          ))}
                        </div>
                      )}

                      {task.description && (
                        <p className="text-xs text-slate-500 line-clamp-1">{stripMarkdown(task.description)}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                        <span>
                          Reported by <span className="font-medium text-slate-600">{task.createdByName}</span>
                        </span>
                        {(task.subtaskCount ?? 0) > 0 && (
                          <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            ✓ {task.completedSubtaskCount ?? 0}/{task.subtaskCount}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Mobile compact meta + Desktop columns */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100 lg:border-t-0 lg:pt-0 lg:contents">
                      <div className="flex flex-wrap items-center gap-2 min-w-0 lg:contents">
                        {/* Project Pill */}
                        <div className="lg:col-span-2 min-w-0">
                          <Link
                            to={`/projects/${task.projectId}`}
                            className="inline-flex items-center gap-1.5 max-w-[180px] sm:max-w-full rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 transition-colors"
                            title={task.projectName || 'Open Project'}
                          >
                            <FolderKanban className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                            <span className="truncate">{task.projectName || 'View Project'}</span>
                          </Link>
                        </div>

                        {/* Priority Badge (Desktop column; mobile shows in top row) */}
                        <div className="hidden lg:block lg:col-span-1">
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${getPriorityBadge(
                              task.priority
                            )}`}
                          >
                            {task.priority}
                          </span>
                        </div>

                        {/* Due Date */}
                        <div className="lg:col-span-2">
                          {task.dueDate ? (
                            <div
                              className={`inline-flex items-center gap-1 text-xs font-medium ${
                                isOverdue ? 'text-rose-600' : 'text-slate-600'
                              }`}
                            >
                              {isOverdue ? (
                                <AlertTriangle className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                              ) : (
                                <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                              )}
                              <span>
                                {isOverdue ? 'Overdue • ' : ''}
                                {new Date(task.dueDate).toLocaleDateString([], {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric',
                                })}
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">No due date</span>
                          )}
                        </div>
                      </div>

                      {/* Stage Selector & Board Link */}
                      <div className="lg:col-span-2 flex items-center justify-end gap-2 shrink-0 ml-auto lg:ml-0">
                        {projectStages.length > 0 ? (
                          <CustomSelect
                            value={task.stageId || ''}
                            options={projectStages.map((stage) => ({ value: stage.id, label: stage.name }))}
                            onChange={(stageId) => handleStageChange(task, stageId)}
                            placeholder={task.status}
                            align="right"
                            minMenuWidth={170}
                            triggerClassName="px-2.5 py-1 text-xs font-semibold max-w-[140px]"
                            title="Move task to another stage"
                          />
                        ) : (
                          <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700">
                            {task.status}
                          </span>
                        )}

                        <Link
                          to={`/projects/${task.projectId}/tasks/${task.id}`}
                          className="hidden lg:inline-flex rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 transition-colors shrink-0"
                          title="Open Task Details"
                        >
                          <ArrowUpRight className="h-4 w-4" />
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
