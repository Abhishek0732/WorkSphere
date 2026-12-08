import React, { useEffect, useState } from 'react';
import { workspaceApi } from '../../api/endpoints';
import type { Workspace } from '../../types';
import { AlertCircle, Trash2, X } from 'lucide-react';

import { RichTextEditor } from '../../components/RichTextEditor';
import { useConfirm } from '../../components/ConfirmDialog';

interface EditWorkspaceModalProps {
  workspace: Workspace | null;
  canDelete?: boolean;
  onClose: () => void;
  onUpdated: (updated: Workspace) => void;
  onDeleted?: (workspaceId: string) => void;
}

export const EditWorkspaceModal: React.FC<EditWorkspaceModalProps> = ({
  workspace,
  canDelete = false,
  onClose,
  onUpdated,
  onDeleted,
}) => {
  const confirm = useConfirm();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!workspace) return;
    setName(workspace.name);
    setDescription(workspace.description || '');
    setError(null);
  }, [workspace]);

  if (!workspace) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setError(null);
    setSaving(true);
    try {
      const updated = await workspaceApi.update(workspace.id, {
        name: name.trim(),
        description: description.trim() || undefined,
      });
      onUpdated(updated);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update workspace');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!onDeleted || !canDelete) return;
    const ok = await confirm({
      title: 'Delete Workspace',
      message: `Are you sure you want to delete workspace "${workspace.name}"? This action cannot be undone.`,
      confirmLabel: 'Delete Workspace',
    });
    if (!ok) return;

    setError(null);
    setDeleting(true);
    try {
      await workspaceApi.delete(workspace.id);
      onDeleted(workspace.id);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete workspace');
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
          <h3 className="text-lg font-bold text-slate-900">Edit Workspace</h3>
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
            <label className="block text-xs font-semibold uppercase text-slate-700">
              Workspace Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={150}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Engineering, Marketing, Product"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-700">
              Description
            </label>
            <RichTextEditor
              rows={4}
              maxLength={2000}
              value={description}
              onChange={setDescription}
              placeholder="What is this workspace for?"
            />
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            {onDeleted && canDelete ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving || deleting}
                className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700 disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{deleting ? 'Deleting...' : 'Delete Workspace'}</span>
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
