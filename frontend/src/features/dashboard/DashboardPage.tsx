import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { workspaceApi, taskApi } from '../../api/endpoints';
import { DashboardSkeleton } from '../../components/Skeletons';
import type { Task, Workspace } from '../../types';
import { Building2, CheckSquare, Plus, ArrowRight, Clock, ShieldCheck } from 'lucide-react';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [myTasks, setMyTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadDashboardData = async () => {
      try {
        const [wsRes, tasksRes] = await Promise.all([
          workspaceApi.list(0, 5),
          taskApi.myTasks(),
        ]);
        setWorkspaces(wsRes.content);
        setMyTasks(tasksRes.content.slice(0, 5));
      } catch {
        // ignore load errors
      } finally {
        setLoading(false);
      }
    };

    loadDashboardData();
  }, []);

  if (loading) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Welcome Header */}
      <div className="rounded-2xl bg-white p-4 sm:p-6 shadow-xs border border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Welcome back, {user?.name}!
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Here is a snapshot of your workspaces, teams, and pending deliverables.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/workspaces"
            className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>New Workspace</span>
          </Link>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <div className="rounded-xl bg-white p-5 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">My Workspaces</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Building2 className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">{workspaces.length}</p>
          <Link to="/workspaces" className="mt-3 flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700">
            <span>Manage workspaces</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="rounded-xl bg-white p-5 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Assigned Tasks</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <CheckSquare className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">{myTasks.length}</p>
          <Link to="/my-tasks" className="mt-3 flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700">
            <span>View task board</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="rounded-xl bg-white p-5 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">Platform Role</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-xl font-bold text-slate-900">{user?.role}</p>
          <p className="mt-3 text-xs text-slate-500">Account status: {user?.status}</p>
        </div>
      </div>

      {/* Workspaces & Recent Tasks Split */}
      <div className="grid grid-cols-1 gap-5 sm:gap-8 lg:grid-cols-2">
        {/* Workspaces */}
        <div className="rounded-xl bg-white p-4 sm:p-6 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Your Workspaces</h2>
            <Link to="/workspaces" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
              View all
            </Link>
          </div>

          {workspaces.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              No workspaces yet. Create your first workspace to start collaborating.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto app-scroll pr-1">
              {workspaces.map((ws) => (
                <div key={ws.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <Link to={`/workspaces/${ws.id}`} className="font-semibold text-slate-800 hover:text-indigo-600 truncate block">
                      {ws.name}
                    </Link>
                    <p className="text-xs text-slate-400 truncate">
                      Owner: {ws.ownerName} • Role: {ws.currentUserRole}
                    </p>
                  </div>
                  <Link
                    to={`/workspaces/${ws.id}`}
                    className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 shrink-0"
                  >
                    Open
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Assigned Deliverables */}
        <div className="rounded-xl bg-white p-4 sm:p-6 border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Assigned Deliverables</h2>
            <Link to="/my-tasks" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
              View all
            </Link>
          </div>

          {myTasks.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              No tasks currently assigned to you.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto app-scroll pr-1">
              {myTasks.map((t) => (
                <div key={t.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/projects/${t.projectId}/tasks/${t.id}`}
                      className="font-medium text-slate-800 hover:text-indigo-600 truncate block"
                    >
                      {t.title}
                    </Link>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400 mt-0.5">
                      <span className="font-semibold uppercase tracking-wider text-indigo-600">{t.status}</span>
                      <span>•</span>
                      <span>Priority: {t.priority}</span>
                      {t.dueDate && (
                        <>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {new Date(t.dueDate).toLocaleDateString()}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
