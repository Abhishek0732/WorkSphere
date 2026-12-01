import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { workspaceApi } from '../../api/endpoints';
import type { Invitation } from '../../types';
import { Mail, Check, X, Building2 } from 'lucide-react';

export const InvitationsPage: React.FC = () => {
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const loadInvitations = async () => {
    try {
      setLoading(true);
      const res = await workspaceApi.listMyInvitations();
      setInvitations(res.content);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInvitations();
  }, []);

  const handleAccept = async (token: string, workspaceId: string) => {
    try {
      await workspaceApi.acceptInvitation(token);
      navigate(`/workspaces/${workspaceId}`);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to accept invitation');
    }
  };

  const handleDecline = async (token: string) => {
    try {
      await workspaceApi.declineInvitation(token);
      loadInvitations();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to decline invitation');
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Invitations</h1>
        <p className="mt-1 text-sm text-slate-500">
          Review and respond to pending workspace invitations sent to your account.
        </p>
      </div>

      {invitations.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 p-12 text-center">
          <Mail className="mx-auto h-12 w-12 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-800">No pending invitations</h3>
          <p className="mt-1 text-sm text-slate-500">
            When workspace administrators invite your email to join, they will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {invitations.map((inv) => (
            <div
              key={inv.id}
              className="rounded-xl bg-white p-5 shadow-xs border border-slate-200 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center gap-2 text-indigo-600 font-semibold text-sm">
                  <Building2 className="h-4 w-4" />
                  <span>{inv.workspaceName}</span>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Invited by <strong className="text-slate-700">{inv.invitedByName}</strong> to join as{' '}
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-800">
                    {inv.role}
                  </span>
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Expires on {new Date(inv.expiresAt).toLocaleDateString()}
                </p>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  onClick={() => handleDecline(inv.token)}
                  className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Decline</span>
                </button>
                <button
                  onClick={() => handleAccept(inv.token, inv.workspaceId)}
                  className="flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Accept</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
