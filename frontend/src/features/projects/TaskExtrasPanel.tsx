import React, { useEffect, useRef, useState } from 'react';
import { attachmentApi, dependencyApi, labelApi, subtaskApi } from '../../api/endpoints';
import { useConfirm } from '../../components/ConfirmDialog';
import type {
  AttachmentItem,
  LabelItem,
  SubtaskItem,
  Task,
  TaskDependencies,
} from '../../types';
import {
  CheckSquare,
  Download,
  GitBranch,
  Paperclip,
  Plus,
  ShieldAlert,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

const LABEL_COLORS = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#0ea5e9', '#ef4444'];
const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024;

interface TaskExtrasPanelProps {
  task: Task;
  projectLabels: LabelItem[];
  projectTasks?: Task[];
  onOpenTask?: (task: Task) => void;
  onProjectLabelsChanged: () => Promise<void> | void;
  onTaskMetaChanged: () => Promise<void> | void;
}

export const TaskExtrasPanel: React.FC<TaskExtrasPanelProps> = ({
  task,
  projectLabels,
  projectTasks = [],
  onOpenTask,
  onProjectLabelsChanged,
  onTaskMetaChanged,
}) => {
  const confirm = useConfirm();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [subtasks, setSubtasks] = useState<SubtaskItem[]>([]);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [savingSubtask, setSavingSubtask] = useState(false);

  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [taskLabels, setTaskLabels] = useState<LabelItem[]>(task.labels || []);
  const [isCreatingLabel, setIsCreatingLabel] = useState(false);
  const [newLabelName, setNewLabelName] = useState('');
  const [newLabelColor, setNewLabelColor] = useState(LABEL_COLORS[0]);
  const [labelError, setLabelError] = useState<string | null>(null);
  const [subtaskError, setSubtaskError] = useState<string | null>(null);

  const [dependencies, setDependencies] = useState<TaskDependencies>({ blockedBy: [], blocking: [] });
  const [selectedBlockerId, setSelectedBlockerId] = useState('');
  const [savingDep, setSavingDep] = useState(false);
  const [depError, setDepError] = useState<string | null>(null);

  useEffect(() => {
    setTaskLabels(task.labels || []);
    setLabelError(null);
    setSubtaskError(null);
    setUploadError(null);
    setDepError(null);
    setSelectedBlockerId('');
  }, [task.id, task.labels]);

  const loadExtras = async () => {
    const [subs, atts, deps] = await Promise.all([
      subtaskApi.list(task.id).catch(() => []),
      attachmentApi.list(task.id).catch(() => []),
      dependencyApi.list(task.id).catch(() => ({ blockedBy: [], blocking: [] })),
    ]);
    setSubtasks(subs);
    setAttachments(atts);
    setDependencies(deps);
  };

  useEffect(() => {
    loadExtras();
  }, [task.id]);

  const handleToggleLabel = async (labelId: string) => {
    setLabelError(null);
    const exists = taskLabels.some((l) => l.id === labelId);
    const nextIds = exists
      ? taskLabels.filter((l) => l.id !== labelId).map((l) => l.id)
      : [...taskLabels.map((l) => l.id), labelId];
    try {
      const updated = await labelApi.setTaskLabels(task.id, nextIds);
      setTaskLabels(updated);
      await onTaskMetaChanged();
    } catch (err: unknown) {
      setLabelError(err instanceof Error ? err.message : 'Unable to update task labels');
    }
  };

  const handleCreateLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabelName.trim()) return;
    setLabelError(null);
    try {
      const created = await labelApi.create(task.projectId, {
        name: newLabelName.trim(),
        color: newLabelColor,
      });
      setNewLabelName('');
      setIsCreatingLabel(false);
      await onProjectLabelsChanged();
      const updated = await labelApi.setTaskLabels(task.id, [
        ...taskLabels.map((l) => l.id),
        created.id,
      ]);
      setTaskLabels(updated);
      await onTaskMetaChanged();
    } catch (err: unknown) {
      setLabelError(err instanceof Error ? err.message : 'Unable to create label');
    }
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubtaskTitle.trim() || savingSubtask) return;
    setSubtaskError(null);
    try {
      setSavingSubtask(true);
      const created = await subtaskApi.create(task.id, newSubtaskTitle.trim());
      setSubtasks((prev) => [...prev, created]);
      setNewSubtaskTitle('');
      await onTaskMetaChanged();
    } catch (err: unknown) {
      setSubtaskError(err instanceof Error ? err.message : 'Unable to create subtask');
    } finally {
      setSavingSubtask(false);
    }
  };

  const handleToggleSubtask = async (item: SubtaskItem) => {
    const next = !item.completed;
    setSubtasks((prev) => prev.map((s) => (s.id === item.id ? { ...s, completed: next } : s)));
    try {
      await subtaskApi.update(item.id, { completed: next });
      await onTaskMetaChanged();
    } catch {
      setSubtasks((prev) => prev.map((s) => (s.id === item.id ? item : s)));
    }
  };

  const handleDeleteSubtask = async (subtaskId: string) => {
    try {
      await subtaskApi.delete(subtaskId);
      setSubtasks((prev) => prev.filter((s) => s.id !== subtaskId));
      await onTaskMetaChanged();
    } catch {
      // ignore
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);

    if (file.size > MAX_ATTACHMENT_BYTES) {
      setUploadError('File must be 2 MB or smaller.');
      return;
    }

    setUploadingFile(true);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read file'));
        reader.onload = () => {
          const result = String(reader.result || '');
          const commaIdx = result.indexOf(',');
          resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
        };
        reader.readAsDataURL(file);
      });

      const uploaded = await attachmentApi.upload(task.id, {
        fileName: file.name,
        contentType: file.type || 'application/octet-stream',
        fileSize: file.size,
        dataBase64,
      });
      setAttachments((prev) => [uploaded, ...prev]);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleDeleteAttachment = async (att: AttachmentItem) => {
    const ok = await confirm({
      title: 'Delete Attachment',
      message: `Remove "${att.fileName}" from this task?`,
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    try {
      await attachmentApi.delete(att.id);
      setAttachments((prev) => prev.filter((a) => a.id !== att.id));
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Failed to delete attachment');
    }
  };

  const handleAddDependency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBlockerId || savingDep) return;
    setDepError(null);
    setSavingDep(true);
    try {
      const updated = await dependencyApi.add(task.id, selectedBlockerId);
      setDependencies(updated);
      setSelectedBlockerId('');
      await onTaskMetaChanged();
    } catch (err: unknown) {
      setDepError(err instanceof Error ? err.message : 'Unable to add dependency');
    } finally {
      setSavingDep(false);
    }
  };

  const handleRemoveDependency = async (blockerId: string) => {
    setDepError(null);
    try {
      const updated = await dependencyApi.remove(task.id, blockerId);
      setDependencies(updated);
      await onTaskMetaChanged();
    } catch (err: unknown) {
      setDepError(err instanceof Error ? err.message : 'Unable to remove dependency');
    }
  };

  const candidateBlockers = projectTasks.filter(
    (t) =>
      t.id !== task.id &&
      !dependencies.blockedBy.some((dep) => dep.taskId === t.id)
  );

  const completedCount = subtasks.filter((s) => s.completed).length;
  const pct = subtasks.length > 0 ? Math.round((completedCount / subtasks.length) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Labels */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Tag className="h-3.5 w-3.5" />
            <span>Labels</span>
          </h4>
          <button
            type="button"
            onClick={() => setIsCreatingLabel((p) => !p)}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
          >
            {isCreatingLabel ? 'Cancel' : '+ New label'}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {projectLabels.map((lbl) => {
            const active = taskLabels.some((t) => t.id === lbl.id);
            return (
              <button
                key={lbl.id}
                type="button"
                onClick={() => handleToggleLabel(lbl.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border transition-all cursor-pointer ${
                  active
                    ? 'text-white border-transparent shadow-2xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                }`}
                style={active ? { backgroundColor: lbl.color } : undefined}
              >
                {!active && (
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: lbl.color }}
                  />
                )}
                <span>{lbl.name}</span>
              </button>
            );
          })}
          {projectLabels.length === 0 && !isCreatingLabel && (
            <span className="text-xs text-slate-400 italic">No labels in this project yet.</span>
          )}
        </div>

        {isCreatingLabel && (
          <form onSubmit={handleCreateLabel} className="flex flex-wrap items-center gap-2 pt-1">
            <input
              type="text"
              value={newLabelName}
              onChange={(e) => setNewLabelName(e.target.value)}
              placeholder="Label name (e.g. Bug, UX)"
              maxLength={40}
              className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs focus:border-indigo-500 focus:outline-hidden"
            />
            <div className="flex items-center gap-1">
              {LABEL_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewLabelColor(c)}
                  className={`h-5 w-5 rounded-full cursor-pointer ${
                    newLabelColor === c ? 'ring-2 ring-offset-1 ring-slate-700' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
            >
              Add
            </button>
          </form>
        )}

        {labelError && (
          <p className="text-xs font-medium text-rose-600">{labelError}</p>
        )}
      </div>

      {/* Dependencies (Blocked by / Blocking) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
            <GitBranch className="h-3.5 w-3.5" />
            <span>Dependencies</span>
          </h4>
        </div>

        {dependencies.blockedBy.length > 0 && (
          <div className="space-y-1">
            <p className="text-[11px] font-semibold text-slate-500">Blocked by</p>
            <div className="space-y-1">
              {dependencies.blockedBy.map((dep) => {
                const targetTask = projectTasks.find((t) => t.id === dep.taskId);
                return (
                  <div
                    key={dep.taskId}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5"
                  >
                    <button
                      type="button"
                      disabled={!targetTask || !onOpenTask}
                      onClick={() => targetTask && onOpenTask?.(targetTask)}
                      className="flex items-center gap-1.5 min-w-0 text-left hover:text-indigo-600 disabled:hover:text-inherit cursor-pointer disabled:cursor-default"
                    >
                      {!dep.done && <ShieldAlert className="h-3.5 w-3.5 text-rose-600 shrink-0" />}
                      {dep.taskKey && (
                        <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 shrink-0">
                          {dep.taskKey}
                        </span>
                      )}
                      <span
                        className={`text-xs truncate ${
                          dep.done ? 'line-through text-slate-400' : 'font-medium text-slate-800'
                        }`}
                      >
                        {dep.title}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 shrink-0">
                        {dep.status}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveDependency(dep.taskId)}
                      className="rounded p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                      title="Remove blocker"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {dependencies.blocking.length > 0 && (
          <div className="space-y-1">
            <p className="text-[11px] font-semibold text-slate-500">Blocking</p>
            <div className="flex flex-wrap gap-1.5">
              {dependencies.blocking.map((dep) => {
                const targetTask = projectTasks.find((t) => t.id === dep.taskId);
                return (
                  <button
                    key={dep.taskId}
                    type="button"
                    disabled={!targetTask || !onOpenTask}
                    onClick={() => targetTask && onOpenTask?.(targetTask)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-600 cursor-pointer disabled:cursor-default"
                  >
                    {dep.taskKey && <span className="font-bold">{dep.taskKey}</span>}
                    <span className="truncate max-w-[180px]">{dep.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <form onSubmit={handleAddDependency} className="flex items-center gap-2">
          <select
            value={selectedBlockerId}
            onChange={(e) => setSelectedBlockerId(e.target.value)}
            className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-indigo-500 focus:outline-hidden"
          >
            <option value="">Mark blocked by another task...</option>
            {candidateBlockers.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.taskKey ? `[${candidate.taskKey}] ` : ''}
                {candidate.title} ({candidate.status})
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={!selectedBlockerId || savingDep}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Link</span>
          </button>
        </form>

        {depError && <p className="text-xs font-medium text-rose-600">{depError}</p>}
      </div>

      {/* Subtasks Checklist */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
            <CheckSquare className="h-3.5 w-3.5" />
            <span>
              Subtasks ({completedCount}/{subtasks.length})
            </span>
          </h4>
          {subtasks.length > 0 && <span className="text-[11px] font-semibold text-indigo-600">{pct}%</span>}
        </div>

        {subtasks.length > 0 && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full bg-indigo-600 transition-all" style={{ width: `${pct}%` }} />
          </div>
        )}

        <div className="space-y-1.5">
          {subtasks.map((sub) => (
            <div
              key={sub.id}
              className="group flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-1.5"
            >
              <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sub.completed}
                  onChange={() => handleToggleSubtask(sub)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 cursor-pointer"
                />
                <span
                  className={`text-xs truncate ${
                    sub.completed ? 'line-through text-slate-400' : 'text-slate-700 font-medium'
                  }`}
                >
                  {sub.title}
                </span>
              </label>
              <button
                type="button"
                onClick={() => handleDeleteSubtask(sub.id)}
                className="rounded p-1 text-slate-400 opacity-100 md:opacity-0 md:group-hover:opacity-100 hover:text-rose-600 cursor-pointer"
                title="Remove subtask"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddSubtask} className="flex items-center gap-2">
          <input
            type="text"
            value={newSubtaskTitle}
            onChange={(e) => setNewSubtaskTitle(e.target.value)}
            placeholder="Add a subtask..."
            maxLength={200}
            className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-hidden"
          />
          <button
            type="submit"
            disabled={!newSubtaskTitle.trim() || savingSubtask}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add</span>
          </button>
        </form>

        {subtaskError && (
          <p className="text-xs font-medium text-rose-600">{subtaskError}</p>
        )}
      </div>

      {/* File Attachments */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Paperclip className="h-3.5 w-3.5" />
            <span>Attachments ({attachments.length})</span>
          </h4>
          <div>
            <input ref={fileInputRef} type="file" onChange={handleFileSelected} className="hidden" />
            <button
              type="button"
              disabled={uploadingFile}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 cursor-pointer disabled:opacity-50"
            >
              <Upload className="h-3 w-3" />
              <span>{uploadingFile ? 'Uploading...' : 'Attach file (max 2MB)'}</span>
            </button>
          </div>
        </div>

        {uploadError && (
          <p className="text-xs font-medium text-rose-600">{uploadError}</p>
        )}

        {attachments.length > 0 && (
          <div className="space-y-1.5">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 truncate">{att.fileName}</p>
                  <p className="text-[10px] text-slate-400">
                    {Math.max(1, Math.round(att.fileSize / 1024))} KB • {att.uploadedByName}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => attachmentApi.download(att.id, att.fileName)}
                    className="rounded p-1.5 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 cursor-pointer"
                    title="Download"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteAttachment(att)}
                    className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
