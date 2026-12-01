import React, { useEffect, useState } from 'react';
import { stageApi, taskApi } from '../../api/endpoints';
import { PaginationControls } from '../../components/PaginationControls';
import type { ProjectStage, Task, TaskPriority, TaskStatus } from '../../types';
import {
  CheckSquare,
  Clock,
  ArrowUpRight,
  Search,
  FolderKanban,
  AlertTriangle,
  X,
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

  const hasActiveFilters = Boolean(searchInput || selectedStage || selectedPriority);

  const resetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setSelectedStage('');
    setSelectedPriority('');
    setPage(0);
  };

  const nowMs = Date.now();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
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

      {/* Search & Filter Toolbar */}
      <div className="rounded-2xl bg-white p-4 shadow-xs border border-slate-200 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by task title, description, or project..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              title="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedStage}
            onChange={(e) => {
              setSelectedStage(e.target.value);
              setPage(0);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs focus:border-indigo-500 focus:outline-hidden cursor-pointer"
          >
            <option value="">All Stages</option>
            {knownStageNames.map((stageName) => (
              <option key={stageName} value={stageName}>
                {stageName}
              </option>
            ))}
          </select>

          <select
            value={selectedPriority}
            onChange={(e) => {
              setSelectedPriority(e.target.value as TaskPriority | '');
              setPage(0);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs focus:border-indigo-500 focus:outline-hidden cursor-pointer"
          >
            <option value="">All Priorities</option>
            <option value="URGENT">Urgent</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {errorBanner && (
        <div className="rounded-lg bg-amber-50 p-3.5 text-xs font-medium text-amber-800 border border-amber-200">
          {errorBanner}
        </div>
      )}

      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
        </div>
      ) : tasks.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-12 text-center">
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
        <div>
          <div className="overflow-hidden rounded-2xl bg-white shadow-xs border border-slate-200">
            {/* Desktop Column Header */}
            <div className="hidden lg:grid lg:grid-cols-12 gap-4 border-b border-slate-200 bg-slate-50/70 px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <div className="col-span-5">Task</div>
              <div className="col-span-2">Project</div>
              <div className="col-span-1">Priority</div>
              <div className="col-span-2">Due Date</div>
              <div className="col-span-2 text-right">Stage & Action</div>
            </div>

            <div className="divide-y divide-slate-100">
              {tasks.map((task) => {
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
                    className="grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 items-start lg:items-center px-5 py-4 hover:bg-slate-50/70 transition-colors"
                  >
                    {/* Task Title, Description & Reporter */}
                    <div className="lg:col-span-5 space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        {task.stageDone && (
                          <span title="Completed stage" className="text-emerald-600 shrink-0">
                            <CheckCircle2 className="h-4 w-4" />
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

                      {task.description && (
                        <p className="text-xs text-slate-500 line-clamp-1">{task.description}</p>
                      )}

                      <p className="text-[11px] text-slate-400">
                        Reported by <span className="font-medium text-slate-600">{task.createdByName}</span>
                      </p>
                    </div>

                    {/* Project Pill */}
                    <div className="lg:col-span-2 min-w-0">
                      <Link
                        to={`/projects/${task.projectId}`}
                        className="inline-flex items-center gap-1.5 max-w-full rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 transition-colors"
                        title={task.projectName || 'Open Project'}
                      >
                        <FolderKanban className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                        <span className="truncate">{task.projectName || 'View Project'}</span>
                      </Link>
                    </div>

                    {/* Priority Badge */}
                    <div className="lg:col-span-1">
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
                          className={`inline-flex items-center gap-1.5 text-xs font-medium ${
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

                    {/* Stage Selector & Board Link */}
                    <div className="lg:col-span-2 flex items-center lg:justify-end gap-2">
                      {projectStages.length > 0 ? (
                        <select
                          value={task.stageId || ''}
                          onChange={(e) => handleStageChange(task, e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 shadow-2xs focus:border-indigo-500 focus:outline-hidden cursor-pointer max-w-[140px] truncate"
                          title="Move task to another stage"
                        >
                          {!task.stageId && <option value="" disabled>{task.status}</option>}
                          {projectStages.map((stage) => (
                            <option key={stage.id} value={stage.id}>
                              {stage.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700">
                          {task.status}
                        </span>
                      )}

                      <Link
                        to={`/projects/${task.projectId}/tasks/${task.id}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 transition-colors shrink-0"
                        title="Open Task Details"
                      >
                        <ArrowUpRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <PaginationControls
            page={page}
            totalPages={totalPages}
            totalElements={totalElements}
            pageSize={MY_TASKS_PAGE_SIZE}
            onPageChange={setPage}
            itemLabel="tasks"
          />
        </div>
      )}
    </div>
  );
};
