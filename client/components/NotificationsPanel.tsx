'use client';
import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { X, Bell, AtSign, CheckCircle2, MessageSquare, Plus, UserPlus, Check, UserMinus, UserCheck } from 'lucide-react';
import { notificationsApi, projectsApi, Notification } from '../lib/api';
import { pushWithLoader } from '../lib/urlNav';
import { useRealtimeEvent } from '../lib/realtime-context';
import { useToast } from './Toast';
import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';

interface NotificationsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onUnreadChange?: (count: number) => void;
}

export default function NotificationsPanel({ isOpen, onClose, onUnreadChange }: NotificationsPanelProps) {
  const router = useRouter();
  const toast = useToast();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const [handledInvites, setHandledInvites] = useState<Record<string, 'accepted' | 'declined'>>({});

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await notificationsApi.list();
      if (res.success) {
        setNotifications(res.notifications);
        onUnreadChange?.(res.notifications.filter((n) => !n.isRead).length);
      }
    } catch {
      // Ignore silent refresh failure
    }
  }, [onUnreadChange]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const startTimer = setTimeout(() => {
      if (active) setLoading(true);
    }, 0);
    notificationsApi.list()
      .then((res) => {
        if (active && res.success) {
          setNotifications(res.notifications);
          onUnreadChange?.(res.notifications.filter((n) => !n.isRead).length);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      clearTimeout(startTimer);
    };
  }, [isOpen, onUnreadChange]);

  useRealtimeEvent('notification:new', () => {
    if (isOpen) {
      void refreshNotifications();
    }
  });

  const handleMarkAllRead = async () => {
    try {
      await notificationsApi.markAsRead();
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
      onUnreadChange?.(0);
    } catch {}
  };

  const handleNotificationClick = async (n: Notification) => {
    if (!n.isRead) {
      try {
        await notificationsApi.markAsRead([n._id]);
        setNotifications(prev => prev.map(notif => notif._id === n._id ? { ...notif, isRead: true } : notif));
      } catch {}
    }
    const pid = typeof n.project === 'object' && n.project ? n.project._id : (typeof n.project === 'string' ? n.project : null);
    if (pid) {
      onClose();
      pushWithLoader(router, `/projects/${pid}`);
    }
  };

  const handleAcceptInvite = async (invitationId: string, notifId: string) => {
    try {
      const res = await projectsApi.acceptInvitation(invitationId);
      toast(res.message || 'Invitation accepted! You are now a member.', 'success');
      setHandledInvites(prev => ({ ...prev, [invitationId]: 'accepted' }));
      setNotifications(prev => prev.map(n => {
        const thisInvId = typeof n.invitation === 'object' && n.invitation ? n.invitation._id : n.invitation;
        if (n._id === notifId || thisInvId === invitationId) {
          return {
            ...n,
            isRead: true,
            isJoined: true,
            invitationStatus: 'accepted',
            text: n.text ? n.text.replace(/\s*Please accept or decline the invitation\.?/gi, '').trim() : n.text,
          };
        }
        return n;
      }));
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to accept invitation', 'error');
    }
  };

  const handleDeclineInvite = async (invitationId: string, notifId: string) => {
    try {
      await projectsApi.declineInvitation(invitationId);
      toast('Invitation declined', 'success');
      setHandledInvites(prev => ({ ...prev, [invitationId]: 'declined' }));
      setNotifications(prev => prev.map(n => {
        const thisInvId = typeof n.invitation === 'object' && n.invitation ? n.invitation._id : n.invitation;
        if (n._id === notifId || thisInvId === invitationId) {
          return { ...n, isRead: true, isJoined: false, invitationStatus: 'declined' };
        }
        return n;
      }));
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to decline invitation', 'error');
    }
  };

  return (
    <Sheet open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="gap-0 border-l-white/[0.06] bg-[rgba(10,10,15,0.9)] text-[var(--text-primary)] shadow-[-20px_0_40px_rgba(0,0,0,0.5)] backdrop-blur-[40px] outline-none data-[side=right]:w-[400px] data-[side=right]:max-w-full data-[side=right]:sm:max-w-[400px]"
      >
        {/* Header */}
        <SheetHeader className="flex-row items-center justify-between gap-0 px-8 py-6">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(129, 140, 248, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Bell size={16} color="var(--accent-primary)" />
            </div>
            <SheetTitle style={{ fontFamily: 'Fraunces, serif', fontSize: 20, color: 'var(--text-primary)', fontWeight: 500 }}>Activity Feed</SheetTitle>
          </div>
          <SheetClose
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close activity feed"
                className="text-[var(--text-muted)]"
              />
            }
          >
            <X size={20} />
          </SheetClose>
        </SheetHeader>
        <Separator className="bg-white/[0.05]" />

        {/* Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, padding: '0 8px' }}>
            <span style={{ fontSize: 12, fontFamily: 'Outfit, sans-serif', fontWeight: 500, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Recent</span>
            {notifications.some(n => !n.isRead) && (
              <Button
                type="button"
                variant="link"
                size="xs"
                onClick={handleMarkAllRead}
                className="h-auto px-0 text-xs font-normal text-[var(--accent-primary)]"
                style={{ fontFamily: 'Outfit, sans-serif' }}
              >
                Mark all as read
              </Button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {loading ? (
              <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)', fontSize: 14 }}>Loading...</div>
            ) : notifications.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)', fontSize: 14 }}>You&apos;re all caught up!</div>
            ) : notifications.map((n) => {
              const userName = n.sender?.name || 'System';
              let Icon = Bell;
              let color = 'var(--text-muted)';
              if (n.type === 'mention') { Icon = AtSign; color = 'var(--accent-primary)'; }
              if (n.type === 'assignment') { Icon = Plus; color = 'var(--amber)'; }
              if (n.type === 'status') { Icon = CheckCircle2; color = '#4ade80'; }
              if (n.type === 'comment') { Icon = MessageSquare; color = 'var(--text-muted)'; }
              if (n.type === 'invitation') { Icon = UserPlus; color = '#c084fc'; }
              if (n.type === 'system') {
                if (n.text.includes('removed')) {
                  Icon = UserMinus;
                  color = '#f87171';
                } else if (n.text.includes('joined') || n.text.includes('accepted') || n.text.includes('added')) {
                  Icon = UserCheck;
                  color = '#4ade80';
                } else {
                  Icon = Bell;
                  color = 'var(--accent-primary)';
                }
              }

              const invId = typeof n.invitation === 'object' && n.invitation ? n.invitation._id : (typeof n.invitation === 'string' ? n.invitation : null);

              const isJoined = Boolean(
                n.isJoined ||
                (invId && handledInvites[invId] === 'accepted') ||
                n.invitationStatus === 'accepted' ||
                (typeof n.invitation === 'object' && n.invitation?.status === 'accepted')
              );

              const isDeclined = Boolean(
                (!isJoined && (invId && handledInvites[invId] === 'declined')) ||
                n.invitationStatus === 'declined' ||
                (typeof n.invitation === 'object' && n.invitation?.status === 'declined')
              );

              const isExpired = Boolean(
                !isJoined && !isDeclined && (n.invitationStatus === 'expired' || (!invId && !n.isJoined))
              );

              return (
                <div 
                  key={n._id} 
                  onClick={() => handleNotificationClick(n)}
                  style={{ 
                    display: 'flex', gap: 16, padding: 16, borderRadius: 16, cursor: 'pointer', transition: 'all 0.2s',
                    background: !n.isRead ? 'rgba(255,255,255,0.03)' : 'transparent',
                    border: !n.isRead ? '1px solid rgba(255,255,255,0.05)' : '1px solid transparent'
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = !n.isRead ? 'rgba(255,255,255,0.03)' : 'transparent'; }}
                >
                  <div style={{ position: 'relative', flexShrink: 0, alignSelf: 'flex-start' }}>
                    <Avatar size="lg" className="after:hidden">
                      {n.sender?.avatar && <AvatarImage src={n.sender.avatar} alt={userName} />}
                      <AvatarFallback
                        className="bg-linear-135 from-white/10 to-white/[0.02] text-base font-medium text-white"
                        style={{ fontFamily: 'Outfit, sans-serif' }}
                      >
                        {n.sender?.name?.[0]?.toUpperCase() || 'S'}
                      </AvatarFallback>
                    </Avatar>
                    <div style={{ position: 'absolute', bottom: -4, right: -4, width: 20, height: 20, borderRadius: '50%', background: '#0a0a0f', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #0a0a0f' }}>
                      <Icon size={10} color={color} />
                    </div>
                  </div>

                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, fontFamily: 'Outfit, sans-serif', color: !n.isRead ? 'var(--text-primary)' : 'var(--text-secondary)', lineHeight: 1.4 }}>
                      <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{userName}</span>{' '}
                      {isJoined && n.text ? n.text.replace(/\s*Please accept or decline the invitation\.?/gi, '').trim() : n.text}
                    </div>

                    {n.type === 'invitation' && (
                      <div style={{ marginTop: 10 }}>
                        {isJoined ? (
                          <Badge
                            variant="outline"
                            className="h-auto gap-1.5 rounded-md border-green-400/30 bg-green-400/12 px-2.5 py-1 text-xs font-semibold text-green-400"
                            style={{ fontFamily: 'Outfit, sans-serif' }}
                          >
                            <Check size={13} strokeWidth={2.5} /> Joined
                          </Badge>
                        ) : isDeclined ? (
                          <Badge
                            variant="outline"
                            className="h-auto gap-[5px] rounded-md border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-xs font-normal text-[var(--text-muted)]"
                            style={{ fontFamily: 'Outfit, sans-serif' }}
                          >
                            <X size={12} /> Invitation declined
                          </Badge>
                        ) : isExpired ? (
                          <Badge
                            variant="outline"
                            className="h-auto rounded-md border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-xs font-normal text-[var(--text-muted)]"
                            style={{ fontFamily: 'Outfit, sans-serif' }}
                          >
                            Invitation no longer active
                          </Badge>
                        ) : invId ? (
                          <div style={{ display: 'flex', gap: 8 }}>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAcceptInvite(invId, n._id);
                              }}
                              className="px-3.5 text-xs font-semibold border-green-400/30 bg-green-400/15 text-green-400 hover:bg-green-400/25 hover:text-green-300 dark:border-green-400/30 dark:bg-green-400/15 dark:hover:bg-green-400/25"
                            >
                              <Check size={13} strokeWidth={2.5} /> Accept &amp; Join
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeclineInvite(invId, n._id);
                              }}
                              className="px-3 text-xs font-normal border-white/[0.08] bg-white/[0.04] text-[var(--text-muted)] dark:border-white/[0.08] dark:bg-white/[0.04]"
                            >
                              <X size={13} /> Decline
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    )}

                    <div style={{ fontSize: 12, fontFamily: 'Outfit, sans-serif', color: 'var(--text-muted)', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                      {new Date(n.createdAt).toLocaleDateString('en-IN')}
                      {!n.isRead && <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent-primary)', boxShadow: '0 0 10px var(--accent-primary)' }} />}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <Separator className="bg-white/[0.05]" />
        <div style={{ padding: 24, textAlign: 'center' }}>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-11 w-full border-white/10 bg-white/[0.03] text-sm text-[var(--text-secondary)] dark:border-white/10 dark:bg-white/[0.03]"
          >
            View Notification Settings
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
