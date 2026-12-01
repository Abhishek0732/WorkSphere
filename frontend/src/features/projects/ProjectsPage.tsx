import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { workspaceApi, projectApi } from '../../api/endpoints';
import { PaginationControls } from '../../components/PaginationControls';
import { EditProjectModal } from './EditProjectModal';
import type { Project, ProjectStatus, Workspace } from '../../types';
import { FolderKanban, ArrowRight, Building2, Pencil, Search, X } from 'lucide-react';

const PAGE_SIZE = 9;

export const ProjectsPage: React.FC = () => {
  const [projects, setProjects] = useState<{ project: Project; workspaceName: string }[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<ProjectStatus | ''>('');
  const [selectedLead, setSelectedLead] = useState('');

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
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
      </div>
    );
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

  const totalElements = filteredProjects.length;
  const totalPages = Math.ceil(totalElements / PAGE_SIZE);
  const safePage = totalPages > 0 ? Math.min(page, totalPages - 1) : 0;
  const paginatedProjects = filteredProjects.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <div>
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

      {/* Search & Filter Toolbar */}
      {projects.length > 0 && (
        <div className="rounded-2xl bg-white p-4 shadow-xs border border-slate-200 flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Search by project name, description, workspace, or lead..."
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

          <div className="flex flex-wrap items-center gap-2.5">
            {workspaces.length > 1 && (
              <select
                value={selectedWorkspaceId}
                onChange={(e) => {
                  setSelectedWorkspaceId(e.target.value);
                  setPage(0);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs focus:border-indigo-500 focus:outline-hidden cursor-pointer"
              >
                <option value="">All Workspaces</option>
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value as ProjectStatus | '');
                setPage(0);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs focus:border-indigo-500 focus:outline-hidden cursor-pointer"
            >
              <option value="">All Statuses</option>
              <option value="PLANNED">Planned</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="ON_HOLD">On Hold</option>
              <option value="COMPLETED">Completed</option>
              <option value="ARCHIVED">Archived</option>
            </select>

            {uniqueLeads.length > 0 && (
              <select
                value={selectedLead}
                onChange={(e) => {
                  setSelectedLead(e.target.value);
                  setPage(0);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs focus:border-indigo-500 focus:outline-hidden cursor-pointer"
              >
                <option value="">All Leads</option>
                {uniqueLeads.map((lead) => (
                  <option key={lead} value={lead}>
                    {lead}
                  </option>
                ))}
              </select>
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
        </div>
      )}

      {projects.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 p-12 text-center">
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
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-12 text-center">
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
        <div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {paginatedProjects.map(({ project, workspaceName }) => (
              <div
                key={project.id}
                className="flex flex-col justify-between rounded-xl bg-white p-6 shadow-xs border border-slate-200 hover:border-slate-300 transition-all"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 min-w-0 truncate">
                      <Building2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{workspaceName}</span>
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-700">
                        {project.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingProject(project)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 transition-colors cursor-pointer"
                        title="Edit project"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <h3 className="mt-3 text-base font-bold text-slate-900 line-clamp-1">{project.name}</h3>
                  <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                    {project.description || 'No description provided.'}
                  </p>
                  {project.managerName && (
                    <p className="mt-2.5 text-[11px] font-medium text-slate-500">
                      Lead: <span className="font-semibold text-slate-700">{project.managerName}</span>
                    </p>
                  )}
                </div>

                <div className="mt-6 border-t border-slate-100 pt-4 flex items-center justify-between">
                  <span className="text-xs text-slate-400">
                    {project.startDate ? new Date(project.startDate).toLocaleDateString() : 'No date'}
                  </span>
                  <Link
                    to={`/projects/${project.id}`}
                    className="flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    <span>Kanban Board</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>

          <PaginationControls
            page={safePage}
            totalPages={totalPages}
            totalElements={totalElements}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            itemLabel="projects"
          />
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
