import React, { useState } from 'react';
import { CustomSelect } from '../../components/TaskDetailControls';
import { RichTextEditor } from '../../components/RichTextEditor';
import type { ProjectStatus, User, WorkspaceMember } from '../../types';

interface CreateProjectModalProps {
  isOpen: boolean;
  members: WorkspaceMember[];
  currentUser: User | null;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    description: string;
    status: ProjectStatus;
    managerId?: string;
  }) => Promise<void>;
}

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({
  isOpen,
  members,
  currentUser,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('PLANNED');
  const [managerId, setManagerId] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmit({
      name,
      description,
      status,
      managerId: managerId || undefined,
    });
    setName('');
    setDescription('');
    setStatus('PLANNED');
    setManagerId('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-2.5 sm:p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-4 sm:p-6 shadow-xl border border-slate-200">
        <h3 className="text-lg font-bold text-slate-900">Create Project</h3>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-700">Project Name</label>
            <input
              type="text"
              required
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
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-700">Initial Status</label>
              <CustomSelect<ProjectStatus>
                value={status}
                onChange={setStatus}
                options={[
                  { value: 'PLANNED', label: 'Planned' },
                  { value: 'IN_PROGRESS', label: 'In Progress' },
                  { value: 'ON_HOLD', label: 'On Hold' },
                  { value: 'COMPLETED', label: 'Completed' },
                ]}
                triggerClassName="w-full px-3 py-2 text-sm font-medium"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-700">Project Lead</label>
              <CustomSelect
                value={managerId}
                onChange={setManagerId}
                options={[
                  {
                    value: '',
                    label: currentUser ? `Me (${currentUser.name})` : 'Creator (Default)',
                  },
                  ...members
                    .filter((m) => !currentUser || m.userId !== currentUser.id)
                    .map((m) => ({ value: m.userId, label: `${m.name} (${m.role})` })),
                ]}
                align="right"
                minMenuWidth={220}
                triggerClassName="w-full px-3 py-2 text-sm font-medium"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
            >
              Create Project
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
