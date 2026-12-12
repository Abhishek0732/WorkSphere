import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  FolderKanban,
  LogOut,
  Mail,
  Pencil,
  Plus,
  Users,
} from 'lucide-react';
import { analyticsApi, projectApi, workspaceApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { WorkspaceDetailsSkeleton } from '../../components/Skeletons';
import { CustomSelect } from '../../components/TaskDetailControls';
import { useConfirm } from '../../components/ConfirmDialog';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { RichCommentContent } from '../comments/RichCommentContent';
import { EditProjectModal } from '../projects/EditProjectModal';
import { EditWorkspaceModal } from './EditWorkspaceModal';
import { CreateProjectModal } from './CreateProjectModal';
import { WorkspaceProjectsTab, type ProjectSortKey } from './WorkspaceProjectsTab';
import { WorkspaceMembersTab, type MemberSortKey } from './WorkspaceMembersTab';
import { WorkspaceActivityTab } from './WorkspaceActivityTab';
import { WorkspaceInvitationsTab } from './WorkspaceInvitationsTab';
import { WorkspaceAnalyticsTab } from './WorkspaceAnalyticsTab';
import type {
  ActivityLogItem,
  Invitation,
  Project,
  ProjectStatus,
  Role,
  Workspace,
  WorkspaceAnalytics,
  WorkspaceMember,
} from '../../types';

const PROJECTS_PAGE_SIZE = 12;
const MEMBERS_PAGE_SIZE = 12;

export const WorkspaceDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const confirm = useConfirm();

  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  useDocumentTitle(workspace && workspace.id === id ? workspace.name : 'Workspace');

  const [projects, setProjects] = useState<Project[]>([]);
  const [projectPage, setProjectPage] = useState(0);
  const [projectTotalPages, setProjectTotalPages] = useState(0);
  const [projectTotalElements, setProjectTotalElements] = useState(0);
  const [projectSearchInput, setProjectSearchInput] = useState('');
  const [debouncedProjectSearch, setDebouncedProjectSearch] = useState('');
  const [projectStatusFilter, setProjectStatusFilter] = useState<ProjectStatus | ''>('');
  const [projectLeadFilter, setProjectLeadFilter] = useState('');
  const [projectSortBy, setProjectSortBy] = useState<ProjectSortKey>('createdAt');
  const [projectSortDir, setProjectSortDir] = useState<'asc' | 'desc'>('desc');

  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [memberRoleFilter, setMemberRoleFilter] = useState<Role | ''>('');
  const [memberSortBy, setMemberSortBy] = useState<MemberSortKey>('name');
  const [memberSortDir, setMemberSortDir] = useState<'asc' | 'desc'>('asc');
  const [memberPage, setMemberPage] = useState(0);

  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [analytics, setAnalytics] = useState<WorkspaceAnalytics | null>(null);
  const [activities, setActivities] = useState<ActivityLogItem[]>([]);
  const [loadingActivities, setLoadingActivities] = useState(false);
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<
    'projects' | 'members' | 'activity' | 'invitations' | 'analytics'
  >('projects');
  const [loading, setLoading] = useState(true);

  // Modals
  const [isEditingWorkspace, setIsEditingWorkspace] = useState(false);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('TEAM_MEMBER');

  const loadProjectsPage = async (
    workspaceId: string,
    page: number,
    status: ProjectStatus | '' = projectStatusFilter,
    q: string = debouncedProjectSearch,
    managerId: string = projectLeadFilter,
    sortBy: ProjectSortKey = projectSortBy,
    sortDir: 'asc' | 'desc' = projectSortDir
  ) => {
    const projRes = await projectApi.list(workspaceId, page, PROJECTS_PAGE_SIZE, {
      status: status || undefined,
      q: q || undefined,
      managerId: managerId || undefined,
      sort: `${sortBy},${sortDir}`,
    });
    setProjects(projRes.content);
    setProjectPage(projRes.page);
    setProjectTotalPages(projRes.totalPages);
    setProjectTotalElements(projRes.totalElements);
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedProjectSearch(projectSearchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [projectSearchInput]);

  useEffect(() => {
    if (!id || !workspace) return;
    loadProjectsPage(id, 0).catch(() => {});
  }, [projectStatusFilter, projectLeadFilter, debouncedProjectSearch, projectSortBy, projectSortDir]);

  const fetchAllMembers = async (workspaceId: string): Promise<WorkspaceMember[]> => {
    const all: WorkspaceMember[] = [];
    let p = 0;
    let last = false;
    while (!last) {
      const res = await workspaceApi.listMembers(workspaceId, p, 100);
      all.push(...res.content);
      last = res.last;
      p += 1;
    }
    return all;
  };

  const loadData = async (targetProjectPage = projectPage) => {
    if (!id) return;
    try {
      setLoading(true);
      const [ws, projRes, allMembers] = await Promise.all([
        workspaceApi.get(id),
        projectApi.list(id, targetProjectPage, PROJECTS_PAGE_SIZE, {
          status: projectStatusFilter || undefined,
          q: debouncedProjectSearch || undefined,
          managerId: projectLeadFilter || undefined,
          sort: `${projectSortBy},${projectSortDir}`,
        }),
        fetchAllMembers(id),
      ]);
      setWorkspace(ws);
      setProjects(projRes.content);
      setProjectPage(projRes.page);
      setProjectTotalPages(projRes.totalPages);
      setProjectTotalElements(projRes.totalElements);
      setMembers(allMembers);

      if (ws.currentUserRole === 'WORKSPACE_ADMIN') {
        const [invRes, anaRes] = await Promise.all([
          workspaceApi.listInvitations(id).catch(() => ({ content: [] })),
          analyticsApi.getWorkspaceAnalytics(id).catch(() => null),
        ]);
        setInvitations(invRes.content);
        setAnalytics(anaRes);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setProjectPage(0);
    setMemberPage(0);
    setMemberSearch('');
    setMemberRoleFilter('');
    loadData(0);
  }, [id]);

  const handleCreateProject = async (payload: {
    name: string;
    description: string;
    status: ProjectStatus;
    managerId?: string;
  }) => {
    if (!id) return;
    try {
      await projectApi.create(id, payload);
      setIsProjectModalOpen(false);
      await loadData(0);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to create project');
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    try {
      await workspaceApi.inviteMember(id, { email: inviteEmail, role: inviteRole });
      setInviteEmail('');
      setIsInviteModalOpen(false);
      loadData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to invite member');
    }
  };

  const handleRemoveMember = async (userId: string) => {
    if (!id) return;
    const ok = await confirm({
      title: 'Remove Member',
      message: 'Are you sure you want to remove this member from the workspace?',
      confirmLabel: 'Remove Member',
    });
    if (!ok) return;
    try {
      await workspaceApi.removeMember(id, userId);
      setMembers((prev) => prev.filter((m) => m.userId !== userId));
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to remove member');
    }
  };

  const handleMemberRoleChange = async (userId: string, nextRole: Role) => {
    if (!id) return;
    try {
      const updated = await workspaceApi.updateMemberRole(id, userId, nextRole);
      setMembers((prev) => prev.map((m) => (m.userId === userId ? updated : m)));
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to update member role');
    }
  };

  const handleProjectSort = (key: ProjectSortKey) => {
    if (projectSortBy === key) {
      setProjectSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setProjectSortBy(key);
      setProjectSortDir(key === 'createdAt' ? 'desc' : 'asc');
    }
  };

  const handleMemberSort = (key: MemberSortKey) => {
    if (memberSortBy === key) {
      setMemberSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setMemberSortBy(key);
      setMemberSortDir(key === 'joinedAt' ? 'desc' : 'asc');
    }
    setMemberPage(0);
  };

  const handleRevokeInvitation = async (invitationId: string) => {
    if (!id) return;
    const ok = await confirm({
      title: 'Revoke Invitation',
      message: 'Are you sure you want to revoke this pending workspace invitation? The invite link will no longer work.',
      confirmLabel: 'Revoke Invitation',
    });
    if (!ok) return;
    try {
      await workspaceApi.revokeInvitation(id, invitationId);
      loadData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to revoke invitation');
    }
  };

  const handleCopyInviteLink = async (inv: Invitation) => {
    const inviteUrl = `${window.location.origin}/invitations?token=${encodeURIComponent(inv.token)}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedInviteId(inv.id);
      setTimeout(() => setCopiedInviteId(null), 2000);
    } catch {
      alert(`Invite link: ${inviteUrl}`);
    }
  };

  const handleLeaveWorkspace = async () => {
    if (!id || !workspace) return;
    const ok = await confirm({
      title: 'Leave Workspace',
      message: `Are you sure you want to leave "${workspace.name}"? You will lose access to its projects and tasks until re-invited.`,
      confirmLabel: 'Leave Workspace',
    });
    if (!ok) return;
    try {
      await workspaceApi.leave(id);
      navigate('/workspaces');
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to leave workspace');
    }
  };

  const loadActivitiesTab = async () => {
    if (!id) return;
    try {
      setLoadingActivities(true);
      const res = await workspaceApi.listActivities(id, 0, 50);
      setActivities(res.content);
    } catch {
      // ignore
    } finally {
      setLoadingActivities(false);
    }
  };

  const handleDeleteProject = async (proj: Project) => {
    if (!id) return;
    const ok = await confirm({
      title: 'Delete Project',
      message: `Are you sure you want to delete project "${proj.name}"? This action cannot be undone.`,
      confirmLabel: 'Delete Project',
    });
    if (!ok) return;
    try {
      await projectApi.delete(proj.id);
      const nextPage = projects.length === 1 && projectPage > 0 ? projectPage - 1 : projectPage;
      await loadProjectsPage(id, nextPage);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to delete project');
    }
  };

  if (loading || !workspace) {
    return <WorkspaceDetailsSkeleton />;
  }

  const isAdmin = workspace.currentUserRole === 'WORKSPACE_ADMIN';
  const memberQ = memberSearch.trim().toLowerCase();
  const filteredMembers = members.filter((m) => {
    if (memberRoleFilter && m.role !== memberRoleFilter) return false;
    if (memberQ) {
      const hay = `${m.name} ${m.email} ${m.role}`.toLowerCase();
      if (!hay.includes(memberQ)) return false;
    }
    return true;
  });

  const sortedMembers = [...filteredMembers].sort((a, b) => {
    let cmp = 0;
    if (memberSortBy === 'name') cmp = a.name.localeCompare(b.name);
    else if (memberSortBy === 'role') cmp = a.role.localeCompare(b.role);
    else cmp = new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime();
    return memberSortDir === 'asc' ? cmp : -cmp;
  });

  const memberTotalElements = sortedMembers.length;
  const memberTotalPages = Math.ceil(memberTotalElements / MEMBERS_PAGE_SIZE);
  const safeMemberPage = memberTotalPages > 0 ? Math.min(memberPage, memberTotalPages - 1) : 0;
  const paginatedMembers = sortedMembers.slice(
    safeMemberPage * MEMBERS_PAGE_SIZE,
    (safeMemberPage + 1) * MEMBERS_PAGE_SIZE
  );

  return (
    <div className="flex flex-col gap-5 lg:flex-1 lg:min-h-0">
      {/* Workspace Header */}
      <div className="shrink-0 rounded-2xl bg-white p-4 sm:p-6 shadow-xs border border-slate-200">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 break-words">
                {workspace.name}
              </h1>
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 shrink-0">
                {workspace.currentUserRole || 'MEMBER'}
              </span>
            </div>
            {workspace.description ? (
              <div className="mt-2 max-w-2xl text-sm text-slate-600">
                <RichCommentContent content={workspace.description} members={members} />
              </div>
            ) : (
              <p className="mt-1 text-sm text-slate-400 italic">No description provided.</p>
            )}
            <p className="mt-2 text-xs text-slate-400">Created by {workspace.ownerName}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {currentUser && workspace.ownerId !== currentUser.id && (
              <button
                type="button"
                onClick={handleLeaveWorkspace}
                className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50/50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Leave Workspace</span>
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setIsEditingWorkspace(true)}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit Workspace</span>
              </button>
            )}
            {isAdmin && (
              <button
                onClick={() => setIsInviteModalOpen(true)}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Mail className="h-4 w-4" />
                <span>Invite Member</span>
              </button>
            )}
            <button
              onClick={() => setIsProjectModalOpen(true)}
              className="flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>New Project</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-5 sm:mt-6 flex overflow-x-auto no-scrollbar border-b border-slate-200 text-sm font-medium -mx-1 px-1">
          <button
            onClick={() => setActiveTab('projects')}
            className={`flex shrink-0 whitespace-nowrap items-center gap-2 border-b-2 px-3.5 sm:px-4 py-3 cursor-pointer ${
              activeTab === 'projects'
                ? 'border-indigo-600 text-indigo-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FolderKanban className="h-4 w-4" />
            <span>Projects ({projectTotalElements})</span>
          </button>

          <button
            onClick={() => setActiveTab('members')}
            className={`flex shrink-0 whitespace-nowrap items-center gap-2 border-b-2 px-3.5 sm:px-4 py-3 cursor-pointer ${
              activeTab === 'members'
                ? 'border-indigo-600 text-indigo-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>Team Members ({members.length})</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('activity');
              loadActivitiesTab();
            }}
            className={`flex shrink-0 whitespace-nowrap items-center gap-2 border-b-2 px-3.5 sm:px-4 py-3 cursor-pointer ${
              activeTab === 'activity'
                ? 'border-indigo-600 text-indigo-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Activity className="h-4 w-4" />
            <span>Activity</span>
          </button>

          {isAdmin && (
            <button
              onClick={() => setActiveTab('invitations')}
              className={`flex shrink-0 whitespace-nowrap items-center gap-2 border-b-2 px-3.5 sm:px-4 py-3 cursor-pointer ${
                activeTab === 'invitations'
                  ? 'border-indigo-600 text-indigo-600 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Mail className="h-4 w-4" />
              <span>Invitations ({invitations.filter((i) => i.status === 'PENDING').length})</span>
            </button>
          )}

          {isAdmin && (
            <button
              onClick={() => setActiveTab('analytics')}
              className={`flex shrink-0 whitespace-nowrap items-center gap-2 border-b-2 px-3.5 sm:px-4 py-3 cursor-pointer ${
                activeTab === 'analytics'
                  ? 'border-indigo-600 text-indigo-600 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <BarChart3 className="h-4 w-4" />
              <span>Analytics</span>
            </button>
          )}
        </div>
      </div>

      {activeTab === 'projects' && id && (
        <WorkspaceProjectsTab
          projects={projects}
          members={members}
          currentUser={currentUser}
          projectPage={projectPage}
          projectTotalPages={projectTotalPages}
          projectTotalElements={projectTotalElements}
          pageSize={PROJECTS_PAGE_SIZE}
          projectSearchInput={projectSearchInput}
          onProjectSearchChange={setProjectSearchInput}
          projectStatusFilter={projectStatusFilter}
          onProjectStatusChange={setProjectStatusFilter}
          projectLeadFilter={projectLeadFilter}
          onProjectLeadChange={setProjectLeadFilter}
          onResetFilters={() => {
            setProjectSearchInput('');
            setDebouncedProjectSearch('');
            setProjectStatusFilter('');
            setProjectLeadFilter('');
          }}
          projectSortBy={projectSortBy}
          projectSortDir={projectSortDir}
          onSort={handleProjectSort}
          onPageChange={(nextPage) => loadProjectsPage(id, nextPage).catch(() => {})}
          onOpenCreateModal={() => setIsProjectModalOpen(true)}
          onEditProject={setEditingProject}
          onDeleteProject={handleDeleteProject}
        />
      )}

      {activeTab === 'members' && (
        <WorkspaceMembersTab
          members={members}
          paginatedMembers={paginatedMembers}
          workspaceOwnerId={workspace.ownerId}
          currentUser={currentUser}
          isAdmin={isAdmin}
          memberSearch={memberSearch}
          onMemberSearchChange={(val) => {
            setMemberSearch(val);
            setMemberPage(0);
          }}
          memberRoleFilter={memberRoleFilter}
          onMemberRoleFilterChange={(val) => {
            setMemberRoleFilter(val);
            setMemberPage(0);
          }}
          memberPage={safeMemberPage}
          memberTotalPages={memberTotalPages}
          memberTotalElements={memberTotalElements}
          pageSize={MEMBERS_PAGE_SIZE}
          onPageChange={setMemberPage}
          memberSortBy={memberSortBy}
          memberSortDir={memberSortDir}
          onSort={handleMemberSort}
          onResetFilters={() => {
            setMemberSearch('');
            setMemberRoleFilter('');
            setMemberPage(0);
          }}
          onRoleChange={handleMemberRoleChange}
          onRemoveMember={handleRemoveMember}
        />
      )}

      {activeTab === 'activity' && (
        <WorkspaceActivityTab
          activities={activities}
          loading={loadingActivities}
          onRefresh={loadActivitiesTab}
        />
      )}

      {activeTab === 'invitations' && (
        <WorkspaceInvitationsTab
          invitations={invitations}
          copiedInviteId={copiedInviteId}
          onCopyInviteLink={handleCopyInviteLink}
          onRevokeInvitation={handleRevokeInvitation}
        />
      )}

      {activeTab === 'analytics' && analytics && (
        <WorkspaceAnalyticsTab analytics={analytics} />
      )}

      <CreateProjectModal
        isOpen={isProjectModalOpen}
        members={members}
        currentUser={currentUser}
        onClose={() => setIsProjectModalOpen(false)}
        onSubmit={handleCreateProject}
      />

      {isInviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-2.5 sm:p-4">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-4 sm:p-6 shadow-xl border border-slate-200">
            <h3 className="text-lg font-bold text-slate-900">Invite Workspace Member</h3>
            <form onSubmit={handleInvite} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-700">Email Address</label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="collaborator@example.com"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-700">Assigned Role</label>
                <CustomSelect<Role>
                  value={inviteRole}
                  onChange={(val) => setInviteRole(val)}
                  options={[
                    { value: 'TEAM_MEMBER', label: 'Team Member' },
                    { value: 'PROJECT_MANAGER', label: 'Project Manager' },
                    { value: 'WORKSPACE_ADMIN', label: 'Workspace Admin' },
                  ]}
                  triggerClassName="w-full px-3 py-2 text-sm font-medium"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setIsInviteModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  Send Invitation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <EditWorkspaceModal
        workspace={isEditingWorkspace ? workspace : null}
        canDelete={Boolean(currentUser && workspace && currentUser.id === workspace.ownerId)}
        onClose={() => setIsEditingWorkspace(false)}
        onUpdated={(updated) => setWorkspace(updated)}
        onDeleted={() => navigate('/workspaces')}
      />

      <EditProjectModal
        project={editingProject}
        members={members}
        onClose={() => setEditingProject(null)}
        onUpdated={(updated) => {
          setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        }}
        onDeleted={async () => {
          await loadData(projectPage);
        }}
      />
    </div>
  );
};
