import React from 'react';

export const Shimmer: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div aria-hidden="true" className={`shimmer rounded-md ${className}`} />
);

export const ProjectCardGridSkeleton: React.FC<{ count?: number; showWorkspace?: boolean }> = ({
  count = 6,
  showWorkspace = true,
}) => (
  <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="flex flex-col justify-between rounded-xl bg-white p-6 shadow-xs border border-slate-200"
      >
        <div>
          <div className="flex items-center justify-between gap-2">
            {showWorkspace ? (
              <Shimmer className="h-4 w-28" />
            ) : (
              <Shimmer className="h-5 w-20 rounded-full" />
            )}
            <div className="flex items-center gap-1.5">
              {showWorkspace && <Shimmer className="h-5 w-20 rounded-full" />}
              <Shimmer className="h-6 w-6 rounded-lg" />
            </div>
          </div>
          <Shimmer className="mt-3 h-5 w-3/4" />
          <div className="mt-2 space-y-1.5">
            <Shimmer className="h-3 w-full" />
            <Shimmer className="h-3 w-4/5" />
          </div>
          <Shimmer className="mt-3 h-3 w-28" />
        </div>
        <div className="mt-6 border-t border-slate-100 pt-4 flex items-center justify-between">
          <Shimmer className="h-3.5 w-24" />
          <Shimmer className="h-4 w-24" />
        </div>
      </div>
    ))}
  </div>
);

export const DashboardSkeleton: React.FC = () => (
  <div className="space-y-8">
    {/* Welcome Header */}
    <div className="rounded-2xl bg-white p-6 shadow-xs border border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
      <div className="space-y-2 flex-1">
        <Shimmer className="h-7 w-64" />
        <Shimmer className="h-4 w-96 max-w-full" />
      </div>
      <Shimmer className="h-10 w-36 rounded-lg shrink-0" />
    </div>

    {/* Metrics Row */}
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
      {Array.from({ length: 3 }).map((_, idx) => (
        <div key={idx} className="rounded-xl bg-white p-5 border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <Shimmer className="h-4 w-28" />
            <Shimmer className="h-8 w-8 rounded-lg" />
          </div>
          <Shimmer className="h-8 w-16" />
          <Shimmer className="h-3.5 w-32" />
        </div>
      ))}
    </div>

    {/* Workspaces & Assigned Deliverables */}
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
      {Array.from({ length: 2 }).map((_, colIdx) => (
        <div key={colIdx} className="rounded-xl bg-white p-6 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <Shimmer className="h-5 w-36" />
            <Shimmer className="h-3.5 w-14" />
          </div>
          <div className="divide-y divide-slate-100">
            {Array.from({ length: 4 }).map((__, rowIdx) => (
              <div key={rowIdx} className="py-3 flex items-center justify-between gap-3">
                <div className="space-y-1.5 flex-1">
                  <Shimmer className="h-4 w-44" />
                  <Shimmer className="h-3 w-56 max-w-full" />
                </div>
                {colIdx === 0 && <Shimmer className="h-7 w-14 rounded-md shrink-0" />}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  </div>
);

const DirectoryTableSkeleton: React.FC<{ rows?: number; cols?: number }> = ({
  rows = 8,
  cols = 5,
}) => (
  <div className="overflow-hidden rounded-2xl bg-white shadow-xs border border-slate-200">
    <div className="hidden sm:grid grid-cols-12 gap-4 border-b border-slate-200 bg-slate-50/70 px-5 py-3">
      <Shimmer className="col-span-5 h-3.5 w-24" />
      <Shimmer className="col-span-2 h-3.5 w-16" />
      <Shimmer className="col-span-2 h-3.5 w-20" />
      {cols >= 5 && <Shimmer className="col-span-2 h-3.5 w-16" />}
      <Shimmer className="col-span-1 h-3.5 w-10 ml-auto" />
    </div>
    <div className="divide-y divide-slate-100">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="grid grid-cols-12 gap-4 items-center px-5 py-3.5">
          <div className="col-span-8 sm:col-span-5 flex items-center gap-3">
            <Shimmer className="h-8 w-8 rounded-lg shrink-0" />
            <div className="space-y-1.5 flex-1">
              <Shimmer className="h-4 w-44 max-w-full" />
              <Shimmer className="h-3 w-64 max-w-full" />
            </div>
          </div>
          <div className="hidden sm:block col-span-2">
            <Shimmer className="h-5 w-20 rounded-md" />
          </div>
          <div className="hidden sm:flex col-span-2 items-center gap-2">
            <Shimmer className="h-6 w-6 rounded-full shrink-0" />
            <Shimmer className="h-3.5 w-24" />
          </div>
          {cols >= 5 && (
            <div className="hidden sm:block col-span-2">
              <Shimmer className="h-3.5 w-20" />
            </div>
          )}
          <div className="col-span-4 sm:col-span-1 flex justify-end">
            <Shimmer className="h-6 w-6 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const WorkspacesGridSkeleton: React.FC = () => <DirectoryTableSkeleton rows={8} cols={5} />;

export const WorkspaceDetailsSkeleton: React.FC = () => (
  <div className="space-y-6">
    {/* Workspace Header Card */}
    <div className="rounded-2xl bg-white p-6 shadow-xs border border-slate-200">
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
        <div className="space-y-2 flex-1">
          <div className="flex items-center gap-3">
            <Shimmer className="h-7 w-52" />
            <Shimmer className="h-5 w-28 rounded-full" />
          </div>
          <Shimmer className="h-4 w-80 max-w-full" />
          <Shimmer className="h-3 w-36" />
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <Shimmer className="h-9 w-28 rounded-lg" />
          <Shimmer className="h-9 w-28 rounded-lg" />
          <Shimmer className="h-9 w-28 rounded-lg" />
        </div>
      </div>
      <div className="mt-6 flex gap-6 border-b border-slate-200 pb-3">
        <Shimmer className="h-4 w-24" />
        <Shimmer className="h-4 w-28" />
        <Shimmer className="h-4 w-24" />
        <Shimmer className="h-4 w-20" />
      </div>
    </div>

    {/* Compact Filter & Inline Pagination Bar */}
    <div className="rounded-2xl bg-white px-4 py-3 shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <Shimmer className="h-8 w-64 rounded-lg" />
        <Shimmer className="h-8 w-32 rounded-lg" />
        <Shimmer className="h-8 w-36 rounded-lg" />
      </div>
      <Shimmer className="h-8 w-36 rounded-lg" />
    </div>

    <DirectoryTableSkeleton rows={7} cols={5} />
  </div>
);

export const ProjectsPageSkeleton: React.FC = () => (
  <div className="space-y-6">
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <Shimmer className="h-7 w-28" />
        <Shimmer className="h-5 w-20 rounded-full" />
      </div>
      <Shimmer className="h-4 w-64" />
    </div>

    <div className="rounded-2xl bg-white px-4 py-3 shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <Shimmer className="h-9 w-60 rounded-lg" />
        <Shimmer className="h-9 w-36 rounded-lg" />
        <Shimmer className="h-9 w-28 rounded-lg" />
        <Shimmer className="h-9 w-28 rounded-lg" />
      </div>
      <Shimmer className="h-8 w-36 rounded-lg" />
    </div>

    <DirectoryTableSkeleton rows={8} cols={5} />
  </div>
);

export const ProjectBoardSkeleton: React.FC = () => (
  <div className="flex flex-col gap-3 lg:-my-4 lg:h-[calc(100vh-6rem)]">
    {/* Compact Unified Toolbar Skeleton */}
    <div className="shrink-0 rounded-xl bg-white px-4 py-3 shadow-xs border border-slate-200 space-y-2.5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
        <div className="space-y-1.5 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Shimmer className="h-5 w-24 rounded-md" />
            <Shimmer className="h-6 w-48" />
            <Shimmer className="h-5 w-20 rounded-full" />
            <Shimmer className="h-5 w-24 rounded-md" />
          </div>
          <Shimmer className="h-3.5 w-80 max-w-full" />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Shimmer className="h-8 w-24 rounded-lg" />
          <Shimmer className="h-8 w-24 rounded-lg" />
        </div>
      </div>
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 border-t border-slate-100 pt-2">
        <Shimmer className="h-8 flex-1 rounded-lg" />
        <div className="flex items-center gap-2">
          <Shimmer className="h-8 w-28 rounded-lg" />
          <Shimmer className="h-8 w-32 rounded-lg" />
          <Shimmer className="h-6 w-16 rounded-md" />
        </div>
      </div>
    </div>

    {/* Kanban Stage Columns */}
    <div className="flex gap-4 overflow-x-auto pb-2 lg:flex-1 lg:min-h-0 items-stretch">
      {Array.from({ length: 4 }).map((_, colIdx) => (
        <div
          key={colIdx}
          className="w-76 shrink-0 flex flex-col rounded-xl bg-slate-100/80 p-3 min-h-[320px] lg:min-h-0 lg:h-full"
        >
          <div className="flex items-center justify-between pb-2.5">
            <div className="flex items-center gap-2">
              <Shimmer className="h-4 w-24" />
              <Shimmer className="h-5 w-6 rounded-full" />
            </div>
            <Shimmer className="h-4 w-12" />
          </div>

          <div className="space-y-2 flex-1">
            {Array.from({ length: 4 }).map((__, cardIdx) => (
              <div key={cardIdx} className="rounded-xl bg-white p-3 shadow-xs border border-slate-200/80">
                <div className="flex items-center justify-between gap-2">
                  <Shimmer className="h-4 w-14 rounded-md" />
                  <Shimmer className="h-5 w-20 rounded" />
                </div>
                <div className="mt-2 space-y-1.5">
                  <Shimmer className="h-4 w-11/12" />
                  <Shimmer className="h-4 w-2/3" />
                </div>
                <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2">
                  <Shimmer className="h-3 w-16" />
                  <Shimmer className="h-6 w-6 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const MyTasksTableSkeleton: React.FC = () => (
  <div className="overflow-hidden rounded-2xl bg-white shadow-xs border border-slate-200">
    <div className="hidden lg:grid lg:grid-cols-12 gap-4 border-b border-slate-200 bg-slate-50/70 px-5 py-3">
      <Shimmer className="col-span-5 h-3.5 w-16" />
      <Shimmer className="col-span-2 h-3.5 w-16" />
      <Shimmer className="col-span-1 h-3.5 w-12" />
      <Shimmer className="col-span-2 h-3.5 w-16" />
      <Shimmer className="col-span-2 h-3.5 w-20 ml-auto" />
    </div>
    <div className="divide-y divide-slate-100">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div
          key={idx}
          className="grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 items-center px-5 py-4"
        >
          <div className="lg:col-span-5 space-y-1.5">
            <Shimmer className="h-4 w-3/4" />
            <Shimmer className="h-3 w-full" />
            <Shimmer className="h-3 w-32" />
          </div>
          <div className="lg:col-span-2">
            <Shimmer className="h-6 w-28 rounded-lg" />
          </div>
          <div className="lg:col-span-1">
            <Shimmer className="h-5 w-14 rounded-md" />
          </div>
          <div className="lg:col-span-2">
            <Shimmer className="h-4 w-24" />
          </div>
          <div className="lg:col-span-2 flex justify-end">
            <Shimmer className="h-7 w-24 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const NotificationsPageSkeleton: React.FC = () => (
  <div className="space-y-6 max-w-4xl">
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div className="space-y-2">
        <Shimmer className="h-7 w-40" />
        <Shimmer className="h-4 w-72" />
      </div>
      <div className="flex items-center gap-2.5">
        <Shimmer className="h-8 w-28 rounded-lg" />
        <Shimmer className="h-8 w-24 rounded-lg" />
      </div>
    </div>

    <div className="rounded-2xl bg-white shadow-xs border border-slate-200 divide-y divide-slate-100">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div key={idx} className="p-4 flex items-start justify-between gap-4">
          <div className="space-y-2 flex-1">
            <div className="flex items-center gap-2">
              <Shimmer className="h-2 w-2 rounded-full" />
              <Shimmer className="h-4 w-64 max-w-full" />
              <Shimmer className="h-4 w-20 rounded-md" />
            </div>
            <Shimmer className="h-3.5 w-4/5" />
            <div className="flex items-center gap-3 pt-0.5">
              <Shimmer className="h-3 w-32" />
              <Shimmer className="h-3 w-16" />
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Shimmer className="h-7 w-7 rounded-lg" />
            <Shimmer className="h-7 w-7 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const NotificationDropdownSkeleton: React.FC = () => (
  <div className="divide-y divide-slate-100">
    {Array.from({ length: 4 }).map((_, idx) => (
      <div key={idx} className="px-4 py-3 space-y-1.5">
        <div className="flex items-center gap-2">
          <Shimmer className="h-2 w-2 rounded-full shrink-0" />
          <Shimmer className="h-3.5 w-4/5" />
        </div>
        <Shimmer className="h-3 w-full" />
        <Shimmer className="h-2.5 w-28" />
      </div>
    ))}
  </div>
);

export const AnalyticsSkeleton: React.FC = () => (
  <div className="space-y-8">
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div className="space-y-2">
        <Shimmer className="h-7 w-32" />
        <Shimmer className="h-4 w-80 max-w-full" />
      </div>
      <Shimmer className="h-10 w-48 rounded-lg" />
    </div>

    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx} className="rounded-xl bg-white p-5 border border-slate-200 shadow-xs space-y-3">
          <Shimmer className="h-3.5 w-28" />
          <Shimmer className="h-8 w-20" />
        </div>
      ))}
    </div>

    <div className="rounded-2xl bg-white p-6 shadow-xs border border-slate-200 space-y-4">
      <Shimmer className="h-5 w-48" />
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="space-y-1.5">
            <div className="flex justify-between">
              <Shimmer className="h-3.5 w-28" />
              <Shimmer className="h-3.5 w-20" />
            </div>
            <Shimmer className="h-2 w-full rounded-full" />
          </div>
        ))}
      </div>
    </div>

    <div className="rounded-2xl bg-white p-6 shadow-xs border border-slate-200 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Shimmer className="h-5 w-52" />
        <Shimmer className="h-8 w-44 rounded-lg" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="rounded-xl bg-slate-50 p-4 border border-slate-200/60 space-y-2">
            <Shimmer className="h-3.5 w-28" />
            <Shimmer className="h-7 w-16" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

export const InvitationsSkeleton: React.FC = () => (
  <div className="space-y-6">
    <div className="space-y-2">
      <Shimmer className="h-7 w-40" />
      <Shimmer className="h-4 w-80 max-w-full" />
    </div>
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-xl bg-white p-5 shadow-xs border border-slate-200 flex flex-col justify-between space-y-4"
        >
          <div className="space-y-2">
            <Shimmer className="h-4 w-40" />
            <Shimmer className="h-3.5 w-64 max-w-full" />
            <Shimmer className="h-3 w-36" />
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <Shimmer className="h-8 w-20 rounded-lg" />
            <Shimmer className="h-8 w-20 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const ProfileSkeleton: React.FC = () => (
  <div className="space-y-6 max-w-4xl">
    <div className="space-y-2">
      <Shimmer className="h-7 w-32" />
      <Shimmer className="h-4 w-80 max-w-full" />
    </div>

    <div className="rounded-2xl bg-white p-6 shadow-xs border border-slate-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Shimmer className="h-16 w-16 rounded-2xl shrink-0" />
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Shimmer className="h-6 w-40" />
              <Shimmer className="h-5 w-24 rounded-full" />
              <Shimmer className="h-5 w-16 rounded-full" />
            </div>
            <Shimmer className="h-4 w-52" />
            <Shimmer className="h-3.5 w-44" />
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <Shimmer className="h-16 w-28 rounded-xl" />
          <Shimmer className="h-16 w-28 rounded-xl" />
        </div>
      </div>
    </div>

    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      {Array.from({ length: 2 }).map((_, idx) => (
        <div key={idx} className="rounded-2xl bg-white p-6 shadow-xs border border-slate-200 space-y-4">
          <Shimmer className="h-5 w-40" />
          {Array.from({ length: 3 }).map((__, fieldIdx) => (
            <div key={fieldIdx} className="space-y-1.5">
              <Shimmer className="h-3 w-28" />
              <Shimmer className="h-10 w-full rounded-lg" />
            </div>
          ))}
          <div className="pt-2 flex justify-end">
            <Shimmer className="h-9 w-32 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const AppShellSkeleton: React.FC = () => (
  <div className="min-h-screen flex flex-col bg-slate-50">
    {/* Navbar Skeleton */}
    <div className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-slate-200 bg-white px-6 shadow-xs">
      <div className="flex items-center gap-2">
        <Shimmer className="h-9 w-9 rounded-lg" />
        <Shimmer className="h-6 w-28" />
      </div>
      <div className="flex items-center gap-4">
        <Shimmer className="h-8 w-8 rounded-lg" />
        <Shimmer className="h-8 w-8 rounded-full" />
      </div>
    </div>

    <div className="flex flex-1">
      {/* Sidebar Skeleton */}
      <aside className="hidden md:flex h-[calc(100vh-4rem)] w-64 shrink-0 flex-col justify-between border-r border-slate-200 bg-white p-4">
        <div className="space-y-2">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="flex items-center gap-3 px-3.5 py-2.5">
              <Shimmer className="h-4 w-4 rounded" />
              <Shimmer className="h-4 w-28" />
            </div>
          ))}
        </div>
        <Shimmer className="h-14 w-full rounded-xl" />
      </aside>

      <main className="flex-1 min-w-0 p-8 max-w-7xl">
        <DashboardSkeleton />
      </main>
    </div>
  </div>
);
