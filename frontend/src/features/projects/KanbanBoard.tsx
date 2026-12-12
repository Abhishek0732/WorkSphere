import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { TaskCard } from './TaskCard';
import type { ProjectStage, Task } from '../../types';

interface KanbanBoardProps {
  stages: ProjectStage[];
  tasks: Task[];
  visibleTasks: Task[];
  hasBoardFilters: boolean;
  isAddingStage: boolean;
  onSetIsAddingStage: (open: boolean) => void;
  onCreateStage: (name: string, done: boolean) => Promise<void>;
  onSaveStage: (stageId: string, name: string, done: boolean) => Promise<void>;
  onMoveStage: (index: number, direction: -1 | 1) => Promise<void>;
  onDeleteStage: (stage: ProjectStage) => Promise<void>;
  onOpenCreateTask: (stageId?: string) => void;
  onOpenTask: (task: Task) => void;
  onStageChange: (taskId: string, stageId: string, version: number, targetPosition?: number) => Promise<void>;
  onReorderTasks: (stageId: string, orderedTaskIds: string[]) => Promise<void>;
}

export const KanbanBoard: React.FC<KanbanBoardProps> = ({
  stages,
  tasks,
  visibleTasks,
  hasBoardFilters,
  isAddingStage,
  onSetIsAddingStage,
  onCreateStage,
  onSaveStage,
  onMoveStage,
  onDeleteStage,
  onOpenCreateTask,
  onOpenTask,
  onStageChange,
  onReorderTasks,
}) => {
  const [newStageName, setNewStageName] = useState('');
  const [newStageDone, setNewStageDone] = useState(false);
  const [isSavingStage, setIsSavingStage] = useState(false);

  const [editingStageId, setEditingStageId] = useState<string | null>(null);
  const [editStageName, setEditStageName] = useState('');
  const [editStageDone, setEditStageDone] = useState(false);

  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverStageId, setDragOverStageId] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<{ taskId: string; edge: 'before' | 'after' } | null>(null);

  const unassignedStageTasks = visibleTasks.filter(
    (t) => !t.stageId || !stages.some((s) => s.id === t.stageId)
  );

  const submitCreateStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStageName.trim() || isSavingStage) return;
    setIsSavingStage(true);
    try {
      await onCreateStage(newStageName.trim(), newStageDone);
      setNewStageName('');
      setNewStageDone(false);
      onSetIsAddingStage(false);
    } finally {
      setIsSavingStage(false);
    }
  };

  const submitEditStage = async (stageId: string) => {
    if (!editStageName.trim() || isSavingStage) return;
    setIsSavingStage(true);
    try {
      await onSaveStage(stageId, editStageName.trim(), editStageDone);
      setEditingStageId(null);
    } finally {
      setIsSavingStage(false);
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
    setDragOverTarget(null);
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
      setDragOverTarget(null);
    }
  };

  const handleCardDragOver = (e: React.DragEvent<HTMLDivElement>, targetTask: Task) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const currentId = draggedTaskId;
    if (currentId === targetTask.id) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const edge: 'before' | 'after' = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    if (targetTask.stageId && dragOverStageId !== targetTask.stageId) {
      setDragOverStageId(targetTask.stageId);
    }
    if (dragOverTarget?.taskId !== targetTask.id || dragOverTarget.edge !== edge) {
      setDragOverTarget({ taskId: targetTask.id, edge });
    }
  };

  const handleDropOnCard = async (
    e: React.DragEvent<HTMLDivElement>,
    targetTask: Task,
    targetStage: ProjectStage,
    columnTasks: Task[]
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const sourceId = e.dataTransfer.getData('text/plain') || draggedTaskId;
    const rect = e.currentTarget.getBoundingClientRect();
    const insertAfter = e.clientY >= rect.top + rect.height / 2;
    setDraggedTaskId(null);
    setDragOverStageId(null);
    setDragOverTarget(null);
    if (!sourceId || sourceId === targetTask.id) return;
    const draggedTask = tasks.find((t) => t.id === sourceId);
    if (!draggedTask) return;

    if (draggedTask.stageId === targetStage.id) {
      const remaining = columnTasks.filter((t) => t.id !== draggedTask.id);
      const targetIdx = remaining.findIndex((t) => t.id === targetTask.id);
      if (targetIdx === -1) return;
      const insertIdx = Math.max(0, Math.min(targetIdx + (insertAfter ? 1 : 0), remaining.length));
      remaining.splice(insertIdx, 0, draggedTask);
      await onReorderTasks(
        targetStage.id,
        remaining.map((t) => t.id)
      );
      return;
    }

    const fullStageTasks = tasks
      .filter((t) => t.stageId === targetStage.id)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    const fullTargetIdx = fullStageTasks.findIndex((t) => t.id === targetTask.id);
    const targetPosition =
      fullTargetIdx >= 0 ? fullTargetIdx + (insertAfter ? 1 : 0) : fullStageTasks.length;
    await onStageChange(draggedTask.id, targetStage.id, draggedTask.version, targetPosition);
  };

  const handleColumnDrop = async (e: React.DragEvent<HTMLDivElement>, targetStage: ProjectStage) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
    setDraggedTaskId(null);
    setDragOverStageId(null);
    setDragOverTarget(null);
    if (!taskId) return;
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.stageId === targetStage.id) return;
    await onStageChange(task.id, targetStage.id, task.version);
  };

  const handleMoveWithinStage = async (task: Task, direction: -1 | 1, columnTasks: Task[]) => {
    if (!task.stageId) return;
    const index = columnTasks.findIndex((t) => t.id === task.id);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= columnTasks.length) return;
    const reordered = [...columnTasks];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    await onReorderTasks(
      task.stageId,
      reordered.map((t) => t.id)
    );
  };

  if (stages.length === 0 && unassignedStageTasks.length === 0 && !hasBoardFilters) {
    return (
      <div className="flex-1 flex items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white/60 p-5 sm:p-10">
        <div className="w-full max-w-md text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Columns3 className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">Your board has no stages yet</h3>
            <p className="mt-1 text-xs text-slate-500">
              Create the exact stages your workflow needs (for example: Backlog, Design, In Progress, QA, Done).
            </p>
          </div>

          {isAddingStage ? (
            <form
              onSubmit={submitCreateStage}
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
                  placeholder="e.g. Backlog, In Progress, Review, Done"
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
                <span>Marks tasks in this stage as completed (used for analytics)</span>
              </label>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onSetIsAddingStage(false);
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
              onClick={() => onSetIsAddingStage(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 shadow-xs cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Your First Stage</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3 sm:gap-4 overflow-x-auto pb-2 lg:flex-1 lg:min-h-0 items-stretch snap-x snap-mandatory sm:snap-none">
      {unassignedStageTasks.length > 0 && (
        <div className="w-[84vw] max-w-[304px] sm:w-76 shrink-0 snap-start flex flex-col rounded-xl bg-amber-50/80 border border-amber-200/80 p-3 min-h-[320px] max-h-[640px] lg:min-h-0 lg:max-h-none lg:h-full">
          <div className="flex items-center justify-between pb-2 shrink-0">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-800">Unstaged Tasks</span>
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-200 text-xs font-bold text-amber-900">
              {unassignedStageTasks.length}
            </span>
          </div>
          <p className="text-[11px] text-amber-700 pb-2 shrink-0">Drag these tasks into any stage you create.</p>
          <div className="kanban-column-scroll space-y-2 flex-1 min-h-0 overflow-y-auto pr-1">
            {unassignedStageTasks.map((t) => (
              <TaskCard
                key={t.id}
                task={t}
                stages={stages}
                isDragging={draggedTaskId === t.id}
                onDragStart={handleTaskDragStart}
                onDragEnd={handleTaskDragEnd}
                onOpen={onOpenTask}
                onStageChange={onStageChange}
              />
            ))}
          </div>
        </div>
      )}

      {stages.map((stage, idx) => {
        const columnTasks = visibleTasks
          .filter((t) => t.stageId === stage.id)
          .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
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
              isDropTarget ? 'bg-indigo-50/80 ring-2 ring-indigo-400 ring-inset' : 'bg-slate-100/80'
            }`}
          >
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
                      if (e.key === 'Enter') submitEditStage(stage.id);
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
                      onClick={() => submitEditStage(stage.id)}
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
                    <span
                      className="text-xs font-bold uppercase tracking-wider text-slate-700 truncate"
                      title={stage.name}
                    >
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
                      onClick={() => onMoveStage(idx, -1)}
                      disabled={idx === 0}
                      className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                      title="Move stage left"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onMoveStage(idx, 1)}
                      disabled={idx === stages.length - 1}
                      className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                      title="Move stage right"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingStageId(stage.id);
                        setEditStageName(stage.name);
                        setEditStageDone(stage.done);
                      }}
                      className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-indigo-600 cursor-pointer"
                      title="Rename or configure stage"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteStage(stage)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      title="Delete stage"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              )}
            </div>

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
                columnTasks.map((t) => (
                  <TaskCard
                    key={t.id}
                    task={t}
                    stages={stages}
                    isDragging={draggedTaskId === t.id}
                    dropIndicator={
                      dragOverTarget?.taskId === t.id && draggedTaskId !== t.id
                        ? dragOverTarget.edge
                        : null
                    }
                    onDragStart={handleTaskDragStart}
                    onDragEnd={handleTaskDragEnd}
                    onDragOverCard={handleCardDragOver}
                    onDropOnCard={(e, target) => handleDropOnCard(e, target, stage, columnTasks)}
                    onOpen={onOpenTask}
                    onStageChange={onStageChange}
                    onMoveWithinStage={(item, dir) => handleMoveWithinStage(item, dir, columnTasks)}
                  />
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => onOpenCreateTask(stage.id)}
              className="mt-2 shrink-0 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add task</span>
            </button>
          </div>
        );
      })}

      <div className="w-72 shrink-0">
        {isAddingStage ? (
          <form
            onSubmit={submitCreateStage}
            className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-sm space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">New Stage</span>
              <button
                type="button"
                onClick={() => {
                  onSetIsAddingStage(false);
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
                  onSetIsAddingStage(false);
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
                  onSetIsAddingStage(false);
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
            onClick={() => onSetIsAddingStage(true)}
            className="w-full flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300/80 bg-slate-100/40 p-4 text-xs font-semibold text-slate-600 hover:border-indigo-400 hover:bg-indigo-50/40 hover:text-indigo-700 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Stage</span>
          </button>
        )}
      </div>
    </div>
  );
};
