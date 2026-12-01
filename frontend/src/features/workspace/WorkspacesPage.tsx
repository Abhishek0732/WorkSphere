import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { workspaceApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { PaginationControls } from '../../components/PaginationControls';
import { EditWorkspaceModal } from './EditWorkspaceModal';
import type { Role, Workspace } from '../../types';
import { Building2, Plus, Users, ArrowRight, Search, X, Pencil } from 'lucide-react';

const PAGE_SIZE = 9;

export const WorkspacesPage: React.FC = () => {
  const { user: currentUser } = useAuth();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<Role | ''>('');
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

  const hasActiveFilters = Boolean(searchQuery || roleFilter);
  const totalElements = filteredWorkspaces.length;
  const totalPages = Math.ceil(totalElements / PAGE_SIZE);
  const safePage = totalPages > 0 ? Math.min(page, totalPages - 1) : 0;
  const paginatedWorkspaces = filteredWorkspaces.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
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

      {/* Search & Role Filter */}
      {workspaces.length > 0 && (
        <div className="rounded-2xl bg-white p-4 shadow-xs border border-slate-200 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Search workspaces by name, description, or owner..."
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

          <div className="flex items-center gap-2.5">
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value as Role | '');
                setPage(0);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs focus:border-indigo-500 focus:outline-hidden cursor-pointer"
            >
              <option value="">All Roles</option>
              <option value="WORKSPACE_ADMIN">Workspace Admin</option>
              <option value="PROJECT_MANAGER">Project Manager</option>
              <option value="TEAM_MEMBER">Team Member</option>
            </select>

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
        </div>
      )}

      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
        </div>
      ) : workspaces.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 p-12 text-center">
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
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-12 text-center">
          <Building2 className="mx-auto h-12 w-12 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-800">No matching workspaces</h3>
          <p className="mt-1 text-sm text-slate-500">
            Try adjusting your search or role filter.
          </p>
        </div>
      ) : (
        <div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {paginatedWorkspaces.map((ws) => (
              <div
                key={ws.id}
                className="flex flex-col justify-between rounded-xl bg-white p-6 shadow-xs border border-slate-200 hover:border-slate-300 transition-all"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                      <Building2 className="h-5 w-5" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-700">
                        {ws.currentUserRole || 'MEMBER'}
                      </span>
                      {ws.currentUserRole === 'WORKSPACE_ADMIN' && (
                        <button
                          type="button"
                          onClick={() => setEditingWorkspace(ws)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 transition-colors cursor-pointer"
                          title="Edit workspace"
                          aria-label={`Edit workspace ${ws.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <h3 className="mt-4 text-base font-bold text-slate-900 line-clamp-1">{ws.name}</h3>
                  <p className="mt-1.5 text-xs text-slate-500 line-clamp-2">
                    {ws.description || 'No description provided.'}
                  </p>
                </div>

                <div className="mt-6 border-t border-slate-100 pt-4 flex items-center justify-between text-xs text-slate-400">
                  <span className="flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    Owner: {ws.ownerName}
                  </span>
                  <Link
                    to={`/workspaces/${ws.id}`}
                    className="flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    <span>Open</span>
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
            itemLabel="workspaces"
          />
        </div>
      )}

      {/* Create Workspace Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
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
                <label className="block text-xs font-semibold uppercase text-slate-700">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What is this workspace for?"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-hidden"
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
