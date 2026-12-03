import React from 'react';
import type { ProjectStatus } from '../types';

const STATUS_STYLES: Record<ProjectStatus, string> = {
  PLANNED: 'bg-slate-100 text-slate-700 border-slate-200',
  IN_PROGRESS: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  ON_HOLD: 'bg-amber-50 text-amber-700 border-amber-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ARCHIVED: 'bg-slate-100 text-slate-500 border-slate-200',
};

export const ProjectStatusBadge: React.FC<{ status: ProjectStatus }> = ({ status }) => (
  <span
    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider whitespace-nowrap ${
      STATUS_STYLES[status] || STATUS_STYLES.PLANNED
    }`}
  >
    {status.replace(/_/g, ' ')}
  </span>
);
