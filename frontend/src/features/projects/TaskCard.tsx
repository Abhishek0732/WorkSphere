import React from 'react';
import { ChevronLeft, ChevronRight, Clock, ShieldAlert, UserPlus } from 'lucide-react';
import { CustomSelect } from '../../components/TaskDetailControls';
import { UserAvatar } from '../../components/UserAvatar';
import type { ProjectStage, Task, TaskPriority } from '../../types';

export const getPriorityBadge = (priority: TaskPriority) => {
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

interface TaskCardProps {
  task: Task;
  stages: ProjectStage[];
  isDragging: boolean;
  dropIndicator?: 'before' | 'after' | null;
  onDragStart: (e: React.DragEvent<HTMLDivElement>, task: Task) => void;
  onDragEnd: () => void;
  onDragOverCard?: (e: React.DragEvent<HTMLDivElement>, task: Task) => void;
  onDropOnCard?: (e: React.DragEvent<HTMLDivElement>, task: Task) => void;
  onOpen: (task: Task) => void;
  onStageChange: (taskId: string, stageId: string, version: number) => void;
  onMoveWithinStage?: (task: Task, direction: -1 | 1) => void;
}

export const TaskCard: React.FC<TaskCardProps> = ({
  task,
  stages,
  isDragging,
  dropIndicator = null,
  onDragStart,
  onDragEnd,
  onDragOverCard,
  onDropOnCard,
  onOpen,
  onStageChange,
  onMoveWithinStage,
}) => {
  const stageIndex = stages.findIndex((s) => s.id === task.stageId);
  const prevStage = stageIndex > 0 ? stages[stageIndex - 1] : null;
  const nextStage = stageIndex >= 0 && stageIndex < stages.length - 1 ? stages[stageIndex + 1] : null;
  const isOverdue = Boolean(
    task.dueDate && !task.stageDone && new Date(task.dueDate).getTime() < Date.now()
  );
  const openBlockers = task.blockedByCount ?? 0;

  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpen(task);
      return;
    }
    if (e.shiftKey && e.key === 'ArrowLeft' && prevStage) {
      e.preventDefault();
      onStageChange(task.id, prevStage.id, task.version);
      return;
    }
    if (e.shiftKey && e.key === 'ArrowRight' && nextStage) {
      e.preventDefault();
      onStageChange(task.id, nextStage.id, task.version);
      return;
    }
    if (e.shiftKey && e.key === 'ArrowUp' && onMoveWithinStage) {
      e.preventDefault();
      onMoveWithinStage(task, -1);
      return;
    }
    if (e.shiftKey && e.key === 'ArrowDown' && onMoveWithinStage) {
      e.preventDefault();
      onMoveWithinStage(task, 1);
    }
  };

  return (
    <div className="relative">
      {dropIndicator === 'before' && (
        <div className="h-1 rounded-full bg-indigo-500 mb-1.5 shadow-2xs pointer-events-none" />
      )}
      <div
        role="button"
        tabIndex={0}
        aria-label={`${task.taskKey ? `${task.taskKey} ` : ''}${task.title}, stage ${task.status}, priority ${task.priority}${openBlockers > 0 ? `, blocked by ${openBlockers} task` : ''}. Press Enter to open or Shift with arrow keys to move.`}
        draggable
        onDragStart={(e) => onDragStart(e, task)}
        onDragEnd={onDragEnd}
        onDragOver={onDragOverCard ? (e) => onDragOverCard(e, task) : undefined}
        onDrop={onDropOnCard ? (e) => onDropOnCard(e, task) : undefined}
        onKeyDown={handleCardKeyDown}
        onClick={() => onOpen(task)}
        className={`rounded-xl bg-white p-3 shadow-xs border transition-all select-none focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo-500 ${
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
          {openBlockers > 0 && (
            <span
              title={`Blocked by ${openBlockers} open task${openBlockers > 1 ? 's' : ''}`}
              className="inline-flex items-center gap-0.5 rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 border border-rose-200 shrink-0"
            >
              <ShieldAlert className="h-2.5 w-2.5" />
              <span>Blocked ({openBlockers})</span>
            </span>
          )}
        </div>

        {stages.length > 0 && (
          <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
            {prevStage && (
              <button
                type="button"
                onClick={() => onStageChange(task.id, prevStage.id, task.version)}
                title={`Move to ${prevStage.name}`}
                className="md:hidden rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
            )}
            {nextStage && (
              <button
                type="button"
                onClick={() => onStageChange(task.id, nextStage.id, task.version)}
                title={`Move to ${nextStage.name}`}
                className="md:hidden rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            )}
            <CustomSelect
              value={task.stageId || ''}
              options={stages.map((s) => ({ value: s.id, label: s.name }))}
              onChange={(stageId) => onStageChange(task.id, stageId, task.version)}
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
      {dropIndicator === 'after' && (
        <div className="h-1 rounded-full bg-indigo-500 mt-1.5 shadow-2xs pointer-events-none" />
      )}
    </div>
  );
};
