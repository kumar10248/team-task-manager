'use client';
import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { X, Bell, AtSign, CheckCircle2, MessageSquare, Plus, UserPlus, Check, UserMinus, UserCheck, HandHeart } from 'lucide-react';
import { notificationsApi, projectsApi, Notification } from '../lib/api';
import { pushWithLoader } from '../lib/urlNav';
import { useRealtimeEvent } from '../lib/realtime-context';
import { useToast } from './Toast';
import { getErrorMessage, runOptimistic } from '../lib/optimistic';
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

  useRealtimeEvent('notifications:released', () => {
    if (isOpen) {
      void refreshNotifications();
    }
  });

  const handleMarkAllRead = () => {
    void runOptimistic({
      snapshot: () => ({
        notifications,
        unread: notifications.filter((n) => !n.isRead).length,
      }),
      apply: () => {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        onUnreadChange?.(0);
      },
      commit: () => notificationsApi.markAsRead(),
      rollback: (snap) => {
        setNotifications(snap.notifications);
        onUnreadChange?.(snap.unread);
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to mark notifications as read'), 'error');
      },
    });
  };

  const handleNotificationClick = (n: Notification) => {
    if (!n.isRead) {
      void runOptimistic({
        snapshot: () => ({
          notifications,
          unread: notifications.filter((item) => !item.isRead).length,
        }),
        apply: (snap) => {
          setNotifications((prev) => prev.map((notif) => (notif._id === n._id ? { ...notif, isRead: true } : notif)));
          onUnreadChange?.(Math.max(0, snap.unread - 1));
        },
        commit: () => notificationsApi.markAsRead([n._id]),
        rollback: (snap) => {
          setNotifications(snap.notifications);
          onUnreadChange?.(snap.unread);
        },
      });
    }
    const pid = typeof n.project === 'object' && n.project ? n.project._id : (typeof n.project === 'string' ? n.project : null);
    if (pid) {
      onClose();
      pushWithLoader(router, `/projects/${pid}`);
    }
  };

  const handleAcceptInvite = (invitationId: string, notifId: string) => {
    void runOptimistic({
      snapshot: () => ({
        notifications,
        handledInvites,
        unread: notifications.filter((n) => !n.isRead).length,
      }),
      apply: (snap) => {
        const nextNotifications = snap.notifications.map((n) => {
          const thisInvId = typeof n.invitation === 'object' && n.invitation ? n.invitation._id : n.invitation;
          if (n._id === notifId || thisInvId === invitationId) {
            return {
              ...n,
              isRead: true,
              isJoined: true,
              invitationStatus: 'accepted' as const,
              text: n.text ? n.text.replace(/\s*Please accept or decline the invitation\.?/gi, '').trim() : n.text,
            };
          }
          return n;
        });
        setHandledInvites((prev) => ({ ...prev, [invitationId]: 'accepted' }));
        setNotifications(nextNotifications);
        onUnreadChange?.(nextNotifications.filter((item) => !item.isRead).length);
      },
      commit: () => projectsApi.acceptInvitation(invitationId),
      rollback: (snap) => {
        setNotifications(snap.notifications);
        setHandledInvites(snap.handledInvites);
        onUnreadChange?.(snap.unread);
      },
      onSuccess: (res) => {
        toast(res.message || 'Invitation accepted! You are now a member.', 'success');
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to accept invitation'), 'error');
      },
    });
  };

  const handleDeclineInvite = (invitationId: string, notifId: string) => {
    void runOptimistic({
      snapshot: () => ({
        notifications,
        handledInvites,
        unread: notifications.filter((n) => !n.isRead).length,
      }),
      apply: (snap) => {
        const nextNotifications = snap.notifications.map((n) => {
          const thisInvId = typeof n.invitation === 'object' && n.invitation ? n.invitation._id : n.invitation;
          if (n._id === notifId || thisInvId === invitationId) {
            return { ...n, isRead: true, isJoined: false, invitationStatus: 'declined' as const };
          }
          return n;
        });
        setHandledInvites((prev) => ({ ...prev, [invitationId]: 'declined' }));
        setNotifications(nextNotifications);
        onUnreadChange?.(nextNotifications.filter((item) => !item.isRead).length);
      },
      commit: () => projectsApi.declineInvitation(invitationId),
      rollback: (snap) => {
        setNotifications(snap.notifications);
        setHandledInvites(snap.handledInvites);
        onUnreadChange?.(snap.unread);
      },
      onSuccess: () => {
        toast('Invitation declined', 'success');
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to decline invitation'), 'error');
      },
    });
  };

  return (
    <Sheet open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="gap-0 border-l-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] shadow-[var(--shadow-popover)] outline-none data-[side=right]:w-[400px] data-[side=right]:max-w-full data-[side=right]:sm:max-w-[400px]"
      >
        {/* Header */}
        <SheetHeader className="flex-row items-center justify-between gap-0 px-6 py-4">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--color-primary-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Bell size={16} color="var(--color-primary)" />
            </div>
            <SheetTitle style={{ fontSize: 16, color: 'var(--color-text)', fontWeight: 600 }}>Activity Feed</SheetTitle>
          </div>
          <SheetClose
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close activity feed"
                className="text-[var(--color-text-muted)]"
              />
            }
          >
            <X size={18} />
          </SheetClose>
        </SheetHeader>
        <Separator className="bg-[var(--color-border)]" />

        {/* Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, padding: '0 8px' }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--color-text-muted)' }}>Recent</span>
            {notifications.some(n => !n.isRead) && (
              <Button
                type="button"
                variant="link"
                size="xs"
                onClick={handleMarkAllRead}
                className="h-auto px-0 text-xs font-medium text-[var(--color-primary)]"
              >
                Mark all as read
              </Button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {loading ? (
              <div style={{ textAlign: 'center', padding: '24px', color: 'var(--color-text-muted)', fontSize: 14 }}>Loading...</div>
            ) : notifications.length === 0 ? (
              <div className="tf-empty"><Bell size={40} strokeWidth={1.5} color="var(--color-text-muted)" />You&apos;re all caught up!</div>
            ) : notifications.map((n) => {
              const userName = n.sender?.name || 'System';
              let Icon = Bell;
              let color = 'var(--color-text-muted)';
              if (n.type === 'mention') { Icon = AtSign; color = 'var(--color-primary)'; }
              if (n.type === 'assignment') { Icon = Plus; color = 'var(--color-warning)'; }
              if (n.type === 'status') { Icon = CheckCircle2; color = 'var(--color-success)'; }
              if (n.type === 'comment') { Icon = MessageSquare; color = 'var(--color-text-muted)'; }
              if (n.type === 'invitation') { Icon = UserPlus; color = 'var(--color-primary)'; }
              if (n.type === 'kudos') { Icon = HandHeart; color = 'var(--color-warning)'; }
              if (n.type === 'system') {
                if (n.text.includes('removed')) {
                  Icon = UserMinus;
                  color = 'var(--color-danger)';
                } else if (n.text.includes('joined') || n.text.includes('accepted') || n.text.includes('added')) {
                  Icon = UserCheck;
                  color = 'var(--color-success)';
                } else {
                  Icon = Bell;
                  color = 'var(--color-primary)';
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
                    display: 'flex', gap: 12, padding: 12, borderRadius: 8, cursor: 'pointer', transition: 'background-color 0.15s ease',
                    background: !n.isRead ? 'var(--color-primary-soft)' : 'var(--color-surface)',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = !n.isRead ? 'var(--color-primary-soft)' : 'var(--color-bg)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = !n.isRead ? 'var(--color-primary-soft)' : 'var(--color-surface)'; }}
                >
                  <div style={{ position: 'relative', flexShrink: 0, alignSelf: 'flex-start' }}>
                    <Avatar size="lg" className="after:hidden">
                      {n.sender?.avatar && <AvatarImage src={n.sender.avatar} alt={userName} />}
                      <AvatarFallback
                        className="bg-[var(--color-neutral-soft)] text-sm font-semibold text-heading"
                      >
                        {n.sender?.name?.[0]?.toUpperCase() || 'S'}
                      </AvatarFallback>
                    </Avatar>
                    <div style={{ position: 'absolute', bottom: -4, right: -4, width: 20, height: 20, borderRadius: '50%', background: 'var(--color-surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid var(--color-border)' }}>
                      <Icon size={10} color={color} />
                    </div>
                  </div>

                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, color: !n.isRead ? 'var(--color-text)' : 'var(--color-text-muted)', lineHeight: 1.5 }}>
                      <span style={{ fontWeight: 600, color: 'var(--color-text)' }}>{userName}</span>{' '}
                      {isJoined && n.text ? n.text.replace(/\s*Please accept or decline the invitation\.?/gi, '').trim() : n.text}
                    </div>

                    {n.type === 'invitation' && (
                      <div style={{ marginTop: 8 }}>
                        {isJoined ? (
                          <Badge
                            variant="success"
                            className="gap-1"
                          >
                            <Check size={12} strokeWidth={2.5} /> Joined
                          </Badge>
                        ) : isDeclined ? (
                          <Badge
                            variant="neutral"
                            className="gap-1"
                          >
                            <X size={12} /> Invitation declined
                          </Badge>
                        ) : isExpired ? (
                          <Badge
                            variant="neutral"
                          >
                            Invitation no longer active
                          </Badge>
                        ) : invId ? (
                          <div style={{ display: 'flex', gap: 8 }}>
                            <Button
                              type="button"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAcceptInvite(invId, n._id);
                              }}
                            >
                              <Check size={14} strokeWidth={2.5} /> Accept &amp; Join
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeclineInvite(invId, n._id);
                              }}
                            >
                              <X size={14} /> Decline
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    )}

                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
                      {new Date(n.createdAt).toLocaleDateString('en-IN')}
                      {!n.isRead && <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--color-primary)' }} />}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <Separator className="bg-[var(--color-border)]" />
        <div style={{ padding: 16, textAlign: 'center' }}>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="w-full"
          >
            View Notification Settings
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
