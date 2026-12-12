import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronRight,
  FolderKanban,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { InlinePagination } from '../../components/PaginationControls';
import { CustomSelect } from '../../components/TaskDetailControls';
import { UserAvatar } from '../../components/UserAvatar';
import { ProjectStatusBadge } from '../../components/ProjectStatusBadge';
import { stripMarkdown } from '../comments/RichCommentContent';
import type { Project, ProjectStatus, User, WorkspaceMember } from '../../types';

export type ProjectSortKey = 'name' | 'status' | 'lead' | 'createdAt';

interface WorkspaceProjectsTabProps {
  projects: Project[];
  members: WorkspaceMember[];
  currentUser: User | null;
  projectPage: number;
  projectTotalPages: number;
  projectTotalElements: number;
  pageSize: number;
  projectSearchInput: string;
  onProjectSearchChange: (val: string) => void;
  projectStatusFilter: ProjectStatus | '';
  onProjectStatusChange: (val: ProjectStatus | '') => void;
  projectLeadFilter: string;
  onProjectLeadChange: (val: string) => void;
  onResetFilters: () => void;
  projectSortBy: ProjectSortKey;
  projectSortDir: 'asc' | 'desc';
  onSort: (key: ProjectSortKey) => void;
  onPageChange: (page: number) => void;
  onOpenCreateModal: () => void;
  onEditProject: (proj: Project) => void;
  onDeleteProject: (proj: Project) => void;
}

export const WorkspaceProjectsTab: React.FC<WorkspaceProjectsTabProps> = ({
  projects,
  members,
  currentUser,
  projectPage,
  projectTotalPages,
  projectTotalElements,
  pageSize,
  projectSearchInput,
  onProjectSearchChange,
  projectStatusFilter,
  onProjectStatusChange,
  projectLeadFilter,
  onProjectLeadChange,
  onResetFilters,
  projectSortBy,
  projectSortDir,
  onSort,
  onPageChange,
  onOpenCreateModal,
  onEditProject,
  onDeleteProject,
}) => {
  const navigate = useNavigate();

  const renderSortIcon = (key: ProjectSortKey) => {
    if (projectSortBy !== key) return <ArrowUpDown className="h-3 w-3 text-slate-300" />;
    return projectSortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-indigo-600" />
    ) : (
      <ArrowDown className="h-3 w-3 text-indigo-600" />
    );
  };

  const hasFilters = Boolean(projectSearchInput || projectStatusFilter || projectLeadFilter);

  return (
    <div className="flex flex-col gap-4 lg:flex-1 lg:min-h-0">
      <div className="shrink-0 rounded-2xl bg-white px-4 py-3 shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
          <div className="relative w-full sm:w-64 lg:w-72">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={projectSearchInput}
              onChange={(e) => onProjectSearchChange(e.target.value)}
              placeholder="Search projects..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
            />
            {projectSearchInput && (
              <button
                type="button"
                onClick={() => onProjectSearchChange('')}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <CustomSelect<ProjectStatus | ''>
            value={projectStatusFilter}
            onChange={onProjectStatusChange}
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
              onChange={onProjectLeadChange}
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

          {hasFilters && (
            <button
              type="button"
              onClick={onResetFilters}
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
          pageSize={pageSize}
          onPageChange={onPageChange}
        />
      </div>

      {projects.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 p-12 text-center">
          <FolderKanban className="mx-auto h-12 w-12 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-800">
            {hasFilters ? 'No matching projects' : 'No projects yet'}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            {hasFilters
              ? 'Try adjusting your search or filters.'
              : 'Create a project to start planning deliverables and tasks.'}
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
            >
              Reset Filters
            </button>
          ) : (
            <button
              onClick={onOpenCreateModal}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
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
                      onClick={() => onSort('name')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Project</span>
                      {renderSortIcon('name')}
                    </button>
                  </th>
                  <th className="py-3 px-4 hidden sm:table-cell">
                    <button
                      type="button"
                      onClick={() => onSort('status')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Status</span>
                      {renderSortIcon('status')}
                    </button>
                  </th>
                  <th className="py-3 px-4 hidden md:table-cell">
                    <button
                      type="button"
                      onClick={() => onSort('lead')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Team Lead</span>
                      {renderSortIcon('lead')}
                    </button>
                  </th>
                  <th className="py-3 px-4 hidden lg:table-cell">
                    <button
                      type="button"
                      onClick={() => onSort('createdAt')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Created</span>
                      {renderSortIcon('createdAt')}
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
                            onEditProject(proj);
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
                            onDeleteProject(proj);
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
  );
};
