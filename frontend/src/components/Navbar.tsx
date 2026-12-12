import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  Bell,
  LogOut,
  CheckSquare,
  Check,
  CheckCheck,
  Clock,
  ArrowRight,
  Trash2,
  User as UserIcon,
  Menu,
  Search,
  Sun,
  Moon,
} from 'lucide-react';
import { notificationApi, preferencesApi, realtimeApi, taskApi } from '../api/endpoints';
import { UserAvatar } from './UserAvatar';
import { NotificationDropdownSkeleton } from './Skeletons';
import { GlobalSearchModal } from './GlobalSearchModal';
import type { NotificationItem } from '../types';

const PREVIEW_LIMIT = 6;

interface NavbarProps {
  onOpenMobileMenu?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenMobileMenu }) => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme, setTheme } = useTheme();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isOpen, setIsOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [previewItems, setPreviewItems] = useState<NotificationItem[]>([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  const fetchUnreadCount = useCallback(async () => {
    if (!user) return;
    try {
      const count = await notificationApi.unreadCount();
      setUnreadCount(count);
    } catch {
      // ignore
    }
  }, [user]);

  const fetchPreview = useCallback(async () => {
    if (!user) return;
    try {
      setLoadingPreview(true);
      const res = await notificationApi.list(0, PREVIEW_LIMIT);
      setPreviewItems(res.content);
    } catch {
      // ignore
    } finally {
      setLoadingPreview(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      setPreviewItems([]);
      setIsOpen(false);
      setIsProfileOpen(false);
      return;
    }

    fetchUnreadCount();

    const intervalId = window.setInterval(fetchUnreadCount, 15000);
    const handleUpdated = () => {
      fetchUnreadCount();
      if (isOpen) {
        fetchPreview();
      }
    };
    const handleFocus = () => fetchUnreadCount();

    window.addEventListener('notifications:updated', handleUpdated);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('notifications:updated', handleUpdated);
      window.removeEventListener('focus', handleFocus);
    };
  }, [user, isOpen, fetchUnreadCount, fetchPreview]);

  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  useEffect(() => {
    if (!user) return;
    preferencesApi
      .get()
      .then((prefs) => {
        if (prefs.theme === 'dark' || prefs.theme === 'light') {
          setTheme(prefs.theme, false);
        }
      })
      .catch(() => {
        // keep local theme
      });
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    let reconnectTimer: number | undefined;
    let controller: AbortController | null = null;

    const connect = () => {
      if (cancelled) return;
      controller = new AbortController();
      realtimeApi
        .subscribe(
          (event, data) => {
            if (event === 'notification') {
              window.dispatchEvent(new CustomEvent('notifications:updated'));
            } else if (event === 'board_updated') {
              window.dispatchEvent(new CustomEvent('board:updated', { detail: data }));
            }
          },
          controller.signal
        )
        .catch(() => {
          // reconnect with gentle backoff if still mounted
        })
        .finally(() => {
          if (!cancelled) {
            reconnectTimer = window.setTimeout(connect, 5000);
          }
        });
    };

    connect();
    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      controller?.abort();
    };
  }, [user]);

  useEffect(() => {
    if (!isOpen && !isProfileOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (isOpen && dropdownRef.current && !dropdownRef.current.contains(target)) {
        setIsOpen(false);
      }
      if (isProfileOpen && profileMenuRef.current && !profileMenuRef.current.contains(target)) {
        setIsProfileOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        setIsProfileOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isProfileOpen]);

  const handleToggleDropdown = () => {
    const next = !isOpen;
    setIsOpen(next);
    if (next) {
      setIsProfileOpen(false);
      fetchUnreadCount();
      fetchPreview();
    }
  };

  const handleToggleProfileMenu = () => {
    const next = !isProfileOpen;
    setIsProfileOpen(next);
    if (next) {
      setIsOpen(false);
    }
  };

  const handleMarkRead = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    try {
      await notificationApi.markRead(id);
      setPreviewItems((prev) => prev.map((item) => (item.id === id ? { ...item, read: true } : item)));
      setUnreadCount((c) => Math.max(0, c - 1));
      window.dispatchEvent(new CustomEvent('notifications:updated'));
    } catch {
      // ignore
    }
  };

  const handleDelete = async (e: React.MouseEvent, item: NotificationItem) => {
    e.stopPropagation();
    try {
      await notificationApi.delete(item.id);
      setPreviewItems((prev) => prev.filter((n) => n.id !== item.id));
      if (!item.read) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      window.dispatchEvent(new CustomEvent('notifications:updated'));
      await fetchPreview();
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationApi.markAllRead();
      setPreviewItems((prev) => prev.map((item) => ({ ...item, read: true })));
      setUnreadCount(0);
      window.dispatchEvent(new CustomEvent('notifications:updated'));
    } catch {
      // ignore
    }
  };

  const handleOpenNotification = async (item: NotificationItem) => {
    setIsOpen(false);
    if (!item.read) {
      notificationApi
        .markRead(item.id)
        .then(() => {
          setUnreadCount((c) => Math.max(0, c - 1));
          window.dispatchEvent(new CustomEvent('notifications:updated'));
        })
        .catch(() => {});
    }
    if (item.referenceId) {
      try {
        const task = await taskApi.get(item.referenceId);
        navigate(`/projects/${task.projectId}/tasks/${task.id}`);
        return;
      } catch {
        // fall through to notifications page
      }
    }
    navigate('/notifications');
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-slate-200 bg-white px-3 sm:px-6 shadow-xs">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="md:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>
        )}
        <Link to="/dashboard" className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white font-bold shadow-xs">
            <CheckSquare className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <span className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 truncate">WorkSphere</span>
        </Link>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        <button
          type="button"
          onClick={() => setIsSearchOpen(true)}
          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors cursor-pointer"
          title="Quick Search (Ctrl+K)"
        >
          <Search className="h-4 w-4" />
          <span className="hidden sm:inline">Search...</span>
          <kbd className="hidden md:inline-block rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
            Ctrl+K
          </kbd>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors cursor-pointer"
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label="Toggle color theme"
        >
          {theme === 'dark' ? <Sun className="h-5 w-5 text-amber-400" /> : <Moon className="h-5 w-5" />}
        </button>

        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={handleToggleDropdown}
            aria-expanded={isOpen}
            aria-haspopup="true"
            className={`relative p-2 rounded-lg transition-colors cursor-pointer ${
              isOpen
                ? 'bg-indigo-50 text-indigo-600'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
            }`}
            title="Notifications"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {isOpen && (
            <div className="fixed inset-x-3 top-[4.25rem] sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-96 rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden z-50 flex flex-col max-h-[calc(100vh-5.5rem)]">
              <div className="shrink-0 flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900">Notifications</h3>
                  {unreadCount > 0 && (
                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                      {unreadCount} unread
                    </span>
                  )}
                </div>

                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    <span>Mark all read</span>
                  </button>
                )}
              </div>

              <div className="flex-1 min-h-0 max-h-96 overflow-y-auto divide-y divide-slate-100">
                {loadingPreview && previewItems.length === 0 ? (
                  <NotificationDropdownSkeleton />
                ) : previewItems.length === 0 ? (
                  <div className="py-10 px-4 text-center">
                    <Bell className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-xs font-semibold text-slate-700">All caught up!</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">No notifications right now.</p>
                  </div>
                ) : (
                  previewItems.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => handleOpenNotification(n)}
                      className={`group px-4 py-3 flex items-start justify-between gap-2.5 cursor-pointer transition-colors ${
                        n.read ? 'bg-white hover:bg-slate-50' : 'bg-indigo-50/40 hover:bg-indigo-50/70'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5">
                          {!n.read && <span className="h-2 w-2 rounded-full bg-indigo-600 shrink-0" />}
                          <p className="text-xs font-semibold text-slate-900 truncate" title={n.title}>
                            {n.title}
                          </p>
                        </div>
                        <p className="text-[11px] text-slate-600 line-clamp-2 break-words">{n.message}</p>
                        <div className="flex items-center gap-2 text-[10px] text-slate-400">
                          <span className="flex items-center gap-1">
                            <Clock className="h-2.5 w-2.5" />
                            <span>{new Date(n.createdAt).toLocaleString()}</span>
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 pt-0.5">
                        {!n.read && (
                          <button
                            type="button"
                            onClick={(e) => handleMarkRead(e, n.id)}
                            className="rounded p-1 text-indigo-600 hover:bg-indigo-100 cursor-pointer"
                            title="Mark as read"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => handleDelete(e, n)}
                          className="rounded p-1 text-slate-400 opacity-100 md:opacity-0 md:group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-600 transition-all cursor-pointer"
                          title="Delete notification"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <Link
                to="/notifications"
                onClick={() => setIsOpen(false)}
                className="shrink-0 flex items-center justify-center gap-1.5 border-t border-slate-100 bg-slate-50/80 px-4 py-2.5 text-xs font-semibold text-indigo-600 hover:bg-slate-100 hover:text-indigo-700 transition-colors"
              >
                <span>View all notifications</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>

        {user && (
          <div className="relative" ref={profileMenuRef}>
            <button
              type="button"
              onClick={handleToggleProfileMenu}
              aria-expanded={isProfileOpen}
              aria-haspopup="true"
              title={user.name}
              aria-label="Account menu"
              className={`flex items-center justify-center rounded-full p-0.5 transition-all cursor-pointer ${
                isProfileOpen ? 'ring-2 ring-indigo-500' : 'ring-2 ring-transparent hover:ring-slate-200'
              }`}
            >
              <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size="lg" className="shadow-2xs" />
            </button>

            {isProfileOpen && (
              <div className="absolute right-0 mt-2 w-[min(16rem,calc(100vw-1.5rem))] rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden z-50">
                <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5 bg-slate-50/60">
                  <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size="lg" className="shadow-2xs" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 truncate">{user.name}</p>
                    <p className="text-xs text-slate-500 truncate">{user.email}</p>
                  </div>
                </div>

                <div className="py-1.5">
                  <Link
                    to="/profile"
                    onClick={() => setIsProfileOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-indigo-600 transition-colors"
                  >
                    <UserIcon className="h-4 w-4 text-slate-400" />
                    <span>Profile</span>
                  </Link>
                </div>

                <div className="border-t border-slate-100 py-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileOpen(false);
                      handleLogout();
                    }}
                    className="flex w-full items-center gap-2.5 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <GlobalSearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
    </header>
  );
};
