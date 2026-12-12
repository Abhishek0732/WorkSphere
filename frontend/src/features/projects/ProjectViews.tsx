import React, { useMemo, useState } from 'react';
import { UserAvatar } from '../../components/UserAvatar';
import { CustomSelect } from '../../components/TaskDetailControls';
import type { ProjectStage, Task, TaskPriority } from '../../types';
import { ChevronLeft, ChevronRight, Clock, ArrowUpDown } from 'lucide-react';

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

interface ProjectViewProps {
  tasks: Task[];
  stages: ProjectStage[];
  onOpenTask: (task: Task) => void;
  onChangeStage: (taskId: string, stageId: string, version: number) => void;
}

export const ProjectListView: React.FC<ProjectViewProps> = ({
  tasks,
  stages,
  onOpenTask,
  onChangeStage,
}) => {
  const [sortKey, setSortKey] = useState<'title' | 'priority' | 'dueDate'>('dueDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const priorityOrder: Record<TaskPriority, number> = { URGENT: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };

  const sorted = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...tasks].sort((a, b) => {
      if (sortKey === 'title') return a.title.localeCompare(b.title) * dir;
      if (sortKey === 'priority') return (priorityOrder[a.priority] - priorityOrder[b.priority]) * dir;
      const da = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      const db = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      return (da - db) * dir;
    });
  }, [tasks, sortKey, sortDir]);

  const toggleSort = (key: 'title' | 'priority' | 'dueDate') => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'priority' ? 'desc' : 'asc');
    }
  };

  if (tasks.length === 0) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
        No matching tasks to show in list view.
      </div>
    );
  }

  return (
    <div className="flex flex-col lg:flex-1 lg:min-h-0 overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-xs">
      <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto app-scroll">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 z-10 bg-slate-50 shadow-[0_1px_0_0_rgba(226,232,240,0.8)]">
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th className="py-3 pl-4 pr-3">
                <button type="button" onClick={() => toggleSort('title')} className="inline-flex items-center gap-1 cursor-pointer">
                  <span>Task</span>
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="py-3 px-3">Stage</th>
              <th className="py-3 px-3">
                <button type="button" onClick={() => toggleSort('priority')} className="inline-flex items-center gap-1 cursor-pointer">
                  <span>Priority</span>
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="py-3 px-3">Assignee</th>
              <th className="py-3 pl-3 pr-4">
                <button type="button" onClick={() => toggleSort('dueDate')} className="inline-flex items-center gap-1 cursor-pointer">
                  <span>Due Date</span>
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sorted.map((task) => {
              const overdue = Boolean(
                task.dueDate && !task.stageDone && new Date(task.dueDate).getTime() < Date.now()
              );
              return (
                <tr key={task.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 pl-4 pr-3">
                    <button
                      type="button"
                      onClick={() => onOpenTask(task)}
                      className="text-left group cursor-pointer"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        {task.taskKey && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                            {task.taskKey}
                          </span>
                        )}
                        <span className="text-sm font-semibold text-slate-900 group-hover:text-indigo-600">
                          {task.title}
                        </span>
                        {(task.subtaskCount ?? 0) > 0 && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            ✓ {task.completedSubtaskCount ?? 0}/{task.subtaskCount}
                          </span>
                        )}
                      </div>
                      {task.labels && task.labels.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {task.labels.slice(0, 3).map((l) => (
                            <span
                              key={l.id}
                              className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                              style={{ backgroundColor: l.color }}
                            >
                              {l.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </button>
                  </td>
                  <td className="py-3 px-3">
                    <CustomSelect
                      value={task.stageId || ''}
                      options={stages.map((s) => ({ value: s.id, label: s.name }))}
                      onChange={(stageId) => onChangeStage(task.id, stageId, task.version)}
                      minMenuWidth={150}
                      triggerClassName="px-2.5 py-1 text-xs font-medium"
                    />
                  </td>
                  <td className="py-3 px-3">
                    <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${getPriorityBadge(task.priority)}`}>
                      {task.priority}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    {task.assigneeId ? (
                      <div className="flex items-center gap-2">
                        <UserAvatar name={task.assigneeName} avatarUrl={task.assigneeAvatarUrl} size="sm" />
                        <span className="text-xs text-slate-700">{task.assigneeName}</span>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">Unassigned</span>
                    )}
                  </td>
                  <td className="py-3 pl-3 pr-4">
                    {task.dueDate ? (
                      <span className={`inline-flex items-center gap-1 text-xs font-medium ${overdue ? 'text-rose-600' : 'text-slate-600'}`}>
                        <Clock className="h-3 w-3" />
                        {new Date(task.dueDate).toLocaleDateString()}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const ProjectCalendarView: React.FC<{
  tasks: Task[];
  onOpenTask: (task: Task) => void;
}> = ({ tasks, onOpenTask }) => {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startDay = new Date(year, month, 1).getDay();

  const tasksByDateKey = useMemo(() => {
    const map: Record<string, Task[]> = {};
    tasks.forEach((t) => {
      if (!t.dueDate) return;
      const d = new Date(t.dueDate);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      if (!map[key]) map[key] = [];
      map[key].push(t);
    });
    return map;
  }, [tasks]);

  const cells: Array<number | null> = [];
  for (let i = 0; i < startDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div className="flex flex-col lg:flex-1 lg:min-h-0 rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
      <div className="shrink-0 flex items-center justify-between border-b border-slate-200 px-4 py-3 bg-slate-50/70">
        <h3 className="text-sm font-bold text-slate-900">
          {cursor.toLocaleDateString([], { month: 'long', year: 'numeric' })}
        </h3>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month - 1, 1))}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const n = new Date();
              setCursor(new Date(n.getFullYear(), n.getMonth(), 1));
            }}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month + 1, 1))}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="shrink-0 grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-[11px] font-bold uppercase text-slate-500 py-2">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 lg:flex-1 lg:min-h-0 lg:overflow-y-auto app-scroll">
        {cells.map((day, idx) => {
          const dayTasks = day ? tasksByDateKey[`${year}-${month}-${day}`] || [] : [];
          return (
            <div key={idx} className="min-h-[96px] p-1.5 bg-white">
              {day && (
                <>
                  <div className="text-[11px] font-semibold text-slate-500 mb-1">{day}</div>
                  <div className="space-y-1">
                    {dayTasks.slice(0, 3).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onOpenTask(t)}
                        className="w-full text-left rounded px-1.5 py-0.5 text-[10px] font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 truncate cursor-pointer"
                        title={`${t.taskKey ? `[${t.taskKey}] ` : ''}${t.title}`}
                      >
                        {t.taskKey ? `${t.taskKey} ` : ''}
                        {t.title}
                      </button>
                    ))}
                    {dayTasks.length > 3 && (
                      <div className="text-[10px] text-slate-400 px-1">+{dayTasks.length - 3} more</div>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
