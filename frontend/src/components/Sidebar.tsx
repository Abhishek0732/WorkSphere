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
  X,
  CheckSquare,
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

interface SidebarProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen = false, onCloseMobile }) => {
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

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobile?.();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const renderNavLinks = (collapsed: boolean, onNavigate?: () => void) => (
    <nav className="space-y-1.5" aria-label="Main navigation">
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            aria-label={item.name}
            title={collapsed ? item.name : undefined}
            className={({ isActive }) =>
              `group relative flex items-center rounded-lg text-sm font-medium transition-colors ${
                collapsed ? 'justify-center p-2.5' : 'gap-3 px-3.5 py-2.5'
              } ${
                isActive
                  ? 'bg-indigo-50 text-indigo-700 font-semibold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`
            }
          >
            <Icon className="h-[18px] w-[18px] shrink-0" />
            {!collapsed && <span className="truncate">{item.name}</span>}

            {collapsed && (
              <span className="pointer-events-none absolute left-full ml-3 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-opacity group-hover:opacity-100 z-40">
                {item.name}
              </span>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside
        className={`hidden md:flex sticky top-16 h-[calc(100vh-4rem)] lg:relative lg:top-0 lg:h-full shrink-0 border-r border-slate-200 bg-white flex-col justify-between transition-all duration-200 ease-in-out z-20 ${
          isCollapsed ? 'w-[72px] px-3 py-4' : 'w-64 p-4'
        }`}
      >
        <button
          type="button"
          onClick={() => setIsCollapsed((prev) => !prev)}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="absolute -right-3 top-6 z-30 flex h-6 w-6 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-600 shadow-sm hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600 transition-colors cursor-pointer"
        >
          {isCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
        </button>

        {renderNavLinks(isCollapsed)}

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

      {/* Mobile Slide-Out Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[82vw] flex-col justify-between bg-white p-4 shadow-2xl border-r border-slate-200">
            <div className="space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
                    <CheckSquare className="h-4 w-4" />
                  </div>
                  <span className="text-lg font-bold tracking-tight text-slate-900">WorkSphere</span>
                </div>
                <button
                  type="button"
                  onClick={onCloseMobile}
                  aria-label="Close navigation menu"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {renderNavLinks(false, onCloseMobile)}
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-200/60 text-xs text-slate-500">
              <p className="font-semibold text-slate-700 truncate">WorkSphere Platform</p>
              <p className="mt-0.5 truncate">SaaS Project & Team Manager</p>
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
