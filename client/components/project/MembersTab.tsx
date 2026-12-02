'use client';
import { Project, ProjectMember, ProjectInvitation } from '@/lib/api';
import { UserPlus, Pencil, Trash2, Send, RefreshCw } from 'lucide-react';

interface MembersTabProps {
  project: Project | null;
  members: ProjectMember[];
  projectInvitations: ProjectInvitation[];
  myRole: 'admin' | 'member';
  currentUserId?: string;
  respondingInviteId: string | null;
  onOpenAddMember: () => void;
  onEditMember: (member: ProjectMember) => void;
  onRemoveMember: (member: ProjectMember) => void;
  onResendInvite: (invId: string) => void;
  onCancelInvite: (inv: ProjectInvitation) => void;
}

export default function MembersTab({
  project,
  members,
  projectInvitations,
  myRole,
  currentUserId,
  respondingInviteId,
  onOpenAddMember,
  onEditMember,
  onRemoveMember,
  onResendInvite,
  onCancelInvite,
}: MembersTabProps) {
  return (
    <div style={{ maxWidth: 850 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h4 style={{ fontFamily: 'Fraunces, serif', fontSize: 22, color: 'var(--text-primary)', margin: 0 }}>
            Team Members ({members.length})
          </h4>
          <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: 13, fontFamily: 'Outfit, sans-serif' }}>
            Manage project access and role permissions for your team.
          </p>
        </div>
        {myRole === 'admin' && project?.hasActiveSubscription !== false && (
          <button
            type="button"
            onClick={onOpenAddMember}
            className="btn-primary"
            style={{ padding: '8px 18px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 8 }}
          >
            <UserPlus size={15} /> Add Member
          </button>
        )}
      </div>

      {members.map((m) => {
        const ownerId = typeof project?.createdBy === 'object' ? project?.createdBy?._id : project?.createdBy;
        const isMemberOwner = Boolean(ownerId && m.user?._id === ownerId);
        const isCurrentUserOwner = Boolean(ownerId && currentUserId && ownerId === currentUserId);
        const isSelf = m.user?._id === currentUserId;
        const canManageMember = myRole === 'admin' && !isSelf && !isMemberOwner && (isCurrentUserOwner || m.role !== 'admin');

        return (
          <div
            key={m._id}
            style={{
              background: 'rgba(255,255,255,0.02)',
              border: '1px solid rgba(255,255,255,0.05)',
              borderRadius: 12,
              padding: '16px 20px',
              marginBottom: 16,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 14,
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.05)'; }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: '1 1 220px', minWidth: 0 }}>
              <div style={{ position: 'relative', flexShrink: 0 }}>
                <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontFamily: 'Outfit, sans-serif', color: '#fff', fontWeight: 600, flexShrink: 0, overflow: 'hidden' }}>
                  {m.user?.avatar ? (
                    <img src={m.user.avatar} alt={m.user.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    m.user?.name?.[0]?.toUpperCase()
                  )}
                </div>
                <span style={{ position: 'absolute', bottom: -2, right: -2, width: 12, height: 12, borderRadius: '50%', background: m.user?.isClockedIn ? '#4ade80' : 'var(--text-muted)', border: '2px solid #0a0a0f', boxShadow: m.user?.isClockedIn ? '0 0 8px #4ade80' : 'none' }} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 4 }}>
                  <div style={{ fontSize: 15, fontFamily: 'Outfit, sans-serif', color: 'var(--text-primary)', fontWeight: 500 }}>{m.user?.name}</div>
                  {isMemberOwner && (
                    <span style={{
                      fontSize: 10,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      padding: '2px 8px',
                      borderRadius: 12,
                      background: 'rgba(251, 191, 36, 0.15)',
                      color: '#fbbf24',
                      border: '1px solid rgba(251, 191, 36, 0.35)',
                    }}>
                      Owner
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 13, fontFamily: 'Outfit, sans-serif', color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}>{m.user?.email}</div>
                <div style={{ fontSize: 12, fontFamily: 'Outfit, sans-serif', color: 'var(--text-muted)', marginTop: 4 }}>
                  {m.user?.isClockedIn
                    ? `Clocked in at ${m.user?.lastClockIn ? new Date(m.user.lastClockIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Unknown'}`
                    : m.user?.lastClockOut
                      ? `Clocked out at ${new Date(m.user.lastClockOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                      : 'Offline'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
              <span className={`badge badge-${m.role}`} style={{ fontSize: 13 }}>{m.role}</span>

              {canManageMember && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    onClick={() => onEditMember({ ...m })}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', padding: 8, borderRadius: 8, transition: 'all 0.2s' }}
                    onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-primary)'; e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'transparent'; }}
                    title="Change role"
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    onClick={() => onRemoveMember(m)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', padding: 8, borderRadius: 8, transition: 'all 0.2s' }}
                    onMouseEnter={(e) => { e.currentTarget.style.color = '#f87171'; e.currentTarget.style.background = 'rgba(248, 113, 113, 0.1)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'transparent'; }}
                    title="Remove member"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* Pending Sent Invitations */}
      {myRole === 'admin' && projectInvitations.length > 0 && (
        <div style={{ marginTop: 36, paddingTop: 24, borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 28, height: 28, borderRadius: 8, background: 'rgba(249, 115, 22, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fb923c' }}>
                <Send size={15} />
              </div>
              <h4 style={{ fontFamily: 'Fraunces, serif', fontSize: 18, color: 'var(--text-primary)', margin: 0 }}>
                Pending Sent Invitations ({projectInvitations.length})
              </h4>
            </div>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Awaiting member acceptance
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {projectInvitations.map((inv) => {
              const inviteeName = typeof inv.user === 'object' && inv.user ? inv.user.name : 'User';
              const inviteeEmail = typeof inv.user === 'object' && inv.user ? inv.user.email : '';
              const isActing = respondingInviteId === inv._id;

              return (
                <div
                  key={inv._id}
                  style={{
                    background: 'rgba(249, 115, 22, 0.04)',
                    border: '1px dashed rgba(249, 115, 22, 0.25)',
                    borderRadius: 12,
                    padding: '14px 20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: '1 1 220px', minWidth: 0 }}>
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: '50%',
                        background: 'rgba(249, 115, 22, 0.15)',
                        color: '#fb923c',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 15,
                        fontWeight: 600,
                        overflow: 'hidden',
                        flexShrink: 0,
                      }}
                    >
                      {typeof inv.user === 'object' && inv.user?.avatar ? (
                        <img src={inv.user.avatar} alt={inviteeName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        inviteeName.charAt(0).toUpperCase()
                      )}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-primary)', fontFamily: 'Outfit, sans-serif' }}>
                          {inviteeName}
                        </span>
                        <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 10, background: 'rgba(255, 255, 255, 0.06)', color: 'var(--text-secondary)', textTransform: 'capitalize' }}>
                          Role: {inv.role}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', fontFamily: 'Outfit, sans-serif', overflowWrap: 'anywhere' }}>
                        {inviteeEmail}
                      </div>
                      <div style={{ fontSize: 11, color: '#facc15', marginTop: 2, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4 }}>
                        <span>⏳ Awaiting acceptance</span> • Sent on {new Date(inv.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => onResendInvite(inv._id)}
                      disabled={isActing}
                      className="btn-ghost"
                      style={{
                        padding: '6px 12px',
                        fontSize: 12,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        color: '#fb923c',
                        border: '1px solid rgba(249, 115, 22, 0.3)',
                      }}
                      title="Send reminder notification"
                    >
                      <RefreshCw size={12} className={isActing ? 'animate-spin' : ''} /> Resend Reminder
                    </button>
                    <button
                      type="button"
                      onClick={() => onCancelInvite(inv)}
                      disabled={isActing}
                      className="btn-ghost"
                      style={{
                        padding: '6px 12px',
                        fontSize: 12,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        color: '#f87171',
                        border: '1px solid rgba(239, 68, 68, 0.3)',
                      }}
                      title="Revoke / cancel this invitation"
                    >
                      <Trash2 size={12} /> Cancel Invite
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
}
