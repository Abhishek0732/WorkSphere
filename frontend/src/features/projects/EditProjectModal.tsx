import React, { useEffect, useState } from 'react';
import { projectApi, workspaceApi } from '../../api/endpoints';
import { CustomSelect } from '../../components/TaskDetailControls';
import { useConfirm } from '../../components/ConfirmDialog';
import type { Project, ProjectStatus, WorkspaceMember } from '../../types';
import { AlertCircle, Trash2, X } from 'lucide-react';

import { RichTextEditor } from '../../components/RichTextEditor';

interface EditProjectModalProps {
  project: Project | null;
  members?: WorkspaceMember[];
  onClose: () => void;
  onUpdated: (updated: Project) => void;
  onDeleted?: (projectId: string) => void;
}

export const EditProjectModal: React.FC<EditProjectModalProps> = ({
  project,
  members: providedMembers,
  onClose,
  onUpdated,
  onDeleted,
}) => {
  const confirm = useConfirm();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('PLANNED');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [managerId, setManagerId] = useState('');
  const [workspaceMembers, setWorkspaceMembers] = useState<WorkspaceMember[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!project) return;
    setName(project.name);
    setDescription(project.description || '');
    setStatus(project.status);
    setStartDate(project.startDate ? project.startDate.substring(0, 10) : '');
    setEndDate(project.endDate ? project.endDate.substring(0, 10) : '');
    setManagerId(project.managerId || '');
    setError(null);

    if (providedMembers && providedMembers.length > 0) {
      setWorkspaceMembers(providedMembers);
    } else {
      workspaceApi
        .listMembers(project.workspaceId)
        .then((res) => setWorkspaceMembers(res.content))
        .catch(() => setWorkspaceMembers([]));
    }
  }, [project, providedMembers]);

  if (!project) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (startDate && endDate && endDate < startDate) {
      setError('End date cannot be earlier than start date.');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const updated = await projectApi.update(project.id, {
        name: name.trim(),
        description: description.trim() || undefined,
        status,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        managerId: managerId || undefined,
      });
      onUpdated(updated);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update project');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!onDeleted) return;
    const ok = await confirm({
      title: 'Delete Project',
      message: `Are you sure you want to delete project "${project.name}"? This action cannot be undone.`,
      confirmLabel: 'Delete Project',
    });
    if (!ok) return;

    setError(null);
    setDeleting(true);
    try {
      await projectApi.delete(project.id);
      onDeleted(project.id);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete project');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-4 sm:p-6 shadow-xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900">Edit Project</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-3 flex items-center gap-2 rounded-lg bg-rose-50 p-3 text-xs font-medium text-rose-700 border border-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-700">Project Name</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={150}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Core API Redesign"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-700">Description</label>
            <RichTextEditor
              rows={4}
              maxLength={3000}
              value={description}
              onChange={setDescription}
              placeholder="What is the goal of this project?"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-700">Status</label>
              <CustomSelect<ProjectStatus>
                value={status}
                onChange={(val) => setStatus(val)}
                options={[
                  { value: 'PLANNED', label: 'Planned' },
                  { value: 'IN_PROGRESS', label: 'In Progress' },
                  { value: 'ON_HOLD', label: 'On Hold' },
                  { value: 'COMPLETED', label: 'Completed' },
                  { value: 'ARCHIVED', label: 'Archived' },
                ]}
                triggerClassName="w-full px-3 py-2 text-sm font-medium"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-700">Project Lead</label>
              <CustomSelect
                value={managerId}
                onChange={(val) => setManagerId(val)}
                options={[
                  ...(!managerId ? [{ value: '', label: 'Keep current' }] : []),
                  ...workspaceMembers.map((m) => ({ value: m.userId, label: m.name })),
                ]}
                placeholder="Keep current"
                align="right"
                minMenuWidth={200}
                triggerClassName="w-full px-3 py-2 text-sm font-medium"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-700">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-indigo-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-700">End Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-indigo-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            {onDeleted ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving || deleting}
                className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700 disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{deleting ? 'Deleting...' : 'Delete Project'}</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={saving || deleting}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || deleting || !name.trim()}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
