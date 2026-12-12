import React, { useEffect, useState } from 'react';
import { UserCheck } from 'lucide-react';
import { AssigneeDropdown, CustomSelect } from '../../components/TaskDetailControls';
import { RichTextEditor } from '../../components/RichTextEditor';
import { getPriorityBadge } from './TaskCard';
import type { ProjectStage, TaskPriority, User, WorkspaceMember } from '../../types';

interface CreateTaskModalProps {
  isOpen: boolean;
  stages: ProjectStage[];
  defaultStageId: string;
  members: WorkspaceMember[];
  currentUser: User | null;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    description: string;
    priority: TaskPriority;
    assigneeId?: string;
    dueDate?: string;
    stageId?: string;
  }) => Promise<void>;
}

export const CreateTaskModal: React.FC<CreateTaskModalProps> = ({
  isOpen,
  stages,
  defaultStageId,
  members,
  currentUser,
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [assigneeId, setAssigneeId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [stageId, setStageId] = useState(defaultStageId);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setStageId(defaultStageId || stages[0]?.id || '');
    }
  }, [isOpen, defaultStageId, stages]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await onSubmit({
        title,
        description,
        priority,
        assigneeId: assigneeId || undefined,
        dueDate: dueDate ? new Date(dueDate).toISOString() : undefined,
        stageId: stageId || stages[0]?.id,
      });
      setTitle('');
      setDescription('');
      setPriority('MEDIUM');
      setAssigneeId('');
      setDueDate('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-2.5 sm:p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-4 sm:p-6 shadow-xl border border-slate-200">
        <h3 className="text-lg font-bold text-slate-900">Create Task</h3>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-700">Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Task title"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-hidden"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-700">Description</label>
            <RichTextEditor
              rows={4}
              maxLength={5000}
              value={description}
              onChange={setDescription}
              placeholder="Task details and acceptance criteria"
              members={members}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-700">Stage</label>
            <CustomSelect
              value={stageId}
              options={stages.map((s) => ({ value: s.id, label: s.name }))}
              onChange={setStageId}
              placeholder="Select stage"
              triggerClassName="w-full px-3 py-2 text-sm font-medium"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-700">Priority</label>
              <CustomSelect<TaskPriority>
                value={priority}
                onChange={setPriority}
                options={[
                  { value: 'LOW', label: 'Low', badgeClass: getPriorityBadge('LOW') },
                  { value: 'MEDIUM', label: 'Medium', badgeClass: getPriorityBadge('MEDIUM') },
                  { value: 'HIGH', label: 'High', badgeClass: getPriorityBadge('HIGH') },
                  { value: 'URGENT', label: 'Urgent', badgeClass: getPriorityBadge('URGENT') },
                ]}
                triggerClassName="w-full px-3 py-2 text-sm font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-700">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-indigo-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="block text-xs font-semibold uppercase text-slate-700">Assignee</label>
              {currentUser && assigneeId !== currentUser.id && (
                <button
                  type="button"
                  onClick={() => setAssigneeId(currentUser.id)}
                  className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer flex items-center gap-1"
                >
                  <UserCheck className="h-3 w-3" />
                  <span>Assign to me</span>
                </button>
              )}
            </div>
            <AssigneeDropdown
              value={assigneeId || null}
              members={members}
              currentUser={currentUser}
              onChange={(nextId) => setAssigneeId(nextId || '')}
              dropUp
            />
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
              disabled={submitting}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Creating...' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
