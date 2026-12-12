import React from 'react';
import { UserAvatar } from '../../components/UserAvatar';
import type { ActivityLogItem } from '../../types';

interface WorkspaceActivityTabProps {
  activities: ActivityLogItem[];
  loading: boolean;
  onRefresh: () => void;
}

export const WorkspaceActivityTab: React.FC<WorkspaceActivityTabProps> = ({
  activities,
  loading,
  onRefresh,
}) => {
  return (
    <div className="flex flex-col lg:flex-1 lg:min-h-0 overflow-hidden rounded-2xl bg-white p-5 sm:p-6 shadow-xs border border-slate-200 gap-4">
      <div className="shrink-0 flex items-center justify-between">
        <h3 className="text-sm font-bold text-slate-900">Recent Workspace Activity</h3>
        <button
          type="button"
          onClick={onRefresh}
          className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
        >
          Refresh
        </button>
      </div>

      {loading ? (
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
  );
};
