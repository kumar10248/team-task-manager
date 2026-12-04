'use client';
import { Project, ProjectMember, ProjectInvitation } from '@/lib/api';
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
          <Button type="button" onClick={onOpenAddMember} size="lg" className="gap-2 px-4 text-[13px]">
            <UserPlus size={15} /> Add Member
          </Button>
        )}
      </div>

      {members.map((m) => {
        const ownerId = typeof project?.createdBy === 'object' ? project?.createdBy?._id : project?.createdBy;
        const isMemberOwner = Boolean(ownerId && m.user?._id === ownerId);
        const isCurrentUserOwner = Boolean(ownerId && currentUserId && ownerId === currentUserId);
        const isSelf = m.user?._id === currentUserId;
        const canManageMember = myRole === 'admin' && !isSelf && !isMemberOwner && (isCurrentUserOwner || m.role !== 'admin');

        return (
          <Card
            key={m._id}
            className="flex-row items-center justify-between ring-0"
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
                <Avatar className="size-11 after:hidden">
                  {m.user?.avatar && <AvatarImage src={m.user.avatar} alt={m.user.name} />}
                  <AvatarFallback
                    className="text-base font-semibold text-white"
                    style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))', fontFamily: 'Outfit, sans-serif' }}
                  >
                    {m.user?.name?.[0]?.toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span style={{ position: 'absolute', bottom: -2, right: -2, width: 12, height: 12, borderRadius: '50%', background: m.user?.isClockedIn ? '#4ade80' : 'var(--text-muted)', border: '2px solid #0a0a0f', boxShadow: m.user?.isClockedIn ? '0 0 8px #4ade80' : 'none' }} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 4 }}>
                  <div style={{ fontSize: 15, fontFamily: 'Outfit, sans-serif', color: 'var(--text-primary)', fontWeight: 500 }}>{m.user?.name}</div>
                  {isMemberOwner && (
                    <Badge variant="outline" style={{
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
                    </Badge>
                  )}
                </div>
                <div style={{ fontSize: 13, fontFamily: 'Outfit, sans-serif', color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}>{m.user?.email}</div>
                <div style={{ fontSize: 12, fontFamily: 'Outfit, sans-serif', color: 'var(--text-muted)', marginTop: 4 }}>
                  {m.user?.isClockedIn
                    ? `Clocked in at ${m.user?.lastClockIn ? new Date(m.user.lastClockIn).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : 'Unknown'}`
                    : m.user?.lastClockOut
                      ? `Clocked out at ${new Date(m.user.lastClockOut).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
                      : 'Offline'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
              <Badge variant="outline" className={`badge badge-${m.role}`} style={{ fontSize: 13 }}>{m.role}</Badge>

              {canManageMember && (
                <div style={{ display: 'flex', gap: 6 }}>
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
                    className="text-muted-foreground hover:bg-red-400/10 hover:text-red-400 dark:hover:bg-red-400/10"
                    title="Remove member"
                  >
                    <Trash2 size={16} />
                  </Button>
                </div>
              )}
            </div>
          </Card>
        );
      })}

      {/* Pending Sent Invitations */}
      {myRole === 'admin' && projectInvitations.length > 0 && (
        <div style={{ marginTop: 36 }}>
          <Separator className="mb-6 bg-white/8" />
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
                <Card
                  key={inv._id}
                  className="flex-row items-center justify-between ring-0"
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
                    <Avatar className="size-10 after:hidden">
                      {typeof inv.user === 'object' && inv.user?.avatar && <AvatarImage src={inv.user.avatar} alt={inviteeName} />}
                      <AvatarFallback className="bg-orange-500/15 text-[15px] font-semibold text-orange-400">
                        {inviteeName.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-primary)', fontFamily: 'Outfit, sans-serif' }}>
                          {inviteeName}
                        </span>
                        <Badge variant="secondary" style={{ fontSize: 11, fontWeight: 400, padding: '2px 8px', borderRadius: 10, background: 'rgba(255, 255, 255, 0.06)', color: 'var(--text-secondary)', textTransform: 'capitalize' }}>
                          Role: {inv.role}
                        </Badge>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', fontFamily: 'Outfit, sans-serif', overflowWrap: 'anywhere' }}>
                        {inviteeEmail}
                      </div>
                      <div style={{ fontSize: 11, color: '#facc15', marginTop: 2, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4 }}>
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
                      className="border-orange-500/30 text-xs text-orange-400 hover:text-orange-300 dark:border-orange-500/30"
                      title="Send reminder notification"
                    >
                      <RefreshCw size={12} className={isActing ? 'animate-spin' : ''} /> Resend Reminder
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onCancelInvite(inv)}
                      disabled={isActing}
                      className="border-red-500/30 text-xs text-red-400 hover:text-red-300 dark:border-red-500/30"
                      title="Revoke / cancel this invitation"
                    >
                      <Trash2 size={12} /> Cancel Invite
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
