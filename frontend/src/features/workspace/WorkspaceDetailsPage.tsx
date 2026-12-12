import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { workspaceApi, projectApi, analyticsApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { InlinePagination } from '../../components/PaginationControls';
import { WorkspaceDetailsSkeleton } from '../../components/Skeletons';
import { CustomSelect } from '../../components/TaskDetailControls';
import { useConfirm } from '../../components/ConfirmDialog';
import { EditProjectModal } from '../projects/EditProjectModal';
import { EditWorkspaceModal } from './EditWorkspaceModal';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { UserAvatar } from '../../components/UserAvatar';
import { ProjectStatusBadge } from '../../components/ProjectStatusBadge';
import { RichTextEditor } from '../../components/RichTextEditor';
import { RichCommentContent, stripMarkdown } from '../comments/RichCommentContent';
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
import {
  FolderKanban,
  Users,
  Mail,
  BarChart3,
  Activity,
  Plus,
  Pencil,
  Trash2,
  Search,
  X,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  LogOut,
  Copy,
  Check,
} from 'lucide-react';

const PROJECTS_PAGE_SIZE = 12;
const MEMBERS_PAGE_SIZE = 12;
type ProjectSortKey = 'name' | 'status' | 'lead' | 'createdAt';
type MemberSortKey = 'name' | 'role' | 'joinedAt';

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

  const [activeTab, setActiveTab] = useState<'projects' | 'members' | 'activity' | 'invitations' | 'analytics'>('projects');
  const [loading, setLoading] = useState(true);

  // Modals
  const [isEditingWorkspace, setIsEditingWorkspace] = useState(false);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);

  // Project form state
  const [projectName, setProjectName] = useState('');
  const [projectDesc, setProjectDesc] = useState('');
  const [projectStatus, setProjectStatus] = useState<ProjectStatus>('PLANNED');
  const [projectManagerId, setProjectManagerId] = useState('');

  // Invite form state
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
    loadProjectsPage(
      id,
      0,
      projectStatusFilter,
      debouncedProjectSearch,
      projectLeadFilter,
      projectSortBy,
      projectSortDir
    ).catch(() => {});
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

  const handleProjectPageChange = async (nextPage: number) => {
    if (!id) return;
    try {
      await loadProjectsPage(id, nextPage);
    } catch {
      // ignore
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    try {
      await projectApi.create(id, {
        name: projectName,
        description: projectDesc,
        status: projectStatus,
        managerId: projectManagerId || undefined,
      });
      setProjectName('');
      setProjectDesc('');
      setProjectManagerId('');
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
      await workspaceApi.inviteMember(id, {
        email: inviteEmail,
        role: inviteRole,
      });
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

  const renderProjectSortIcon = (key: ProjectSortKey) => {
    if (projectSortBy !== key) return <ArrowUpDown className="h-3 w-3 text-slate-300" />;
    return projectSortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-indigo-600" />
    ) : (
      <ArrowDown className="h-3 w-3 text-indigo-600" />
    );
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

  const renderMemberSortIcon = (key: MemberSortKey) => {
    if (memberSortBy !== key) return <ArrowUpDown className="h-3 w-3 text-slate-300" />;
    return memberSortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-indigo-600" />
    ) : (
      <ArrowDown className="h-3 w-3 text-indigo-600" />
    );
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

  const hasMemberFilters = Boolean(memberSearch || memberRoleFilter);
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
            className={`flex shrink-0 whitespace-nowrap items-center gap-2 border-b-2 px-3.5 sm:px-4 py-3 ${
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
            className={`flex shrink-0 whitespace-nowrap items-center gap-2 border-b-2 px-3.5 sm:px-4 py-3 ${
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
            className={`flex shrink-0 whitespace-nowrap items-center gap-2 border-b-2 px-3.5 sm:px-4 py-3 ${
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
              className={`flex shrink-0 whitespace-nowrap items-center gap-2 border-b-2 px-3.5 sm:px-4 py-3 ${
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
              className={`flex shrink-0 whitespace-nowrap items-center gap-2 border-b-2 px-3.5 sm:px-4 py-3 ${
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

      {/* Tab: Projects */}
      {activeTab === 'projects' && (
        <div className="flex flex-col gap-4 lg:flex-1 lg:min-h-0">
          <div className="shrink-0 rounded-2xl bg-white px-4 py-3 shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
              <div className="relative w-full sm:w-64 lg:w-72">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={projectSearchInput}
                  onChange={(e) => setProjectSearchInput(e.target.value)}
                  placeholder="Search projects..."
                  className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                />
                {projectSearchInput && (
                  <button
                    type="button"
                    onClick={() => setProjectSearchInput('')}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <CustomSelect<ProjectStatus | ''>
                value={projectStatusFilter}
                onChange={(val) => setProjectStatusFilter(val)}
                options={[
                  { value: '', label: 'All Statuses' },
                  { value: 'PLANNED', label: 'Planned' },
                  { value: 'IN_PROGRESS', label: 'In Progress' },
                  { value: 'ON_HOLD', label: 'On Hold' },
                  { value: 'COMPLETED', label: 'Completed' },
                  { value: 'ARCHIVED', label: 'Archived' },
                ]}
                align="left"
                minMenuWidth={165}
                triggerClassName="px-3 py-2 text-xs font-semibold"
              />

              {members.length > 0 && (
                <CustomSelect
                  value={projectLeadFilter}
                  onChange={(val) => setProjectLeadFilter(val)}
                  options={[
                    { value: '', label: 'All Team Leads' },
                    ...(currentUser
                      ? [{ value: currentUser.id, label: `Me (${currentUser.name})` }]
                      : []),
                    ...members
                      .filter((m) => !currentUser || m.userId !== currentUser.id)
                      .map((m) => ({ value: m.userId, label: m.name })),
                  ]}
                  align="left"
                  minMenuWidth={200}
                  triggerClassName="px-3 py-2 text-xs font-semibold max-w-[180px]"
                />
              )}

              {(projectSearchInput || projectStatusFilter || projectLeadFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setProjectSearchInput('');
                    setDebouncedProjectSearch('');
                    setProjectStatusFilter('');
                    setProjectLeadFilter('');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <InlinePagination
              page={projectPage}
              totalPages={projectTotalPages}
              totalElements={projectTotalElements}
              pageSize={PROJECTS_PAGE_SIZE}
              onPageChange={handleProjectPageChange}
            />
          </div>

          {projects.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 p-12 text-center">
              <FolderKanban className="mx-auto h-12 w-12 text-slate-300" />
              <h3 className="mt-3 text-base font-semibold text-slate-800">
                {projectSearchInput || projectStatusFilter || projectLeadFilter ? 'No matching projects' : 'No projects yet'}
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                {projectSearchInput || projectStatusFilter || projectLeadFilter
                  ? 'Try adjusting your search or filters.'
                  : 'Create a project to start planning deliverables and tasks.'}
              </p>
              {projectSearchInput || projectStatusFilter || projectLeadFilter ? (
                <button
                  type="button"
                  onClick={() => {
                    setProjectSearchInput('');
                    setDebouncedProjectSearch('');
                    setProjectStatusFilter('');
                    setProjectLeadFilter('');
                  }}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  Reset Filters
                </button>
              ) : (
                <button
                  onClick={() => setIsProjectModalOpen(true)}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-4 w-4" />
                  <span>Create Project</span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-col lg:flex-1 lg:min-h-0 overflow-hidden rounded-2xl bg-white shadow-xs border border-slate-200">
              <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto app-scroll">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-slate-50 shadow-[0_1px_0_0_rgba(226,232,240,0.8)]">
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3 pl-5 pr-4">
                        <button
                          type="button"
                          onClick={() => handleProjectSort('name')}
                          className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                        >
                          <span>Project</span>
                          {renderProjectSortIcon('name')}
                        </button>
                      </th>
                      <th className="py-3 px-4 hidden sm:table-cell">
                        <button
                          type="button"
                          onClick={() => handleProjectSort('status')}
                          className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                        >
                          <span>Status</span>
                          {renderProjectSortIcon('status')}
                        </button>
                      </th>
                      <th className="py-3 px-4 hidden md:table-cell">
                        <button
                          type="button"
                          onClick={() => handleProjectSort('lead')}
                          className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                        >
                          <span>Team Lead</span>
                          {renderProjectSortIcon('lead')}
                        </button>
                      </th>
                      <th className="py-3 px-4 hidden lg:table-cell">
                        <button
                          type="button"
                          onClick={() => handleProjectSort('createdAt')}
                          className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                        >
                          <span>Created</span>
                          {renderProjectSortIcon('createdAt')}
                        </button>
                      </th>
                      <th className="py-3 pl-4 pr-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {projects.map((proj) => (
                      <tr
                        key={proj.id}
                        onClick={() => navigate(`/projects/${proj.id}`)}
                        className="group hover:bg-slate-50/80 transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 pl-3.5 pr-3 sm:pl-5 sm:pr-4 max-w-[200px] sm:max-w-md">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                              <FolderKanban className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <Link
                                to={`/projects/${proj.id}`}
                                onClick={(e) => e.stopPropagation()}
                                className="text-sm font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors truncate block"
                              >
                                {proj.name}
                              </Link>
                              <p className="text-xs text-slate-400 truncate">
                                {stripMarkdown(proj.description) || 'No description provided.'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 hidden sm:table-cell whitespace-nowrap">
                          <ProjectStatusBadge status={proj.status} />
                        </td>
                        <td className="py-3.5 px-4 hidden md:table-cell whitespace-nowrap">
                          {proj.managerName ? (
                            <div className="flex items-center gap-2">
                              <UserAvatar
                                name={proj.managerName}
                                avatarUrl={proj.managerAvatarUrl}
                                size="sm"
                              />
                              <span className="text-xs font-medium text-slate-700 truncate max-w-[160px]">
                                {proj.managerName}
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Unassigned</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 hidden lg:table-cell whitespace-nowrap text-xs text-slate-500">
                          {new Date(proj.createdAt).toLocaleDateString([], {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          })}
                        </td>
                        <td className="py-3.5 pl-4 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingProject(proj);
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 transition-colors cursor-pointer"
                              title="Edit project"
                              aria-label={`Edit project ${proj.name}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteProject(proj);
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
                              title="Delete project"
                              aria-label={`Delete project ${proj.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                            <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-indigo-500 transition-colors" />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab: Members */}
      {activeTab === 'members' && (
        <div className="flex flex-col gap-4 lg:flex-1 lg:min-h-0">
          <div className="shrink-0 rounded-2xl bg-white px-4 py-3 shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
              <div className="relative w-full sm:w-64 lg:w-72">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => {
                    setMemberSearch(e.target.value);
                    setMemberPage(0);
                  }}
                  placeholder="Search members..."
                  className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                />
                {memberSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setMemberSearch('');
                      setMemberPage(0);
                    }}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <CustomSelect<Role | ''>
                value={memberRoleFilter}
                onChange={(val) => {
                  setMemberRoleFilter(val);
                  setMemberPage(0);
                }}
                options={[
                  { value: '', label: 'All Roles' },
                  { value: 'WORKSPACE_ADMIN', label: 'Workspace Admin' },
                  { value: 'PROJECT_MANAGER', label: 'Project Manager' },
                  { value: 'TEAM_MEMBER', label: 'Team Member' },
                ]}
                align="left"
                minMenuWidth={185}
                triggerClassName="px-3 py-2 text-xs font-semibold"
              />

              {hasMemberFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setMemberSearch('');
                    setMemberRoleFilter('');
                    setMemberPage(0);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <InlinePagination
              page={safeMemberPage}
              totalPages={memberTotalPages}
              totalElements={memberTotalElements}
              pageSize={MEMBERS_PAGE_SIZE}
              onPageChange={setMemberPage}
            />
          </div>

          {sortedMembers.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-12 text-center">
              <Users className="mx-auto h-12 w-12 text-slate-300" />
              <h3 className="mt-3 text-base font-semibold text-slate-800">No matching members</h3>
              <p className="mt-1 text-sm text-slate-500">
                Try adjusting your search or role filter.
              </p>
              {hasMemberFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setMemberSearch('');
                    setMemberRoleFilter('');
                    setMemberPage(0);
                  }}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-col lg:flex-1 lg:min-h-0 overflow-hidden rounded-2xl bg-white shadow-xs border border-slate-200">
              <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto app-scroll">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-slate-50 shadow-[0_1px_0_0_rgba(226,232,240,0.8)]">
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3 pl-5 pr-4">
                        <button
                          type="button"
                          onClick={() => handleMemberSort('name')}
                          className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                        >
                          <span>Member</span>
                          {renderMemberSortIcon('name')}
                        </button>
                      </th>
                      <th className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => handleMemberSort('role')}
                          className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                        >
                          <span>Role</span>
                          {renderMemberSortIcon('role')}
                        </button>
                      </th>
                      <th className="py-3 px-4 hidden md:table-cell">
                        <button
                          type="button"
                          onClick={() => handleMemberSort('joinedAt')}
                          className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                        >
                          <span>Joined</span>
                          {renderMemberSortIcon('joinedAt')}
                        </button>
                      </th>
                      {isAdmin && <th className="py-3 pl-4 pr-5 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedMembers.map((m) => {
                      const isOwner = m.userId === workspace.ownerId;
                      const isSelf = Boolean(currentUser && m.userId === currentUser.id);
                      return (
                        <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 pl-3.5 pr-3 sm:pl-5 sm:pr-4">
                            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                              <UserAvatar name={m.name} avatarUrl={m.avatarUrl} size="lg" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-semibold text-slate-900 truncate">
                                    {m.name}
                                  </span>
                                  {isOwner && (
                                    <span className="rounded-md bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-700">
                                      Owner
                                    </span>
                                  )}
                                  {isSelf && (
                                    <span className="rounded-md bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-indigo-700">
                                      You
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-slate-400 truncate">{m.email}</div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {isAdmin && !isOwner ? (
                              <CustomSelect<Role>
                                value={m.role}
                                onChange={(nextRole) => handleMemberRoleChange(m.userId, nextRole)}
                                options={[
                                  { value: 'WORKSPACE_ADMIN', label: 'Workspace Admin' },
                                  { value: 'PROJECT_MANAGER', label: 'Project Manager' },
                                  { value: 'TEAM_MEMBER', label: 'Team Member' },
                                ]}
                                minMenuWidth={180}
                                triggerClassName="px-2.5 py-1 text-xs font-semibold"
                              />
                            ) : (
                              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-700">
                                {m.role.replace(/_/g, ' ')}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 hidden md:table-cell whitespace-nowrap text-xs text-slate-500">
                            {new Date(m.joinedAt).toLocaleDateString([], {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            })}
                          </td>
                          {isAdmin && (
                            <td className="py-3.5 pl-4 pr-5 text-right whitespace-nowrap">
                              {!isOwner && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveMember(m.userId)}
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
                                  title="Remove member"
                                  aria-label={`Remove ${m.name}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab: Activity */}
      {activeTab === 'activity' && (
        <div className="flex flex-col lg:flex-1 lg:min-h-0 overflow-hidden rounded-2xl bg-white p-5 sm:p-6 shadow-xs border border-slate-200 gap-4">
          <div className="shrink-0 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Recent Workspace Activity</h3>
            <button
              type="button"
              onClick={loadActivitiesTab}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
            >
              Refresh
            </button>
          </div>
          {loadingActivities ? (
            <p className="text-sm text-slate-500 py-4">Loading activity feed...</p>
          ) : activities.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">No activity recorded in this workspace yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 lg:flex-1 lg:min-h-0 lg:overflow-y-auto app-scroll pr-1">
              {activities.map((item) => (
                <div key={item.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <UserAvatar name={item.userName} avatarUrl={item.userAvatarUrl} size="md" />
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm text-slate-800">
                        <span className="font-semibold text-slate-900">{item.userName}</span>{' '}
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600 mx-1">
                          {item.action.replace(/_/g, ' ')}
                        </span>
                        {item.details && <span className="text-slate-600">{item.details}</span>}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {item.entityType} • {new Date(item.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab: Invitations */}
      {activeTab === 'invitations' && (
        <div className="flex flex-col lg:flex-1 lg:min-h-0 overflow-hidden rounded-2xl bg-white p-6 shadow-xs border border-slate-200 gap-4">
          <h3 className="shrink-0 text-sm font-bold text-slate-900">Workspace Invitations</h3>
          {invitations.length === 0 ? (
            <p className="text-sm text-slate-500">No invitations currently outstanding.</p>
          ) : (
            <div className="divide-y divide-slate-100 lg:flex-1 lg:min-h-0 lg:overflow-y-auto app-scroll pr-1">
              {invitations.map((inv) => (
                <div key={inv.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-medium text-slate-800">{inv.email}</span>
                    <span className="ml-3 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                      {inv.status}
                    </span>
                    <p className="text-xs text-slate-400">
                      Role: {inv.role} • Invited by {inv.invitedByName} • Expires:{' '}
                      {new Date(inv.expiresAt).toLocaleDateString()}
                    </p>
                  </div>
                  {inv.status === 'PENDING' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyInviteLink(inv)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        {copiedInviteId === inv.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            <span className="text-emerald-700">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy Invite Link</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRevokeInvitation(inv.id)}
                        className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        Revoke
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab: Analytics */}
      {activeTab === 'analytics' && analytics && (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-white p-5 border border-slate-200 shadow-xs">
            <span className="text-xs font-medium text-slate-500">Total Projects</span>
            <p className="mt-2 text-2xl font-bold text-slate-900">{analytics.totalProjects}</p>
          </div>
          <div className="rounded-xl bg-white p-5 border border-slate-200 shadow-xs">
            <span className="text-xs font-medium text-slate-500">Total Tasks</span>
            <p className="mt-2 text-2xl font-bold text-slate-900">{analytics.totalTasks}</p>
          </div>
          <div className="rounded-xl bg-white p-5 border border-slate-200 shadow-xs">
            <span className="text-xs font-medium text-slate-500">Completed Tasks</span>
            <p className="mt-2 text-2xl font-bold text-emerald-600">{analytics.completedTasks}</p>
          </div>
          <div className="rounded-xl bg-white p-5 border border-slate-200 shadow-xs">
            <span className="text-xs font-medium text-slate-500">Completion Rate</span>
            <p className="mt-2 text-2xl font-bold text-indigo-600">{analytics.completionRate}%</p>
          </div>
        </div>
      )}

      {/* Create Project Modal */}
      {isProjectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-2.5 sm:p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-4 sm:p-6 shadow-xl border border-slate-200">
            <h3 className="text-lg font-bold text-slate-900">Create Project</h3>
            <form onSubmit={handleCreateProject} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-700">Project Name</label>
                <input
                  type="text"
                  required
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="e.g. Core API Redesign"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-700">Description</label>
                <RichTextEditor
                  rows={4}
                  maxLength={3000}
                  value={projectDesc}
                  onChange={setProjectDesc}
                  placeholder="What is the goal of this project?"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-700">Initial Status</label>
                  <CustomSelect<ProjectStatus>
                    value={projectStatus}
                    onChange={(val) => setProjectStatus(val)}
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
                    value={projectManagerId}
                    onChange={(val) => setProjectManagerId(val)}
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
                  onClick={() => setIsProjectModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Create Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invite Member Modal */}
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
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Send Invitation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Workspace Modal */}
      <EditWorkspaceModal
        workspace={isEditingWorkspace ? workspace : null}
        canDelete={Boolean(currentUser && workspace && currentUser.id === workspace.ownerId)}
        onClose={() => setIsEditingWorkspace(false)}
        onUpdated={(updated) => setWorkspace(updated)}
        onDeleted={() => navigate('/workspaces')}
      />

      {/* Edit Project Modal */}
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
