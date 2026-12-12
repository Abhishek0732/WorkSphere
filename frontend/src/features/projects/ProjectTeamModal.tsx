import React, { useEffect, useState } from 'react';
import { projectApi } from '../../api/endpoints';
import { UserAvatar } from '../../components/UserAvatar';
import { CustomSelect } from '../../components/TaskDetailControls';
import { useConfirm } from '../../components/ConfirmDialog';
import type { ProjectMember, ProjectMemberRole, WorkspaceMember } from '../../types';
import { Users, UserPlus, Trash2, X } from 'lucide-react';

interface ProjectTeamModalProps {
  projectId: string;
  projectName: string;
  workspaceMembers: WorkspaceMember[];
  isOpen: boolean;
  onClose: () => void;
}

export const ProjectTeamModal: React.FC<ProjectTeamModalProps> = ({
  projectId,
  projectName,
  workspaceMembers,
  isOpen,
  onClose,
}) => {
  const confirm = useConfirm();
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedRole, setSelectedRole] = useState<ProjectMemberRole>('MEMBER');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadMembers = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const res = await projectApi.listMembers(projectId);
      setMembers(res.content);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load project team');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadMembers();
    }
  }, [isOpen, projectId]);

  if (!isOpen) return null;

  const existingIds = new Set(members.map((m) => m.userId));
  const availableWorkspaceMembers = workspaceMembers.filter((wm) => !existingIds.has(wm.userId));

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId || submitting) return;
    try {
      setSubmitting(true);
      setErrorMsg(null);
      await projectApi.addMember(projectId, { userId: selectedUserId, role: selectedRole });
      setSelectedUserId('');
      await loadMembers();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add project member');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (userId: string, role: ProjectMemberRole) => {
    try {
      setErrorMsg(null);
      const updated = await projectApi.updateMemberRole(projectId, userId, role);
      setMembers((prev) => prev.map((m) => (m.userId === userId ? updated : m)));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update role');
    }
  };

  const handleRemove = async (member: ProjectMember) => {
    const ok = await confirm({
      title: 'Remove Project Member',
      message: `Remove ${member.userName} from "${projectName}"?`,
      confirmLabel: 'Remove',
    });
    if (!ok) return;
    try {
      setErrorMsg(null);
      await projectApi.removeMember(projectId, member.userId);
      setMembers((prev) => prev.filter((m) => m.userId !== member.userId));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to remove project member');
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
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 text-indigo-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Project Team Members</h3>
              <p className="text-xs text-slate-500">{projectName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          {errorMsg && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          {/* Add Member Form */}
          <form onSubmit={handleAddMember} className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-[180px]">
              <CustomSelect
                value={selectedUserId}
                onChange={setSelectedUserId}
                placeholder={
                  availableWorkspaceMembers.length > 0
                    ? 'Select workspace member...'
                    : 'All workspace members are added'
                }
                disabled={availableWorkspaceMembers.length === 0}
                options={availableWorkspaceMembers.map((wm) => ({
                  value: wm.userId,
                  label: `${wm.name} (${wm.email})`,
                }))}
                triggerClassName="w-full px-3 py-2 text-xs font-medium"
              />
            </div>

            <CustomSelect<ProjectMemberRole>
              value={selectedRole}
              onChange={setSelectedRole}
              options={[
                { value: 'MANAGER', label: 'Manager' },
                { value: 'MEMBER', label: 'Member' },
                { value: 'VIEWER', label: 'Viewer' },
              ]}
              minMenuWidth={120}
              triggerClassName="px-3 py-2 text-xs font-semibold"
            />

            <button
              type="submit"
              disabled={!selectedUserId || submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>{submitting ? 'Adding...' : 'Add'}</span>
            </button>
          </form>

          {/* Member List */}
          {loading ? (
            <p className="text-xs text-slate-400 py-4 text-center">Loading project team...</p>
          ) : members.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">No project members assigned yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {members.map((member) => (
                <div key={member.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar name={member.userName} avatarUrl={member.avatarUrl} size="md" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">{member.userName}</p>
                      <p className="text-[11px] text-slate-400 truncate">{member.userEmail}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <CustomSelect<ProjectMemberRole>
                      value={member.role}
                      onChange={(role) => handleRoleChange(member.userId, role)}
                      options={[
                        { value: 'MANAGER', label: 'Manager' },
                        { value: 'MEMBER', label: 'Member' },
                        { value: 'VIEWER', label: 'Viewer' },
                      ]}
                      minMenuWidth={110}
                      triggerClassName="px-2 py-1 text-[11px] font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemove(member)}
                      className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      title="Remove member"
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
    </div>
  );
};
