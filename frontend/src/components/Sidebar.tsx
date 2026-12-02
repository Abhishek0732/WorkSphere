import React, { useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  FolderKanban,
  CheckSquare2,
  Mail,
  BarChart3,
  Bell,
  User as UserIcon,
  ChevronLeft,
  ChevronRight,
  Layers,
} from 'lucide-react';

const SIDEBAR_STORAGE_KEY = 'worksphere_sidebar_collapsed';

const navItems = [
  { name: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { name: 'Workspaces', to: '/workspaces', icon: Building2 },
  { name: 'Projects', to: '/projects', icon: FolderKanban },
  { name: 'My Tasks', to: '/my-tasks', icon: CheckSquare2 },
  { name: 'Invitations', to: '/invitations', icon: Mail },
  { name: 'Analytics', to: '/analytics', icon: BarChart3 },
  { name: 'Notifications', to: '/notifications', icon: Bell },
  { name: 'Profile', to: '/profile', icon: UserIcon },
];

export const Sidebar: React.FC = () => {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(isCollapsed));
    } catch {
      // ignore storage errors
    }
  }, [isCollapsed]);

  return (
    <aside
      className={`sticky top-16 h-[calc(100vh-4rem)] shrink-0 border-r border-slate-200 bg-white flex flex-col justify-between transition-all duration-200 ease-in-out relative z-20 ${
        isCollapsed ? 'w-[72px] px-3 py-4' : 'w-64 p-4'
      }`}
    >
      {/* Edge Collapse / Expand Toggle Button */}
      <button
        type="button"
        onClick={() => setIsCollapsed((prev) => !prev)}
        aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        className="absolute -right-3 top-6 z-30 flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-xs hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600 transition-colors cursor-pointer"
      >
        {isCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
      </button>

      <nav className="space-y-1.5" aria-label="Main navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              aria-label={item.name}
              title={isCollapsed ? item.name : undefined}
              className={({ isActive }) =>
                `group relative flex items-center rounded-lg text-sm font-medium transition-colors ${
                  isCollapsed ? 'justify-center p-2.5' : 'gap-3 px-3.5 py-2.5'
                } ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`
              }
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              {!isCollapsed && <span className="truncate">{item.name}</span>}

              {/* Floating tooltip when collapsed */}
              {isCollapsed && (
                <span className="pointer-events-none absolute left-full ml-3 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-opacity group-hover:opacity-100 z-40">
                  {item.name}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {isCollapsed ? (
        <div
          className="flex justify-center pt-2 border-t border-slate-100"
          title="WorkSphere Platform"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-50 border border-slate-200/70 text-indigo-600">
            <Layers className="h-4 w-4" />
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-200/60 text-xs text-slate-500">
          <p className="font-semibold text-slate-700 truncate">WorkSphere Platform</p>
          <p className="mt-0.5 truncate">SaaS Project & Team Manager</p>
        </div>
      )}
    </aside>
  );
};
