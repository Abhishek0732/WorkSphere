import React from 'react';
import type { WorkspaceAnalytics } from '../../types';

export const WorkspaceAnalyticsTab: React.FC<{ analytics: WorkspaceAnalytics }> = ({ analytics }) => (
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
);
