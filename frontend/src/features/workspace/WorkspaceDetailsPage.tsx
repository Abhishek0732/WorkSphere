import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { workspaceApi, projectApi, analyticsApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { PaginationControls } from '../../components/PaginationControls';
import { EditProjectModal } from '../projects/EditProjectModal';
import { EditWorkspaceModal } from './EditWorkspaceModal';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import type {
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
  Plus,
  ArrowRight,
  Pencil,
  Search,
  X,
} from 'lucide-react';

const PROJECTS_PAGE_SIZE = 9;

export const WorkspaceDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();

  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  useDocumentTitle(workspace && workspace.id === id ? workspace.name : 'Workspace');
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectPage, setProjectPage] = useState(0);
  const [projectTotalPages, setProjectTotalPages] = useState(0);
  const [projectTotalElements, setProjectTotalElements] = useState(0);
  const [projectSearchInput, setProjectSearchInput] = useState('');
  const [debouncedProjectSearch, setDebouncedProjectSearch] = useState('');
  const [projectStatusFilter, setProjectStatusFilter] = useState<ProjectStatus | ''>('');
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [analytics, setAnalytics] = useState<WorkspaceAnalytics | null>(null);

  const [activeTab, setActiveTab] = useState<'projects' | 'members' | 'invitations' | 'analytics'>('projects');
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
    q: string = debouncedProjectSearch
  ) => {
    const projRes = await projectApi.list(workspaceId, page, PROJECTS_PAGE_SIZE, {
      status: status || undefined,
      q: q || undefined,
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
    loadProjectsPage(id, 0, projectStatusFilter, debouncedProjectSearch).catch(() => {});
  }, [projectStatusFilter, debouncedProjectSearch]);

  const loadData = async (targetProjectPage = projectPage) => {
    if (!id) return;
    try {
      setLoading(true);
      const [ws, projRes, memRes] = await Promise.all([
        workspaceApi.get(id),
        projectApi.list(id, targetProjectPage, PROJECTS_PAGE_SIZE),
        workspaceApi.listMembers(id),
      ]);
      setWorkspace(ws);
      setProjects(projRes.content);
      setProjectPage(projRes.page);
      setProjectTotalPages(projRes.totalPages);
      setProjectTotalElements(projRes.totalElements);
      setMembers(memRes.content);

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
    if (!id || !confirm('Remove this member from the workspace?')) return;
    try {
      await workspaceApi.removeMember(id, userId);
      loadData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to remove member');
    }
  };

  const handleRevokeInvitation = async (invitationId: string) => {
    if (!id) return;
    try {
      await workspaceApi.revokeInvitation(id, invitationId);
      loadData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to revoke invitation');
    }
  };

  if (loading || !workspace) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  const isAdmin = workspace.currentUserRole === 'WORKSPACE_ADMIN';

  return (
    <div className="space-y-6">
      {/* Workspace Header */}
      <div className="rounded-2xl bg-white p-6 shadow-xs border border-slate-200">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">{workspace.name}</h1>
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                {workspace.currentUserRole || 'MEMBER'}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500">{workspace.description || 'No description provided.'}</p>
            <p className="mt-2 text-xs text-slate-400">Created by {workspace.ownerName}</p>
          </div>

          <div className="flex items-center gap-3">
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
        <div className="mt-6 flex border-b border-slate-200 text-sm font-medium">
          <button
            onClick={() => setActiveTab('projects')}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 ${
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
            className={`flex items-center gap-2 border-b-2 px-4 py-3 ${
              activeTab === 'members'
                ? 'border-indigo-600 text-indigo-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>Team Members ({members.length})</span>
          </button>

          {isAdmin && (
            <button
              onClick={() => setActiveTab('invitations')}
              className={`flex items-center gap-2 border-b-2 px-4 py-3 ${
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
              className={`flex items-center gap-2 border-b-2 px-4 py-3 ${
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
        <div className="space-y-4">
          <div className="rounded-2xl bg-white p-3.5 shadow-xs border border-slate-200 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={projectSearchInput}
                onChange={(e) => setProjectSearchInput(e.target.value)}
                placeholder="Search workspace projects by name or description..."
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

            <div className="flex items-center gap-2.5">
              <select
                value={projectStatusFilter}
                onChange={(e) => setProjectStatusFilter(e.target.value as ProjectStatus | '')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs focus:border-indigo-500 focus:outline-hidden cursor-pointer"
              >
                <option value="">All Statuses</option>
                <option value="PLANNED">Planned</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="ON_HOLD">On Hold</option>
                <option value="COMPLETED">Completed</option>
                <option value="ARCHIVED">Archived</option>
              </select>

              {(projectSearchInput || projectStatusFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setProjectSearchInput('');
                    setDebouncedProjectSearch('');
                    setProjectStatusFilter('');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {projects.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 p-12 text-center">
              <FolderKanban className="mx-auto h-12 w-12 text-slate-300" />
              <h3 className="mt-3 text-base font-semibold text-slate-800">
                {projectSearchInput || projectStatusFilter ? 'No matching projects' : 'No projects yet'}
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                {projectSearchInput || projectStatusFilter
                  ? 'Try adjusting your search or status filter.'
                  : 'Create a project to start planning deliverables and tasks.'}
              </p>
              {projectSearchInput || projectStatusFilter ? (
                <button
                  type="button"
                  onClick={() => {
                    setProjectSearchInput('');
                    setDebouncedProjectSearch('');
                    setProjectStatusFilter('');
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
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {projects.map((proj) => (
                <div
                  key={proj.id}
                  className="flex flex-col justify-between rounded-xl bg-white p-6 shadow-xs border border-slate-200 hover:border-slate-300 transition-all"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-700">
                        {proj.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingProject(proj)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 transition-colors cursor-pointer"
                        title="Edit project"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <h3 className="mt-3 text-base font-bold text-slate-900">{proj.name}</h3>
                    <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                      {proj.description || 'No description provided.'}
                    </p>
                    {proj.managerName && (
                      <p className="mt-2.5 text-[11px] font-medium text-slate-500">
                        Lead: <span className="font-semibold text-slate-700">{proj.managerName}</span>
                      </p>
                    )}
                  </div>

                  <div className="mt-6 border-t border-slate-100 pt-4 flex items-center justify-between">
                    <span className="text-xs text-slate-400">Created: {new Date(proj.createdAt).toLocaleDateString()}</span>
                    <Link
                      to={`/projects/${proj.id}`}
                      className="flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      <span>Open Project</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}

          {projects.length > 0 && (
            <PaginationControls
              page={projectPage}
              totalPages={projectTotalPages}
              totalElements={projectTotalElements}
              pageSize={PROJECTS_PAGE_SIZE}
              onPageChange={handleProjectPageChange}
              itemLabel="projects"
            />
          )}
        </div>
      )}

      {/* Tab: Members */}
      {activeTab === 'members' && (
        <div className="rounded-2xl bg-white p-6 shadow-xs border border-slate-200">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-400">
                <tr>
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Joined</th>
                  {isAdmin && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map((m) => (
                  <tr key={m.id}>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{m.name}</div>
                      <div className="text-xs text-slate-400">{m.email}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        {m.role}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs">{new Date(m.joinedAt).toLocaleDateString()}</td>
                    {isAdmin && (
                      <td className="py-3 px-4 text-right">
                        {m.userId !== workspace.ownerId && (
                          <button
                            onClick={() => handleRemoveMember(m.userId)}
                            className="text-xs font-medium text-rose-600 hover:text-rose-700"
                          >
                            Remove
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab: Invitations */}
      {activeTab === 'invitations' && (
        <div className="rounded-2xl bg-white p-6 shadow-xs border border-slate-200 space-y-4">
          <h3 className="text-sm font-bold text-slate-900">Pending Workspace Invitations</h3>
          {invitations.length === 0 ? (
            <p className="text-sm text-slate-500">No invitations currently outstanding.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {invitations.map((inv) => (
                <div key={inv.id} className="py-3 flex items-center justify-between">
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
                    <button
                      onClick={() => handleRevokeInvitation(inv.id)}
                      className="text-xs font-medium text-rose-600 hover:text-rose-700"
                    >
                      Revoke
                    </button>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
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
                <label className="block text-xs font-semibold uppercase text-slate-700">Description</label>
                <textarea
                  rows={3}
                  value={projectDesc}
                  onChange={(e) => setProjectDesc(e.target.value)}
                  placeholder="What is the goal of this project?"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-700">Initial Status</label>
                  <select
                    value={projectStatus}
                    onChange={(e) => setProjectStatus(e.target.value as ProjectStatus)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-indigo-500 focus:outline-hidden cursor-pointer"
                  >
                    <option value="PLANNED">Planned</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="ON_HOLD">On Hold</option>
                    <option value="COMPLETED">Completed</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-700">Project Lead</label>
                  <select
                    value={projectManagerId}
                    onChange={(e) => setProjectManagerId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-indigo-500 focus:outline-hidden cursor-pointer"
                  >
                    <option value="">
                      {currentUser ? `Me (${currentUser.name})` : 'Creator (Default)'}
                    </option>
                    {members
                      .filter((m) => !currentUser || m.userId !== currentUser.id)
                      .map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.name} ({m.role})
                        </option>
                      ))}
                  </select>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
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
                <label className="block text-xs font-semibold uppercase text-slate-700">Assigned Role</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as Role)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-2xs focus:border-indigo-500 focus:outline-hidden cursor-pointer"
                >
                  <option value="TEAM_MEMBER">Team Member</option>
                  <option value="PROJECT_MANAGER">Project Manager</option>
                  <option value="WORKSPACE_ADMIN">Workspace Admin</option>
                </select>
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
