import React from 'react';
import { Check, Copy } from 'lucide-react';
import type { Invitation } from '../../types';

interface WorkspaceInvitationsTabProps {
  invitations: Invitation[];
  copiedInviteId: string | null;
  onCopyInviteLink: (invitation: Invitation) => void;
  onRevokeInvitation: (invitationId: string) => void;
}

export const WorkspaceInvitationsTab: React.FC<WorkspaceInvitationsTabProps> = ({
  invitations,
  copiedInviteId,
  onCopyInviteLink,
  onRevokeInvitation,
}) => {
  return (
    <div className="flex flex-col lg:flex-1 lg:min-h-0 overflow-hidden rounded-2xl bg-white p-6 shadow-xs border border-slate-200 gap-4">
      <h3 className="shrink-0 text-sm font-bold text-slate-900">Workspace Invitations</h3>
      {invitations.length === 0 ? (
        <p className="text-sm text-slate-500">No invitations currently outstanding.</p>
      ) : (
        <div className="divide-y divide-slate-100 lg:flex-1 lg:min-h-0 lg:overflow-y-auto app-scroll pr-1">
          {invitations.map((inv) => (
            <div key={inv.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="font-medium text-slate-800">{inv.email}</span>
                <span className="ml-3 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                  {inv.status}
                </span>
                <p className="text-xs text-slate-400">
                  Role: {inv.role} • Invited by {inv.invitedByName} • Expires:{' '}
                  {new Date(inv.expiresAt).toLocaleDateString()}
                </p>
              </div>
              {inv.status === 'PENDING' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onCopyInviteLink(inv)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    {copiedInviteId === inv.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span className="text-emerald-700">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Invite Link</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRevokeInvitation(inv.id)}
                    className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    Revoke
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
