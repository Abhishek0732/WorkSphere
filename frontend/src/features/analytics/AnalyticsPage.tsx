import React, { useEffect, useState } from 'react';
import { workspaceApi, projectApi, analyticsApi } from '../../api/endpoints';
import { AnalyticsSkeleton } from '../../components/Skeletons';
import { CustomSelect } from '../../components/TaskDetailControls';
import type { Project, ProjectAnalytics, TaskPriority, Workspace, WorkspaceAnalytics } from '../../types';
import { Building2, Download, FolderKanban, Users } from 'lucide-react';

const PRIORITY_COLORS: Record<TaskPriority, string> = {
  URGENT: '#e11d48',
  HIGH: '#f59e0b',
  MEDIUM: '#3b82f6',
  LOW: '#94a3b8',
};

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

  const selectedWorkspace = workspaces.find((w) => w.id === selectedWorkspaceId);
  const selectedProject = projects.find((p) => p.id === selectedProjectId);

  const handleExportCsv = () => {
    if (!workspaceAnalytics) return;
    const rows: Array<Array<string | number>> = [
      ['Scope', 'Metric', 'Value'],
      ['Workspace', 'Workspace Name', selectedWorkspace?.name || selectedWorkspaceId],
      ['Workspace', 'Total Projects', workspaceAnalytics.totalProjects],
      ['Workspace', 'Total Members', workspaceAnalytics.totalMembers],
      ['Workspace', 'Total Tasks', workspaceAnalytics.totalTasks],
      ['Workspace', 'Completed Tasks', workspaceAnalytics.completedTasks],
      ['Workspace', 'Overdue Tasks', workspaceAnalytics.overdueTasks],
      ['Workspace', 'Completion Rate (%)', workspaceAnalytics.completionRate],
    ];
    Object.entries(workspaceAnalytics.tasksByStatus).forEach(([stage, count]) => {
      rows.push(['Workspace Stage', stage, count]);
    });
    if (projectAnalytics) {
      rows.push(['Project', 'Project Name', selectedProject?.name || selectedProjectId]);
      rows.push(['Project', 'Total Tasks', projectAnalytics.totalTasks]);
      rows.push(['Project', 'Completed Tasks', projectAnalytics.completedTasks]);
      rows.push(['Project', 'Overdue Tasks', projectAnalytics.overdueTasks]);
      rows.push(['Project', 'Completion Rate (%)', projectAnalytics.completionRate]);
      Object.entries(projectAnalytics.tasksByPriority).forEach(([prio, count]) => {
        rows.push(['Project Priority', prio, count]);
      });
      if (projectAnalytics.tasksByAssignee) {
        Object.entries(projectAnalytics.tasksByAssignee).forEach(([member, count]) => {
          rows.push(['Project Assignee Workload', member, count]);
        });
      }
    }

    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `worksphere-analytics-${(selectedWorkspace?.name || 'report').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return <AnalyticsSkeleton />;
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

        {/* Workspace Selector & CSV Export */}
        {workspaces.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            {workspaceAnalytics && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </button>
            )}
            <Building2 className="h-4 w-4 text-slate-400 shrink-0" />
            <CustomSelect
              value={selectedWorkspaceId}
              onChange={(val) => setSelectedWorkspaceId(val)}
              options={workspaces.map((w) => ({ value: w.id, label: w.name }))}
              align="right"
              minMenuWidth={220}
              triggerClassName="px-3 py-2 text-sm font-semibold max-w-[240px]"
            />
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
          <div className="rounded-2xl bg-white p-4 sm:p-6 shadow-xs border border-slate-200 space-y-4">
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
            <div className="rounded-2xl bg-white p-4 sm:p-6 shadow-xs border border-slate-200 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <h3 className="text-base font-bold text-slate-900">Project Performance Drilldown</h3>
                <div className="flex items-center gap-2 min-w-0">
                  <FolderKanban className="h-4 w-4 text-slate-400 shrink-0" />
                  <CustomSelect
                    value={selectedProjectId}
                    onChange={(val) => setSelectedProjectId(val)}
                    options={projects.map((p) => ({ value: p.id, label: p.name }))}
                    align="right"
                    minMenuWidth={220}
                    triggerClassName="px-3 py-1.5 text-xs font-semibold w-full sm:w-auto max-w-full sm:max-w-[240px]"
                  />
                </div>
              </div>

              {projectAnalytics && (
                <div className="space-y-6">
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

                  {/* SVG Priority Donut & Member Workload Charts */}
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 pt-2">
                    {/* Priority Donut SVG Chart */}
                    <div className="rounded-xl border border-slate-200/70 p-4">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-4">
                        Tasks by Priority
                      </h4>
                      {(() => {
                        const entries = (['URGENT', 'HIGH', 'MEDIUM', 'LOW'] as TaskPriority[]).map((prio) => ({
                          prio,
                          count: projectAnalytics.tasksByPriority?.[prio] ?? 0,
                        }));
                        const total = entries.reduce((acc, e) => acc + e.count, 0);
                        const circumference = 2 * Math.PI * 38;
                        let offset = 0;

                        return (
                          <div className="flex flex-col sm:flex-row items-center gap-6">
                            <div className="relative h-28 w-28 shrink-0">
                              <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                                <circle cx="50" cy="50" r="38" fill="none" className="stroke-slate-200" strokeWidth="14" />
                                {total > 0 &&
                                  entries.map((item) => {
                                    if (item.count === 0) return null;
                                    const dash = (item.count / total) * circumference;
                                    const segment = (
                                      <circle
                                        key={item.prio}
                                        cx="50"
                                        cy="50"
                                        r="38"
                                        fill="none"
                                        stroke={PRIORITY_COLORS[item.prio]}
                                        strokeWidth="14"
                                        strokeDasharray={`${dash} ${circumference - dash}`}
                                        strokeDashoffset={-offset}
                                      />
                                    );
                                    offset += dash;
                                    return segment;
                                  })}
                              </svg>
                              <div className="absolute inset-0 flex flex-col items-center justify-center">
                                <span className="text-lg font-bold text-slate-900">{total}</span>
                                <span className="text-[10px] text-slate-400">Tasks</span>
                              </div>
                            </div>

                            <div className="flex-1 w-full space-y-2">
                              {entries.map((item) => {
                                const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
                                return (
                                  <div key={item.prio} className="flex items-center justify-between text-xs">
                                    <div className="flex items-center gap-2">
                                      <span
                                        className="h-2.5 w-2.5 rounded-full shrink-0"
                                        style={{ backgroundColor: PRIORITY_COLORS[item.prio] }}
                                      />
                                      <span className="font-medium text-slate-700">{item.prio}</span>
                                    </div>
                                    <span className="font-semibold text-slate-600">
                                      {item.count} ({pct}%)
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Assignee Workload Bar Chart */}
                    <div className="rounded-xl border border-slate-200/70 p-4">
                      <div className="flex items-center gap-1.5 mb-4">
                        <Users className="h-3.5 w-3.5 text-slate-400" />
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Assignee Workload
                        </h4>
                      </div>
                      {(() => {
                        const entries = Object.entries(projectAnalytics.tasksByAssignee || {}).sort(
                          (a, b) => b[1] - a[1]
                        );
                        if (entries.length === 0) {
                          return <p className="text-xs text-slate-400 py-6">No workload data yet.</p>;
                        }
                        const maxCount = Math.max(...entries.map(([, c]) => c), 1);
                        return (
                          <div className="space-y-3">
                            {entries.slice(0, 7).map(([name, count]) => (
                              <div key={name}>
                                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                                  <span className="truncate">{name}</span>
                                  <span>{count} tasks</span>
                                </div>
                                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-indigo-500 transition-all"
                                    style={{ width: `${Math.round((count / maxCount) * 100)}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 p-6 sm:p-12 text-center text-sm text-slate-500">
          No analytics data available for this workspace yet.
        </div>
      )}
    </div>
  );
};
