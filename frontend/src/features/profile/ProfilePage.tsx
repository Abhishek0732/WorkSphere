import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { authApi, preferencesApi, taskApi, workspaceApi } from '../../api/endpoints';
import { UserAvatar } from '../../components/UserAvatar';
import { ProfileSkeleton } from '../../components/Skeletons';
import { useConfirm } from '../../components/ConfirmDialog';
import type { SessionInfo, UserPreferences } from '../../types';
import {
  User as UserIcon,
  Mail,
  Shield,
  Calendar,
  CheckCircle2,
  KeyRound,
  Save,
  AlertCircle,
  Building2,
  CheckSquare2,
  ArrowRight,
  Camera,
  Trash2,
  BellOff,
  Laptop,
  LogOut,
} from 'lucide-react';

const compressAvatarImage = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (PNG, JPEG, WebP, or GIF).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode image file.'));
      img.onload = () => {
        const SIZE = 256;
        const canvas = document.createElement('canvas');
        canvas.width = SIZE;
        canvas.height = SIZE;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser canvas unavailable.'));
          return;
        }

        // Center-crop square thumbnail so avatars never look stretched
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, SIZE, SIZE);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
};

export const ProfilePage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const confirm = useConfirm();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(user?.name || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [workspaceCount, setWorkspaceCount] = useState<number | null>(null);
  const [assignedTaskCount, setAssignedTaskCount] = useState<number | null>(null);

  const [prefs, setPrefs] = useState<UserPreferences | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);

  useEffect(() => {
    refreshUser();
    setLoadingSessions(true);
    Promise.all([
      workspaceApi.list(0, 1).catch(() => null),
      taskApi.myTasks({ page: 0, size: 1 }).catch(() => null),
      preferencesApi.get().catch(() => null),
      authApi.listSessions().catch(() => []),
    ])
      .then(([wsRes, taskRes, prefRes, sessionList]) => {
        if (wsRes) setWorkspaceCount(wsRes.totalElements);
        if (taskRes) setAssignedTaskCount(taskRes.totalElements);
        if (prefRes) setPrefs(prefRes);
        setSessions(sessionList);
      })
      .finally(() => setLoadingSessions(false));
  }, []);

  const handleTogglePref = async (key: keyof Omit<UserPreferences, 'theme'>) => {
    if (!prefs || savingPrefs) return;
    const nextValue = !prefs[key];
    setPrefs({ ...prefs, [key]: nextValue });
    try {
      setSavingPrefs(true);
      const updated = await preferencesApi.update({ [key]: nextValue });
      setPrefs(updated);
    } catch {
      setPrefs(prefs);
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    const ok = await confirm({
      title: 'Sign Out Device',
      message: 'Revoke this refresh session? That device will need to sign in again.',
      confirmLabel: 'Revoke Session',
    });
    if (!ok) return;
    try {
      await authApi.revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to revoke session');
    }
  };

  const handleRevokeOtherSessions = async () => {
    const ok = await confirm({
      title: 'Sign Out Other Devices',
      message: 'All other signed-in browsers and devices will be logged out immediately.',
      confirmLabel: 'Sign Out Others',
    });
    if (!ok) return;
    try {
      await authApi.revokeOtherSessions();
      const updated = await authApi.listSessions().catch(() => []);
      setSessions(updated);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to sign out other devices');
    }
  };

  useEffect(() => {
    if (user?.name) {
      setName(user.name);
    }
  }, [user?.name]);

  if (!user) {
    return <ProfileSkeleton />;
  }

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setSavingAvatar(true);
    setProfileMsg(null);
    try {
      const dataUrl = await compressAvatarImage(file);
      await authApi.updateProfile({
        name: name.trim().length >= 2 ? name.trim() : user.name,
        avatarUrl: dataUrl,
      });
      await refreshUser();
      setProfileMsg({ type: 'success', text: 'Profile photo updated.' });
    } catch (err: unknown) {
      setProfileMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to upload profile photo',
      });
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setSavingAvatar(true);
    setProfileMsg(null);
    try {
      await authApi.updateProfile({
        name: name.trim().length >= 2 ? name.trim() : user.name,
        removeAvatar: true,
      });
      await refreshUser();
      setProfileMsg({ type: 'success', text: 'Profile photo removed.' });
    } catch (err: unknown) {
      setProfileMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to remove profile photo',
      });
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setProfileMsg({ type: 'error', text: 'Name must be at least 2 characters.' });
      return;
    }

    setSavingProfile(true);
    setProfileMsg(null);
    try {
      await authApi.updateProfile({ name: trimmed });
      await refreshUser();
      setProfileMsg({ type: 'success', text: 'Profile updated successfully.' });
    } catch (err: unknown) {
      setProfileMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update profile',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);

    if (newPassword.length < 8) {
      setPasswordMsg({ type: 'error', text: 'New password must be at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }

    setSavingPassword(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMsg({ type: 'success', text: 'Password updated successfully.' });
    } catch (err: unknown) {
      setPasswordMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update password',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Profile</h1>
        <p className="mt-1 text-sm text-slate-500">
          View your account details, upload a profile photo, and manage your password.
        </p>
      </div>

      {/* Identity Overview Card */}
      <div className="rounded-2xl bg-white p-4 sm:p-6 shadow-xs border border-slate-200">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 min-w-0">
            <div className="relative group shrink-0">
              <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size="xl" className="shadow-xs" />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={savingAvatar}
                title="Upload profile photo"
                aria-label="Upload profile photo"
                className="absolute inset-0 flex items-center justify-center rounded-2xl bg-slate-900/55 text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer disabled:opacity-50"
              >
                <Camera className="h-5 w-5" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleAvatarSelected}
                className="hidden"
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-xl font-bold text-slate-900 truncate">{user.name}</h2>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-700 border border-indigo-200/60">
                  {user.role.replace(/_/g, ' ')}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200/60">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>{user.status}</span>
                </span>
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500 min-w-0">
                <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{user.email}</span>
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={savingAvatar}
                  className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer disabled:opacity-50"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>{savingAvatar ? 'Uploading...' : user.avatarUrl ? 'Change photo' : 'Upload photo'}</span>
                </button>
                {user.avatarUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    disabled={savingAvatar}
                    className="inline-flex items-center gap-1 font-semibold text-rose-600 hover:text-rose-700 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove</span>
                  </button>
                )}
                {user.createdAt && (
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <Calendar className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Joined {new Date(user.createdAt).toLocaleDateString([], { year: 'numeric', month: 'long', day: 'numeric' })}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-3 shrink-0">
            <Link
              to="/workspaces"
              className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 hover:border-indigo-300 hover:bg-indigo-50/40 transition-colors"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                <Building2 className="h-3.5 w-3.5 text-indigo-600" />
                <span>Workspaces</span>
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-lg font-bold text-slate-900">
                <span>{workspaceCount ?? '—'}</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </div>
            </Link>

            <Link
              to="/my-tasks"
              className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 hover:border-indigo-300 hover:bg-indigo-50/40 transition-colors"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                <CheckSquare2 className="h-3.5 w-3.5 text-indigo-600" />
                <span>Assigned Tasks</span>
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-lg font-bold text-slate-900">
                <span>{assignedTaskCount ?? '—'}</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </div>
            </Link>
          </div>
        </div>
      </div>

      {/* Forms Grid */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Profile Details Form */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl bg-white p-4 sm:p-6 shadow-xs border border-slate-200 space-y-4 flex flex-col justify-between"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <UserIcon className="h-4 w-4 text-indigo-600" />
              <h3 className="text-base font-bold text-slate-900">Account Information</h3>
            </div>

            {profileMsg && (
              <div
                className={`flex items-center gap-2 rounded-lg p-3 text-xs font-medium border ${
                  profileMsg.type === 'success'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}
              >
                {profileMsg.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                <span>{profileMsg.text}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-700">Display Name</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-700">Email Address</label>
              <input
                type="email"
                value={user.email}
                disabled
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500 cursor-not-allowed"
              />
              <p className="mt-1 text-[11px] text-slate-400">Your login email is fixed for workspace invitations.</p>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-700">Global Role</label>
              <div className="mt-1 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
                <Shield className="h-4 w-4 text-slate-400" />
                <span>{user.role.replace(/_/g, ' ')}</span>
              </div>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingProfile || name.trim() === user.name || name.trim().length < 2}
              className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingProfile ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>

        {/* Change Password Form */}
        <form
          onSubmit={handleChangePassword}
          className="rounded-2xl bg-white p-4 sm:p-6 shadow-xs border border-slate-200 space-y-4 flex flex-col justify-between"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-indigo-600" />
              <h3 className="text-base font-bold text-slate-900">Change Password</h3>
            </div>

            {passwordMsg && (
              <div
                className={`flex items-center gap-2 rounded-lg p-3 text-xs font-medium border ${
                  passwordMsg.type === 'success'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}
              >
                {passwordMsg.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                <span>{passwordMsg.text}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-700">Current Password</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-700">New Password</label>
              <input
                type="password"
                required
                minLength={8}
                maxLength={72}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-700">Confirm New Password</label>
              <input
                type="password"
                required
                minLength={8}
                maxLength={72}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingPassword || !currentPassword || !newPassword || !confirmPassword}
              className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>{savingPassword ? 'Updating...' : 'Update Password'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Notification Preferences & Active Sessions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl bg-white p-6 shadow-xs border border-slate-200 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
            <BellOff className="h-5 w-5 text-indigo-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Notification Preferences</h3>
              <p className="text-xs text-slate-500">Choose which in-app alerts to receive or mute.</p>
            </div>
          </div>

          {prefs ? (
            <div className="space-y-3">
              {(
                [
                  { key: 'muteTaskAssigned', label: 'Mute task assignment alerts' },
                  { key: 'muteTaskUpdated', label: 'Mute task edit alerts' },
                  { key: 'muteTaskStatus', label: 'Mute stage/status movement alerts' },
                  { key: 'muteCommentMention', label: 'Mute @mention alerts' },
                  { key: 'muteTaskComment', label: 'Mute watcher comment alerts' },
                  { key: 'muteDueReminder', label: 'Mute 24h due-date reminders' },
                  { key: 'emailDigestEnabled', label: 'Daily email summary preference' },
                ] as const
              ).map((item) => {
                const enabled = Boolean(prefs[item.key]);
                return (
                  <label
                    key={item.key}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5 cursor-pointer hover:bg-slate-100/70 transition-colors"
                  >
                    <span className="text-xs font-medium text-slate-700">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={enabled}
                      disabled={savingPrefs}
                      onChange={() => handleTogglePref(item.key)}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                  </label>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-slate-400">Loading preferences...</p>
          )}
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-xs border border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <Laptop className="h-5 w-5 text-indigo-600" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Active Sessions</h3>
                <p className="text-xs text-slate-500">Manage refresh tokens across your signed-in browsers.</p>
              </div>
            </div>
            {sessions.some((s) => !s.current) && (
              <button
                type="button"
                onClick={handleRevokeOtherSessions}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out other devices</span>
              </button>
            )}
          </div>

          {loadingSessions ? (
            <p className="text-xs text-slate-400">Loading active sessions...</p>
          ) : sessions.length === 0 ? (
            <p className="text-xs text-slate-500">No active refresh sessions found.</p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {sessions.map((session) => (
                <div
                  key={session.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-800">
                        Session #{session.id.slice(0, 8)}
                      </span>
                      {session.current && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          Current device
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Started {new Date(session.createdAt).toLocaleString()} • Expires{' '}
                      {new Date(session.expiresAt).toLocaleDateString()}
                    </p>
                  </div>
                  {!session.current && (
                    <button
                      type="button"
                      onClick={() => handleRevokeSession(session.id)}
                      className="shrink-0 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
