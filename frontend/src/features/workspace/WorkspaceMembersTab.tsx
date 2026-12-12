import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { InlinePagination } from '../../components/PaginationControls';
import { CustomSelect } from '../../components/TaskDetailControls';
import { UserAvatar } from '../../components/UserAvatar';
import type { Role, User, WorkspaceMember } from '../../types';

export type MemberSortKey = 'name' | 'role' | 'joinedAt';

interface WorkspaceMembersTabProps {
  members: WorkspaceMember[];
  paginatedMembers: WorkspaceMember[];
  workspaceOwnerId: string;
  currentUser: User | null;
  isAdmin: boolean;
  memberSearch: string;
  onMemberSearchChange: (val: string) => void;
  memberRoleFilter: Role | '';
  onMemberRoleFilterChange: (val: Role | '') => void;
  memberPage: number;
  memberTotalPages: number;
  memberTotalElements: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  memberSortBy: MemberSortKey;
  memberSortDir: 'asc' | 'desc';
  onSort: (key: MemberSortKey) => void;
  onResetFilters: () => void;
  onRoleChange: (userId: string, role: Role) => void;
  onRemoveMember: (userId: string) => void;
}

export const WorkspaceMembersTab: React.FC<WorkspaceMembersTabProps> = ({
  paginatedMembers,
  workspaceOwnerId,
  currentUser,
  isAdmin,
  memberSearch,
  onMemberSearchChange,
  memberRoleFilter,
  onMemberRoleFilterChange,
  memberPage,
  memberTotalPages,
  memberTotalElements,
  pageSize,
  onPageChange,
  memberSortBy,
  memberSortDir,
  onSort,
  onResetFilters,
  onRoleChange,
  onRemoveMember,
}) => {
  const renderSortIcon = (key: MemberSortKey) => {
    if (memberSortBy !== key) return <ArrowUpDown className="h-3 w-3 text-slate-300" />;
    return memberSortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-indigo-600" />
    ) : (
      <ArrowDown className="h-3 w-3 text-indigo-600" />
    );
  };

  const hasFilters = Boolean(memberSearch || memberRoleFilter);

  return (
    <div className="flex flex-col gap-4 lg:flex-1 lg:min-h-0">
      <div className="shrink-0 rounded-2xl bg-white px-4 py-3 shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
          <div className="relative w-full sm:w-64 lg:w-72">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={memberSearch}
              onChange={(e) => onMemberSearchChange(e.target.value)}
              placeholder="Search members..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
            />
            {memberSearch && (
              <button
                type="button"
                onClick={() => onMemberSearchChange('')}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <CustomSelect<Role | ''>
            value={memberRoleFilter}
            onChange={onMemberRoleFilterChange}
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
          page={memberPage}
          totalPages={memberTotalPages}
          totalElements={memberTotalElements}
          pageSize={pageSize}
          onPageChange={onPageChange}
        />
      </div>

      {paginatedMembers.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-12 text-center">
          <Users className="mx-auto h-12 w-12 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-800">No matching members</h3>
          <p className="mt-1 text-sm text-slate-500">
            Try adjusting your search or role filter.
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={onResetFilters}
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
                      onClick={() => onSort('name')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Member</span>
                      {renderSortIcon('name')}
                    </button>
                  </th>
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => onSort('role')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Role</span>
                      {renderSortIcon('role')}
                    </button>
                  </th>
                  <th className="py-3 px-4 hidden md:table-cell">
                    <button
                      type="button"
                      onClick={() => onSort('joinedAt')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Joined</span>
                      {renderSortIcon('joinedAt')}
                    </button>
                  </th>
                  {isAdmin && <th className="py-3 pl-4 pr-5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedMembers.map((m) => {
                  const isOwner = m.userId === workspaceOwnerId;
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
                            onChange={(nextRole) => onRoleChange(m.userId, nextRole)}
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
                              onClick={() => onRemoveMember(m.userId)}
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
  );
};
