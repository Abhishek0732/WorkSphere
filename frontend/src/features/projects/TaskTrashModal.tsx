import React, { useState } from 'react';
import { RotateCcw, Trash2, X } from 'lucide-react';
import type { Task } from '../../types';

interface TaskTrashModalProps {
  isOpen: boolean;
  loading: boolean;
  deletedTasks: Task[];
  onClose: () => void;
  onRestore: (taskId: string) => Promise<void>;
  onPermanentDelete: (taskId: string) => Promise<void>;
}

export const TaskTrashModal: React.FC<TaskTrashModalProps> = ({
  isOpen,
  loading,
  deletedTasks,
  onClose,
  onRestore,
  onPermanentDelete,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const runAction = async (taskId: string, fn: (id: string) => Promise<void>) => {
    setError(null);
    setBusyId(taskId);
    try {
      await fn(taskId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-slate-500" />
            <h2 className="text-sm font-bold text-slate-900">Project Trash</h2>
            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700">
              {deletedTasks.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="bg-rose-50 border-b border-rose-200 px-5 py-2 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="flex-1 overflow-y-auto app-scroll p-4 space-y-2">
          {loading ? (
            <div className="py-10 text-center text-xs text-slate-500">Loading deleted tasks...</div>
          ) : deletedTasks.length === 0 ? (
            <div className="py-10 text-center space-y-1">
              <p className="text-sm font-semibold text-slate-700">Trash is empty</p>
              <p className="text-xs text-slate-400">
                Tasks moved to trash appear here so you can restore them anytime.
              </p>
            </div>
          ) : (
            deletedTasks.map((task) => (
              <div
                key={task.id}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {task.taskKey && (
                      <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                        {task.taskKey}
                      </span>
                    )}
                    <span className="text-xs font-semibold text-slate-900 truncate">{task.title}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Stage: {task.status}
                    {task.deletedAt
                      ? ` • Deleted ${new Date(task.deletedAt).toLocaleString()}`
                      : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === task.id}
                    onClick={() => runAction(task.id, onRestore)}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Restore</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === task.id}
                    onClick={() => runAction(task.id, onPermanentDelete)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
