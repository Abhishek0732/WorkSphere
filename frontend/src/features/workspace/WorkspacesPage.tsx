import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { workspaceApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { WorkspacesGridSkeleton } from '../../components/Skeletons';
import { InlinePagination } from '../../components/PaginationControls';
import { CustomSelect } from '../../components/TaskDetailControls';
import { useConfirm } from '../../components/ConfirmDialog';
import { UserAvatar } from '../../components/UserAvatar';
import { RichTextEditor } from '../../components/RichTextEditor';
import { stripMarkdown } from '../comments/RichCommentContent';
import { EditWorkspaceModal } from './EditWorkspaceModal';
import type { Role, Workspace } from '../../types';
import {
  Building2,
  Plus,
  Search,
  X,
  Pencil,
  Trash2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronRight,
} from 'lucide-react';

const PAGE_SIZE = 12;
type WorkspaceSortKey = 'name' | 'role' | 'owner' | 'createdAt';

export const WorkspacesPage: React.FC = () => {
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const confirm = useConfirm();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<Role | ''>('');
  const [sortBy, setSortBy] = useState<WorkspaceSortKey>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);

  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingWorkspace, setEditingWorkspace] = useState<Workspace | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchWorkspaces = async () => {
    try {
      setLoading(true);
      const all: Workspace[] = [];
      let p = 0;
      let last = false;
      while (!last) {
        const res = await workspaceApi.list(p, 50);
        all.push(...res.content);
        last = res.last;
        p += 1;
      }
      setWorkspaces(all);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkspaces();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      await workspaceApi.create({ name, description });
      setName('');
      setDescription('');
      setIsModalOpen(false);
      setPage(0);
      await fetchWorkspaces();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create workspace');
    } finally {
      setSubmitting(false);
    }
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredWorkspaces = workspaces.filter((ws) => {
    if (roleFilter && ws.currentUserRole !== roleFilter) return false;
    if (q) {
      const hay = `${ws.name} ${ws.description || ''} ${ws.ownerName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const handleDeleteWorkspace = async (ws: Workspace) => {
    const ok = await confirm({
      title: 'Delete Workspace',
      message: `Are you sure you want to delete workspace "${ws.name}"? This action cannot be undone.`,
      confirmLabel: 'Delete Workspace',
    });
    if (!ok) return;
    try {
      await workspaceApi.delete(ws.id);
      setWorkspaces((prev) => prev.filter((item) => item.id !== ws.id));
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to delete workspace');
    }
  };

  const handleSort = (key: WorkspaceSortKey) => {
    if (sortBy === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir(key === 'createdAt' ? 'desc' : 'asc');
    }
    setPage(0);
  };

  const renderSortIcon = (key: WorkspaceSortKey) => {
    if (sortBy !== key) return <ArrowUpDown className="h-3 w-3 text-slate-300" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-indigo-600" />
    ) : (
      <ArrowDown className="h-3 w-3 text-indigo-600" />
    );
  };

  const sortedWorkspaces = [...filteredWorkspaces].sort((a, b) => {
    let cmp = 0;
    if (sortBy === 'name') cmp = a.name.localeCompare(b.name);
    else if (sortBy === 'owner') cmp = a.ownerName.localeCompare(b.ownerName);
    else if (sortBy === 'role') cmp = (a.currentUserRole || '').localeCompare(b.currentUserRole || '');
    else cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    return sortDir === 'asc' ? cmp : -cmp;
  });

  const hasActiveFilters = Boolean(searchQuery || roleFilter);
  const totalElements = sortedWorkspaces.length;
  const totalPages = Math.ceil(totalElements / PAGE_SIZE);
  const safePage = totalPages > 0 ? Math.min(page, totalPages - 1) : 0;
  const paginatedWorkspaces = sortedWorkspaces.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  return (
    <div className="flex flex-col gap-5 lg:flex-1 lg:min-h-0">
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Workspaces</h1>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 border border-indigo-200/60">
              {totalElements} {totalElements === 1 ? 'workspace' : 'workspaces'}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Collaborative organizational spaces housing projects, members, and task boards.
          </p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Create Workspace</span>
        </button>
      </div>

      {/* Search, Role Filter & Inline Pagination */}
      {workspaces.length > 0 && (
        <div className="shrink-0 rounded-2xl bg-white px-4 py-3 shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
            <div className="relative w-full sm:w-64 lg:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(0);
                }}
                placeholder="Search workspaces..."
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
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <CustomSelect<Role | ''>
              value={roleFilter}
              onChange={(val) => {
                setRoleFilter(val);
                setPage(0);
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

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setRoleFilter('');
                  setPage(0);
                }}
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

      {loading ? (
        <WorkspacesGridSkeleton />
      ) : workspaces.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 p-6 sm:p-12 text-center">
          <Building2 className="mx-auto h-12 w-12 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-800">No workspaces yet</h3>
          <p className="mt-1 text-sm text-slate-500">
            Create your first workspace to start organizing projects and inviting teammates.
          </p>
          <button
            onClick={() => setIsModalOpen(true)}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            <span>Create Workspace</span>
          </button>
        </div>
      ) : filteredWorkspaces.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-6 sm:p-12 text-center">
          <Building2 className="mx-auto h-12 w-12 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-800">No matching workspaces</h3>
          <p className="mt-1 text-sm text-slate-500">
            Try adjusting your search or role filter.
          </p>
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
                      <span>Workspace</span>
                      {renderSortIcon('name')}
                    </button>
                  </th>
                  <th className="py-3 px-4 hidden sm:table-cell">
                    <button
                      type="button"
                      onClick={() => handleSort('role')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Your Role</span>
                      {renderSortIcon('role')}
                    </button>
                  </th>
                  <th className="py-3 px-4 hidden md:table-cell">
                    <button
                      type="button"
                      onClick={() => handleSort('owner')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Owner</span>
                      {renderSortIcon('owner')}
                    </button>
                  </th>
                  <th className="py-3 px-4 hidden lg:table-cell">
                    <button
                      type="button"
                      onClick={() => handleSort('createdAt')}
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
                {paginatedWorkspaces.map((ws) => (
                  <tr
                    key={ws.id}
                    onClick={() => navigate(`/workspaces/${ws.id}`)}
                    className="group hover:bg-slate-50/80 transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 pl-3.5 pr-3 sm:pl-5 sm:pr-4 max-w-[200px] sm:max-w-md">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                          <Building2 className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <Link
                            to={`/workspaces/${ws.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="text-sm font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors truncate block"
                          >
                            {ws.name}
                          </Link>
                          <p className="text-xs text-slate-400 truncate">
                            {stripMarkdown(ws.description) || 'No description provided.'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 hidden sm:table-cell whitespace-nowrap">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-700">
                        {(ws.currentUserRole || 'MEMBER').replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 hidden md:table-cell whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <UserAvatar name={ws.ownerName} avatarUrl={ws.ownerAvatarUrl} size="sm" />
                        <span className="text-xs font-medium text-slate-700 truncate max-w-[160px]">
                          {ws.ownerName}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 hidden lg:table-cell whitespace-nowrap text-xs text-slate-500">
                      {new Date(ws.createdAt).toLocaleDateString([], {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </td>
                    <td className="py-3.5 pl-4 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        {ws.currentUserRole === 'WORKSPACE_ADMIN' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingWorkspace(ws);
                            }}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 transition-colors cursor-pointer"
                            title="Edit workspace"
                            aria-label={`Edit workspace ${ws.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {currentUser && currentUser.id === ws.ownerId && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteWorkspace(ws);
                            }}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
                            title="Delete workspace"
                            aria-label={`Delete workspace ${ws.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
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

      {/* Create Workspace Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-2.5 sm:p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-4 sm:p-6 shadow-xl border border-slate-200">
            <h3 className="text-lg font-bold text-slate-900">Create New Workspace</h3>
            <p className="mt-1 text-xs text-slate-500">
              Workspaces isolate your projects, tasks, and member permissions.
            </p>

            {error && (
              <div className="mt-4 rounded-lg bg-rose-50 p-3 text-xs text-rose-700 border border-rose-200">
                {error}
              </div>
            )}

            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-700">
                  Workspace Name
                </label>
                <input
                  type="text"
                  required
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

              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Creating...' : 'Create Workspace'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Workspace Modal */}
      <EditWorkspaceModal
        workspace={editingWorkspace}
        canDelete={Boolean(currentUser && editingWorkspace && currentUser.id === editingWorkspace.ownerId)}
        onClose={() => setEditingWorkspace(null)}
        onUpdated={(updated) => {
          setWorkspaces((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
        }}
        onDeleted={(deletedId) => {
          setWorkspaces((prev) => prev.filter((w) => w.id !== deletedId));
        }}
      />
    </div>
  );
};
