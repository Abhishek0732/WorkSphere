import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { notificationApi, taskApi } from '../../api/endpoints';
import { PaginationControls } from '../../components/PaginationControls';
import { NotificationsPageSkeleton } from '../../components/Skeletons';
import { useConfirm } from '../../components/ConfirmDialog';
import type { NotificationItem } from '../../types';
import { Bell, CheckCheck, Check, Clock, ArrowUpRight, Trash2 } from 'lucide-react';

const NOTIF_PAGE_SIZE = 20;

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadNotifications = async (targetPage = page) => {
    try {
      setLoading(true);
      const res = await notificationApi.list(targetPage, NOTIF_PAGE_SIZE);
      setNotifications(res.content);
      setPage(res.page);
      setTotalPages(res.totalPages);
      setTotalElements(res.totalElements);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications(page);
  }, [page]);

  const notifyNavbar = () => {
    window.dispatchEvent(new CustomEvent('notifications:updated'));
  };

  const handleMarkRead = async (id: string) => {
    try {
      await notificationApi.markRead(id);
      notifyNavbar();
      await loadNotifications(page);
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationApi.markAllRead();
      notifyNavbar();
      await loadNotifications(page);
    } catch {
      // ignore
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await notificationApi.delete(id);
      notifyNavbar();
      const nextPage = notifications.length === 1 && page > 0 ? page - 1 : page;
      await loadNotifications(nextPage);
    } catch {
      // ignore
    }
  };

  const handleClearAll = async () => {
    const ok = await confirm({
      title: 'Clear All Notifications',
      message: 'This will permanently delete all of your notifications.',
      confirmLabel: 'Clear all',
    });
    if (!ok) return;
    try {
      await notificationApi.deleteAll();
      notifyNavbar();
      await loadNotifications(0);
    } catch {
      // ignore
    }
  };

  const handleOpenNotification = async (n: NotificationItem) => {
    if (!n.read) {
      notificationApi.markRead(n.id).then(notifyNavbar).catch(() => {});
    }
    if (!n.referenceId) return;
    try {
      const task = await taskApi.get(n.referenceId);
      navigate(`/projects/${task.projectId}/tasks/${task.id}`);
    } catch {
      await loadNotifications(page);
    }
  };

  if (loading) {
    return <NotificationsPageSkeleton />;
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="flex flex-col gap-5 max-w-4xl w-full lg:flex-1 lg:min-h-0">
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Notifications</h1>
          <p className="mt-1 text-sm text-slate-500">
            Keep track of mentions, task assignments, and workspace updates.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllRead}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-xs cursor-pointer"
            >
              <CheckCheck className="h-4 w-4 text-indigo-600" />
              <span>Mark all read</span>
            </button>
          )}

          {totalElements > 0 && (
            <button
              onClick={handleClearAll}
              className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 shadow-xs cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear all</span>
            </button>
          )}
        </div>
      </div>

      {notifications.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 p-6 sm:p-12 text-center">
          <Bell className="mx-auto h-12 w-12 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-800">All caught up!</h3>
          <p className="mt-1 text-sm text-slate-500">You have no notifications at this time.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
          <div className="rounded-2xl bg-white shadow-xs border border-slate-200 divide-y divide-slate-100 overflow-hidden lg:flex-1 lg:min-h-0 lg:overflow-y-auto app-scroll">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`p-3.5 sm:p-4 flex items-start justify-between gap-3 sm:gap-4 transition-colors ${
                  n.read ? 'bg-white' : 'bg-indigo-50/40'
                }`}
              >
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    {!n.read && <span className="h-2 w-2 rounded-full bg-indigo-600 shrink-0" />}
                    <h4 className="text-sm font-semibold text-slate-900">{n.title}</h4>
                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                      {n.type}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 break-words">{n.message}</p>
                  <div className="flex items-center gap-3 text-[11px] text-slate-400 pt-1">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      <span>{new Date(n.createdAt).toLocaleString()}</span>
                    </span>
                    {n.referenceId && (
                      <button
                        type="button"
                        onClick={() => handleOpenNotification(n)}
                        className="inline-flex items-center gap-0.5 font-semibold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
                      >
                        <span>View Task</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {!n.read && (
                    <button
                      onClick={() => handleMarkRead(n.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 transition-colors cursor-pointer"
                      title="Mark as read"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    onClick={() => handleDelete(n.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
                    title="Delete notification"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <PaginationControls
            page={page}
            totalPages={totalPages}
            totalElements={totalElements}
            pageSize={NOTIF_PAGE_SIZE}
            onPageChange={setPage}
            itemLabel="notifications"
          />
        </div>
      )}
    </div>
  );
};
