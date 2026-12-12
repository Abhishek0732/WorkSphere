import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { workspaceApi } from '../../api/endpoints';
import { InvitationsSkeleton } from '../../components/Skeletons';
import type { Invitation } from '../../types';
import { Mail, Check, X, Building2, KeyRound } from 'lucide-react';

export const InvitationsPage: React.FC = () => {
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const tokenParam = searchParams.get('token')?.trim() || '';
  const navigate = useNavigate();

  const loadInvitations = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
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

  const handleAccept = async (token: string, workspaceId?: string) => {
    try {
      setErrorMsg(null);
      await workspaceApi.acceptInvitation(token);
      if (workspaceId) {
        navigate(`/workspaces/${workspaceId}`);
      } else {
        setSearchParams({});
        navigate('/workspaces');
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to accept invitation');
    }
  };

  const handleDecline = async (token: string) => {
    try {
      setErrorMsg(null);
      await workspaceApi.declineInvitation(token);
      setSearchParams({});
      loadInvitations();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to decline invitation');
    }
  };

  if (loading) {
    return <InvitationsSkeleton />;
  }

  const hasMatchingListedToken = Boolean(tokenParam && invitations.some((i) => i.token === tokenParam));

  return (
    <div className="flex flex-col gap-5 lg:flex-1 lg:min-h-0">
      <div className="shrink-0">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Invitations</h1>
        <p className="mt-1 text-sm text-slate-500">
          Review and respond to pending workspace invitations sent to your account.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      )}

      {tokenParam && !hasMatchingListedToken && (
        <div className="rounded-xl bg-indigo-50/70 p-4 sm:p-5 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <KeyRound className="h-5 w-5 text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Direct Invite Link Detected</h3>
              <p className="mt-0.5 text-xs text-slate-600">
                You opened an invitation link. Click Accept if this invitation was sent to your signed-in email address.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleDecline(tokenParam)}
              className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span>Decline</span>
            </button>
            <button
              type="button"
              onClick={() => handleAccept(tokenParam)}
              className="flex items-center gap-1 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Accept Link</span>
            </button>
          </div>
        </div>
      )}

      {invitations.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 p-6 sm:p-12 text-center">
          <Mail className="mx-auto h-12 w-12 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-800">No pending invitations</h3>
          <p className="mt-1 text-sm text-slate-500">
            When workspace administrators invite your email to join, they will appear here.
          </p>
        </div>
      ) : (
        <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto app-scroll pr-1">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {invitations.map((inv) => {
            const isHighlighted = tokenParam && inv.token === tokenParam;
            return (
              <div
                key={inv.id}
                className={`rounded-xl bg-white p-4 sm:p-5 shadow-xs border flex flex-col justify-between ${
                  isHighlighted ? 'border-indigo-500 ring-2 ring-indigo-200' : 'border-slate-200'
                }`}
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
                    type="button"
                    onClick={() => handleDecline(inv.token)}
                    className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Decline</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAccept(inv.token, inv.workspaceId)}
                    className="flex items-center gap-1 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Accept</span>
                  </button>
                </div>
              </div>
            );
          })}
          </div>
        </div>
      )}
    </div>
  );
};
