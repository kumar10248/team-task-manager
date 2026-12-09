'use client';
import { Project, ProjectMember, ProjectInvitation } from '@/lib/api';
import FocusBadge from '@/components/FocusBadge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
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
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h4 style={{ fontSize: 20, fontWeight: 600, color: 'var(--color-text)', margin: 0 }}>
            Team Members ({members.length})
          </h4>
          <p style={{ margin: '4px 0 0', color: 'var(--color-text-muted)', fontSize: 14 }}>
            Manage project access and role permissions for your team.
          </p>
        </div>
        {myRole === 'admin' && project?.hasActiveSubscription !== false && (
          <Button type="button" onClick={onOpenAddMember} className="gap-2">
            <UserPlus size={16} /> Add Member
          </Button>
        )}
      </div>

      <Card
        className="gap-0 py-0 ring-0"
        style={{
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
          borderRadius: 12,
          boxShadow: 'var(--shadow-card)',
          overflow: 'hidden',
        }}
      >
        <div
          className="tf-hide-mobile"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            padding: '8px 16px',
            borderBottom: '1px solid var(--color-border)',
            fontSize: 12,
            fontWeight: 500,
            color: 'var(--color-text-muted)',
          }}
        >
          <span>Member</span>
          <span>Role</span>
        </div>
      {members.map((m, idx) => {
        const ownerId = typeof project?.createdBy === 'object' ? project?.createdBy?._id : project?.createdBy;
        const isMemberOwner = Boolean(ownerId && m.user?._id === ownerId);
        const isCurrentUserOwner = Boolean(ownerId && currentUserId && ownerId === currentUserId);
        const isSelf = m.user?._id === currentUserId;
        const canManageMember = myRole === 'admin' && !isSelf && !isMemberOwner && (isCurrentUserOwner || m.role !== 'admin');

        return (
          <div
            key={m._id}
            className="transition-colors hover:bg-[var(--color-bg)]"
            style={{
              padding: '12px 16px',
              borderTop: idx === 0 ? 'none' : '1px solid var(--color-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: '1 1 220px', minWidth: 0 }}>
              <div style={{ position: 'relative', flexShrink: 0 }}>
                <Avatar className="size-9 after:hidden">
                  {m.user?.avatar && <AvatarImage src={m.user.avatar} alt={m.user.name} />}
                  <AvatarFallback
                    className="text-sm font-semibold text-white"
                    style={{ background: 'var(--color-primary)' }}
                  >
                    {m.user?.name?.[0]?.toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span style={{ position: 'absolute', bottom: -2, right: -2, width: 12, height: 12, borderRadius: '50%', background: m.user?.isClockedIn ? 'var(--color-success)' : '#CBD5E1', border: '2px solid var(--color-surface)' }} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ fontSize: 14, color: 'var(--color-text)', fontWeight: 500 }}>{m.user?.name}</div>
                  {isMemberOwner && (
                    <Badge variant="outline" className="badge badge-info border-0">
                      Owner
                    </Badge>
                  )}
                  <FocusBadge until={m.user?.focusUntil} />
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)', overflowWrap: 'anywhere' }}>{m.user?.email}</div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 2 }}>
                  {m.user?.isClockedIn
                    ? `Clocked in at ${m.user?.lastClockIn ? new Date(m.user.lastClockIn).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : 'Unknown'}`
                    : m.user?.lastClockOut
                      ? `Clocked out at ${new Date(m.user.lastClockOut).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
                      : 'Offline'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              <Badge variant="outline" className={`badge badge-${m.role === 'admin' ? 'info' : 'neutral'} border-0 capitalize`}>{m.role}</Badge>

              {canManageMember && (
                <div style={{ display: 'flex', gap: 4 }}>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onEditMember({ ...m })}
                    className="text-muted-foreground hover:text-foreground"
                    title="Change role"
                  >
                    <Pencil size={16} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onRemoveMember(m)}
                    className="text-danger hover:bg-danger-soft hover:text-danger-strong"
                    title="Remove member"
                  >
                    <Trash2 size={16} />
                  </Button>
                </div>
              )}
            </div>
          </div>
        );
      })}
      </Card>

      {/* Pending Sent Invitations */}
      {myRole === 'admin' && projectInvitations.length > 0 && (
        <div style={{ marginTop: 32 }}>
          <Separator className="mb-6 bg-border" />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--color-primary-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-primary)' }}>
                <Send size={16} />
              </div>
              <h4 style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', margin: 0 }}>
                Pending Sent Invitations ({projectInvitations.length})
              </h4>
            </div>
            <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
              Awaiting member acceptance
            </span>
          </div>

          <Card
            className="gap-0 py-0 ring-0"
            style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              borderRadius: 12,
              boxShadow: 'var(--shadow-card)',
              overflow: 'hidden',
            }}
          >
            {projectInvitations.map((inv, idx) => {
              const inviteeName = typeof inv.user === 'object' && inv.user ? inv.user.name : 'User';
              const inviteeEmail = typeof inv.user === 'object' && inv.user ? inv.user.email : '';
              const isActing = respondingInviteId === inv._id;

              return (
                <div
                  key={inv._id}
                  className="transition-colors hover:bg-[var(--color-bg)]"
                  style={{
                    padding: '12px 16px',
                    borderTop: idx === 0 ? 'none' : '1px solid var(--color-border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: '1 1 220px', minWidth: 0 }}>
                    <Avatar className="size-9 after:hidden">
                      {typeof inv.user === 'object' && inv.user?.avatar && <AvatarImage src={inv.user.avatar} alt={inviteeName} />}
                      <AvatarFallback className="text-sm font-semibold" style={{ background: 'var(--color-neutral-soft)', color: 'var(--color-heading)' }}>
                        {inviteeName.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--color-text)' }}>
                          {inviteeName}
                        </span>
                        <Badge variant="secondary" className="badge badge-neutral border-0 capitalize">
                          Role: {inv.role}
                        </Badge>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--color-text-muted)', overflowWrap: 'anywhere' }}>
                        {inviteeEmail}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--color-warning-text)', marginTop: 2, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4 }}>
                        <span>⏳ Awaiting acceptance</span> • Sent on {new Date(inv.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onResendInvite(inv._id)}
                      disabled={isActing}
                      title="Send reminder notification"
                    >
                      <RefreshCw size={12} className={isActing ? 'animate-spin' : ''} /> Resend Reminder
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onCancelInvite(inv)}
                      disabled={isActing}
                      className="text-danger hover:bg-danger-soft hover:text-danger-strong"
                      title="Revoke / cancel this invitation"
                    >
                      <Trash2 size={12} /> Cancel Invite
                    </Button>
                  </div>
                </div>
              );
            })}
          </Card>
        </div>
      )}
    </div>
  );
}
