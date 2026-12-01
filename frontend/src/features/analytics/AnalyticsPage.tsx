import React, { useEffect, useState } from 'react';
import { workspaceApi, projectApi, analyticsApi } from '../../api/endpoints';
import type { Project, ProjectAnalytics, Workspace, WorkspaceAnalytics } from '../../types';
import { Building2, FolderKanban } from 'lucide-react';

export const AnalyticsPage: React.FC = () => {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>('');
  const [workspaceAnalytics, setWorkspaceAnalytics] = useState<WorkspaceAnalytics | null>(null);

  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [projectAnalytics, setProjectAnalytics] = useState<ProjectAnalytics | null>(null);

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      try {
        setLoading(true);
        const wsRes = await workspaceApi.list(0, 50);
        setWorkspaces(wsRes.content);
        if (wsRes.content.length > 0) {
          setSelectedWorkspaceId(wsRes.content[0].id);
        }
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    };
    init();
  }, []);

  useEffect(() => {
    if (!selectedWorkspaceId) return;
    const loadWsData = async () => {
      try {
        const [ana, projRes] = await Promise.all([
          analyticsApi.getWorkspaceAnalytics(selectedWorkspaceId).catch(() => null),
          projectApi.list(selectedWorkspaceId, 0, 50).catch(() => ({ content: [] })),
        ]);
        setWorkspaceAnalytics(ana);
        setProjects(projRes.content);
        if (projRes.content.length > 0) {
          setSelectedProjectId(projRes.content[0].id);
        } else {
          setSelectedProjectId('');
          setProjectAnalytics(null);
        }
      } catch {
        // ignore
      }
    };
    loadWsData();
  }, [selectedWorkspaceId]);

  useEffect(() => {
    if (!selectedProjectId) return;
    analyticsApi.getProjectAnalytics(selectedProjectId)
      .then(setProjectAnalytics)
      .catch(() => setProjectAnalytics(null));
  }, [selectedProjectId]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Analytics</h1>
          <p className="mt-1 text-sm text-slate-500">
            Real-time project velocity, task completion rates, and team health.
          </p>
        </div>

        {/* Workspace Selector */}
        {workspaces.length > 0 && (
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-slate-400" />
            <select
              value={selectedWorkspaceId}
              onChange={(e) => setSelectedWorkspaceId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 shadow-2xs focus:outline-hidden cursor-pointer"
            >
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {workspaceAnalytics ? (
        <div className="space-y-6">
          {/* Top Metric Cards */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl bg-white p-5 border border-slate-200 shadow-xs">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Tasks</span>
              <p className="mt-2 text-3xl font-bold text-slate-900">{workspaceAnalytics.totalTasks}</p>
            </div>

            <div className="rounded-xl bg-white p-5 border border-slate-200 shadow-xs">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Completed</span>
              <p className="mt-2 text-3xl font-bold text-emerald-600">{workspaceAnalytics.completedTasks}</p>
            </div>

            <div className="rounded-xl bg-white p-5 border border-slate-200 shadow-xs">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Completion Rate</span>
              <p className="mt-2 text-3xl font-bold text-indigo-600">{workspaceAnalytics.completionRate}%</p>
            </div>

            <div className="rounded-xl bg-white p-5 border border-slate-200 shadow-xs">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Overdue Tasks</span>
              <p className="mt-2 text-3xl font-bold text-rose-600">{workspaceAnalytics.overdueTasks}</p>
            </div>
          </div>

          {/* Status Breakdown Bar */}
          <div className="rounded-2xl bg-white p-6 shadow-xs border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Task Status Distribution</h3>

            <div className="space-y-3">
              {Object.entries(workspaceAnalytics.tasksByStatus).map(([status, count]) => {
                const pct = workspaceAnalytics.totalTasks > 0
                  ? Math.round((count / workspaceAnalytics.totalTasks) * 100)
                  : 0;

                return (
                  <div key={status} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">{status}</span>
                      <span className="text-slate-500">
                        {count} tasks ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full bg-indigo-600 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Project-specific Analytics */}
          {projects.length > 0 && (
            <div className="rounded-2xl bg-white p-6 shadow-xs border border-slate-200 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <h3 className="text-base font-bold text-slate-900">Project Performance Drilldown</h3>
                <div className="flex items-center gap-2">
                  <FolderKanban className="h-4 w-4 text-slate-400" />
                  <select
                    value={selectedProjectId}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-2xs focus:outline-hidden cursor-pointer"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {projectAnalytics && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-xl bg-slate-50 p-4 border border-slate-200/60">
                    <span className="text-xs text-slate-500">Project Deliverables</span>
                    <p className="mt-1 text-2xl font-bold text-slate-900">{projectAnalytics.totalTasks}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4 border border-slate-200/60">
                    <span className="text-xs text-slate-500">Project Completion</span>
                    <p className="mt-1 text-2xl font-bold text-indigo-600">{projectAnalytics.completionRate}%</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4 border border-slate-200/60">
                    <span className="text-xs text-slate-500">Team Assignees</span>
                    <p className="mt-1 text-2xl font-bold text-slate-900">{projectAnalytics.totalMembers}</p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 p-12 text-center text-sm text-slate-500">
          No analytics data available for this workspace yet.
        </div>
      )}
    </div>
  );
};
