import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { workspaceApi, projectApi } from '../../api/endpoints';
import { InlinePagination } from '../../components/PaginationControls';
import { ProjectsPageSkeleton } from '../../components/Skeletons';
import { CustomSelect } from '../../components/TaskDetailControls';
import { useConfirm } from '../../components/ConfirmDialog';
import { UserAvatar } from '../../components/UserAvatar';
import { ProjectStatusBadge } from '../../components/ProjectStatusBadge';
import { stripMarkdown } from '../comments/RichCommentContent';
import { EditProjectModal } from './EditProjectModal';
import type { Project, ProjectStatus, Workspace } from '../../types';
import {
  FolderKanban,
  Building2,
  Pencil,
  Trash2,
  Search,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronRight,
} from 'lucide-react';

const PAGE_SIZE = 12;
type ProjectSortKey = 'name' | 'workspace' | 'status' | 'lead' | 'createdAt';

export const ProjectsPage: React.FC = () => {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [projects, setProjects] = useState<{ project: Project; workspaceName: string }[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  // Search, Filter & Sort State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<ProjectStatus | ''>('');
  const [selectedLead, setSelectedLead] = useState('');
  const [sortBy, setSortBy] = useState<ProjectSortKey>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadAllProjects = async () => {
      try {
        setLoading(true);

        // Fetch all workspaces across pages
        const allWorkspaces: Workspace[] = [];
        let wsPage = 0;
        let wsLast = false;
        while (!wsLast) {
          const wsRes = await workspaceApi.list(wsPage, 50);
          allWorkspaces.push(...wsRes.content);
          wsLast = wsRes.last;
          wsPage += 1;
        }
        setWorkspaces(allWorkspaces);

        const all: { project: Project; workspaceName: string }[] = [];

        // Fetch all projects across pages for each workspace
        await Promise.all(
          allWorkspaces.map(async (ws) => {
            let pPage = 0;
            let pLast = false;
            while (!pLast) {
              const pRes = await projectApi.list(ws.id, pPage, 50);
              pRes.content.forEach((p) => {
                all.push({ project: p, workspaceName: ws.name });
              });
              pLast = pRes.last;
              pPage += 1;
            }
          })
        );

        all.sort((a, b) => new Date(b.project.createdAt).getTime() - new Date(a.project.createdAt).getTime());
        setProjects(all);
        setPage(0);
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    };

    loadAllProjects();
  }, []);

  if (loading) {
    return <ProjectsPageSkeleton />;
  }

  const uniqueLeads = Array.from(
    new Set(projects.map((item) => item.project.managerName).filter((n): n is string => Boolean(n)))
  ).sort();

  const q = searchQuery.trim().toLowerCase();
  const filteredProjects = projects.filter(({ project, workspaceName }) => {
    if (selectedWorkspaceId && project.workspaceId !== selectedWorkspaceId) return false;
    if (selectedStatus && project.status !== selectedStatus) return false;
    if (selectedLead && project.managerName !== selectedLead) return false;
    if (q) {
      const haystack = `${project.name} ${project.description || ''} ${workspaceName} ${project.managerName || ''}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const hasActiveFilters = Boolean(searchQuery || selectedWorkspaceId || selectedStatus || selectedLead);

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedWorkspaceId('');
    setSelectedStatus('');
    setSelectedLead('');
    setPage(0);
  };

  const handleDeleteProject = async (project: Project) => {
    const ok = await confirm({
      title: 'Delete Project',
      message: `Are you sure you want to delete project "${project.name}"? This action cannot be undone.`,
      confirmLabel: 'Delete Project',
    });
    if (!ok) return;
    try {
      await projectApi.delete(project.id);
      setProjects((prev) => prev.filter((item) => item.project.id !== project.id));
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to delete project');
    }
  };

  const handleSort = (key: ProjectSortKey) => {
    if (sortBy === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir(key === 'createdAt' ? 'desc' : 'asc');
    }
    setPage(0);
  };

  const renderSortIcon = (key: ProjectSortKey) => {
    if (sortBy !== key) return <ArrowUpDown className="h-3 w-3 text-slate-300" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-indigo-600" />
    ) : (
      <ArrowDown className="h-3 w-3 text-indigo-600" />
    );
  };

  const sortedProjects = [...filteredProjects].sort((a, b) => {
    let cmp = 0;
    if (sortBy === 'name') cmp = a.project.name.localeCompare(b.project.name);
    else if (sortBy === 'workspace') cmp = a.workspaceName.localeCompare(b.workspaceName);
    else if (sortBy === 'status') cmp = a.project.status.localeCompare(b.project.status);
    else if (sortBy === 'lead') cmp = (a.project.managerName || '').localeCompare(b.project.managerName || '');
    else cmp = new Date(a.project.createdAt).getTime() - new Date(b.project.createdAt).getTime();
    return sortDir === 'asc' ? cmp : -cmp;
  });

  const totalElements = sortedProjects.length;
  const totalPages = Math.ceil(totalElements / PAGE_SIZE);
  const safePage = totalPages > 0 ? Math.min(page, totalPages - 1) : 0;
  const paginatedProjects = sortedProjects.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  return (
    <div className="flex flex-col gap-5 lg:flex-1 lg:min-h-0">
      <div className="shrink-0">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Projects</h1>
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 border border-indigo-200/60">
            {totalElements} {totalElements === 1 ? 'project' : 'projects'}
          </span>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          All projects across your active workspaces.
        </p>
      </div>

      {/* Search, Filter & Inline Pagination Toolbar */}
      {projects.length > 0 && (
        <div className="shrink-0 rounded-2xl bg-white px-4 py-3 shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
            <div className="relative w-full sm:w-56 lg:w-64">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(0);
                }}
                placeholder="Search projects..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setPage(0);
                  }}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  title="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {workspaces.length > 1 && (
              <CustomSelect
                value={selectedWorkspaceId}
                onChange={(val) => {
                  setSelectedWorkspaceId(val);
                  setPage(0);
                }}
                options={[
                  { value: '', label: 'All Workspaces' },
                  ...workspaces.map((ws) => ({ value: ws.id, label: ws.name })),
                ]}
                minMenuWidth={220}
                triggerClassName="px-3 py-2 text-xs font-semibold max-w-[180px]"
              />
            )}

            <CustomSelect<ProjectStatus | ''>
              value={selectedStatus}
              onChange={(val) => {
                setSelectedStatus(val);
                setPage(0);
              }}
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'PLANNED', label: 'Planned' },
                { value: 'IN_PROGRESS', label: 'In Progress' },
                { value: 'ON_HOLD', label: 'On Hold' },
                { value: 'COMPLETED', label: 'Completed' },
                { value: 'ARCHIVED', label: 'Archived' },
              ]}
              minMenuWidth={165}
              triggerClassName="px-3 py-2 text-xs font-semibold"
            />

            {uniqueLeads.length > 0 && (
              <CustomSelect
                value={selectedLead}
                onChange={(val) => {
                  setSelectedLead(val);
                  setPage(0);
                }}
                options={[
                  { value: '', label: 'All Leads' },
                  ...uniqueLeads.map((lead) => ({ value: lead, label: lead })),
                ]}
                minMenuWidth={195}
                triggerClassName="px-3 py-2 text-xs font-semibold max-w-[170px]"
              />
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>

          <InlinePagination
            page={safePage}
            totalPages={totalPages}
            totalElements={totalElements}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}

      {projects.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 p-6 sm:p-12 text-center">
          <FolderKanban className="mx-auto h-12 w-12 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-800">No projects found</h3>
          <p className="mt-1 text-sm text-slate-500">
            Create a workspace or join an existing workspace to start building projects.
          </p>
          <Link
            to="/workspaces"
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <span>Go to Workspaces</span>
          </Link>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-6 sm:p-12 text-center">
          <FolderKanban className="mx-auto h-12 w-12 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-800">No matching projects</h3>
          <p className="mt-1 text-sm text-slate-500">
            Try adjusting your search query or filters.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
          >
            Reset Filters
          </button>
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
                      onClick={() => handleSort('name')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Project</span>
                      {renderSortIcon('name')}
                    </button>
                  </th>
                  <th className="py-3 px-4 hidden md:table-cell">
                    <button
                      type="button"
                      onClick={() => handleSort('workspace')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Workspace</span>
                      {renderSortIcon('workspace')}
                    </button>
                  </th>
                  <th className="py-3 px-4 hidden sm:table-cell">
                    <button
                      type="button"
                      onClick={() => handleSort('status')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Status</span>
                      {renderSortIcon('status')}
                    </button>
                  </th>
                  <th className="py-3 px-4 hidden lg:table-cell">
                    <button
                      type="button"
                      onClick={() => handleSort('lead')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Lead</span>
                      {renderSortIcon('lead')}
                    </button>
                  </th>
                  <th className="py-3 px-4 hidden xl:table-cell">
                    <button
                      type="button"
                      onClick={() => handleSort('createdAt')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Timeline</span>
                      {renderSortIcon('createdAt')}
                    </button>
                  </th>
                  <th className="py-3 pl-4 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedProjects.map(({ project, workspaceName }) => (
                  <tr
                    key={project.id}
                    onClick={() => navigate(`/projects/${project.id}`)}
                    className="group hover:bg-slate-50/80 transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 pl-3.5 pr-3 sm:pl-5 sm:pr-4 max-w-[200px] sm:max-w-sm">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                          <FolderKanban className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <Link
                            to={`/projects/${project.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="text-sm font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors truncate block"
                          >
                            {project.name}
                          </Link>
                          <p className="text-xs text-slate-400 truncate">
                            {stripMarkdown(project.description) || 'No description provided.'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 hidden md:table-cell whitespace-nowrap">
                      <Link
                        to={`/workspaces/${project.workspaceId}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 transition-colors max-w-[180px]"
                      >
                        <Building2 className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                        <span className="truncate">{workspaceName}</span>
                      </Link>
                    </td>
                    <td className="py-3.5 px-4 hidden sm:table-cell whitespace-nowrap">
                      <ProjectStatusBadge status={project.status} />
                    </td>
                    <td className="py-3.5 px-4 hidden lg:table-cell whitespace-nowrap">
                      {project.managerName ? (
                        <div className="flex items-center gap-2">
                          <UserAvatar
                            name={project.managerName}
                            avatarUrl={project.managerAvatarUrl}
                            size="sm"
                          />
                          <span className="text-xs font-medium text-slate-700 truncate max-w-[150px]">
                            {project.managerName}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 hidden xl:table-cell whitespace-nowrap text-xs text-slate-500">
                      {project.startDate
                        ? new Date(project.startDate).toLocaleDateString([], {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          })
                        : new Date(project.createdAt).toLocaleDateString([], {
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
                            setEditingProject(project);
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 transition-colors cursor-pointer"
                          title="Edit project"
                          aria-label={`Edit project ${project.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteProject(project);
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
                          title="Delete project"
                          aria-label={`Delete project ${project.name}`}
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

      <EditProjectModal
        project={editingProject}
        onClose={() => setEditingProject(null)}
        onUpdated={(updated) => {
          setProjects((prev) =>
            prev.map((item) =>
              item.project.id === updated.id ? { ...item, project: updated } : item
            )
          );
        }}
        onDeleted={(deletedId) => {
          setProjects((prev) => prev.filter((item) => item.project.id !== deletedId));
        }}
      />
    </div>
  );
};
