'use client';
import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { X, Bell, AtSign, CheckCircle2, MessageSquare, Plus, UserPlus, Check, UserMinus, UserCheck, HandHeart } from 'lucide-react';
import { notificationsApi, projectsApi, Notification } from '../lib/api';
import { pushWithLoader } from '../lib/urlNav';
import { formatTimeAgo } from '../lib/format';
import { useRealtimeEvent } from '../lib/realtime-context';
import { useToast } from './Toast';
import { getErrorMessage, runOptimistic } from '../lib/optimistic';
import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface NotificationsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onUnreadChange?: (count: number) => void;
}

const NOTIFICATION_CHUNK_SIZE = 20;

export default function NotificationsPanel({ isOpen, onClose, onUnreadChange }: NotificationsPanelProps) {
  const router = useRouter();
  const toast = useToast();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [handledInvites, setHandledInvites] = useState<Record<string, 'accepted' | 'declined'>>({});

  const resolveUnreadCount = (items: Notification[], serverUnread?: number) =>
    typeof serverUnread === 'number' ? serverUnread : items.filter((n) => !n.isRead).length;

  const refreshLatestNotifications = useCallback(async () => {
    try {
      const res = await notificationsApi.list({ page: 1, limit: NOTIFICATION_CHUNK_SIZE });
      if (res.success) {
        setNotifications((prev) => {
          const latestIds = new Set(res.notifications.map((n) => n._id));
          const tail = prev.filter((n) => !latestIds.has(n._id));
          return [...res.notifications, ...tail];
        });
        if (typeof res.hasMore === 'boolean') {
          setHasMore((prevHasMore) => prevHasMore || Boolean(res.hasMore));
        }
        onUnreadChange?.(resolveUnreadCount(res.notifications, res.unreadCount));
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
    notificationsApi.list({ page: 1, limit: NOTIFICATION_CHUNK_SIZE })
      .then((res) => {
        if (active && res.success) {
          setNotifications(res.notifications);
          setPage(res.page || 1);
          setHasMore(Boolean(res.hasMore));
          onUnreadChange?.(resolveUnreadCount(res.notifications, res.unreadCount));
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

  const handleViewMore = async () => {
    if (loadingMore || !hasMore) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const res = await notificationsApi.list({ page: nextPage, limit: NOTIFICATION_CHUNK_SIZE });
      if (res.success) {
        setNotifications((prev) => {
          const seen = new Set(prev.map((n) => n._id));
          const appended = res.notifications.filter((n) => !seen.has(n._id));
          return [...prev, ...appended];
        });
        setPage(res.page || nextPage);
        setHasMore(Boolean(res.hasMore));
        onUnreadChange?.(resolveUnreadCount(res.notifications, res.unreadCount));
      }
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to load more notifications'), 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  useRealtimeEvent('notification:new', () => {
    if (isOpen) {
      void refreshLatestNotifications();
    }
  });

  useRealtimeEvent('notifications:released', () => {
    if (isOpen) {
      void refreshLatestNotifications();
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
        className="tf-glass-sheet-right gap-0 border-l border-white/75 text-ink outline-none data-[side=right]:w-[29.2857rem] data-[side=right]:max-w-full data-[side=right]:sm:max-w-[29.2857rem] dark:border-white/15 dark:text-white"
      >
        {/* Header */}
        <SheetHeader className="flex-row items-center justify-between gap-0 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-full border border-white/75 bg-white/60 text-primary shadow-xs backdrop-blur-md dark:border-white/20 dark:bg-white/12 dark:text-blue-200">
              <Bell size={16} />
            </div>
            <SheetTitle className="text-base font-semibold tracking-tight text-ink dark:text-white">
              Activity Feed
            </SheetTitle>
          </div>
          <SheetClose
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Close activity feed"
                className="rounded-full border border-white/75 bg-white/55 text-ink-muted shadow-xs backdrop-blur-md hover:bg-white/85 hover:text-ink dark:border-white/18 dark:bg-white/12 dark:text-slate-100 dark:hover:bg-white/22 dark:hover:text-white"
              />
            }
          >
            <X size={16} />
          </SheetClose>
        </SheetHeader>
        <Separator className="bg-black/8 dark:bg-white/12" />

        {/* Content */}
        <div className="tf-glass-sheet-right-scroll flex-1 overflow-y-auto p-4">
          <div className="mb-3 flex items-center justify-between px-1.5">
            <span className="text-xs font-semibold tracking-wider text-ink-muted uppercase dark:text-blue-100/70">
              Recent
            </span>
            {notifications.some(n => !n.isRead) && (
              <Button
                type="button"
                variant="link"
                size="xs"
                onClick={handleMarkAllRead}
                className="h-auto px-0 text-xs font-medium text-primary dark:text-blue-300"
              >
                Mark all as read
              </Button>
            )}
          </div>

          <div className="flex flex-col gap-2.5">
            {loading ? (
              <div className="py-8 text-center text-sm text-ink-muted dark:text-blue-100/70">
                Loading...
              </div>
            ) : notifications.length === 0 ? (
              <div className="tf-empty rounded-2xl border border-white/65 bg-white/40 py-10 backdrop-blur-md dark:border-white/14 dark:bg-white/[0.06]">
                <Bell size={38} strokeWidth={1.5} className="text-ink-muted dark:text-blue-100/60" />
                <span>You&apos;re all caught up!</span>
              </div>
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

              const timeLabel = formatTimeAgo(n.createdAt) || new Date(n.createdAt).toLocaleDateString('en-IN');

              return (
                <div
                  key={n._id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleNotificationClick(n)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleNotificationClick(n);
                    }
                  }}
                  className={cn(
                    'flex cursor-pointer gap-3 rounded-2xl border p-3.5 backdrop-blur-md transition-all duration-150 focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none dark:focus-visible:ring-white/30',
                    !n.isRead
                      ? 'border-white/85 bg-white/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_8px_22px_rgba(37,99,235,0.09)] ring-1 ring-primary/15 hover:bg-white/90 dark:border-blue-300/30 dark:bg-blue-500/18 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_8px_24px_rgba(37,99,235,0.22)] dark:ring-blue-400/20 dark:hover:bg-blue-500/26'
                      : 'border-white/65 bg-white/42 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] hover:border-white/85 hover:bg-white/65 dark:border-white/14 dark:bg-white/[0.06] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.10)] dark:hover:border-white/25 dark:hover:bg-white/[0.12]',
                  )}
                >
                  <div className="relative shrink-0 self-start">
                    <Avatar size="lg" className="ring-2 ring-white/75 after:hidden dark:ring-white/20">
                      {n.sender?.avatar && <AvatarImage src={n.sender.avatar} alt={userName} />}
                      <AvatarFallback className="bg-primary/12 text-sm font-semibold text-primary dark:bg-white/15 dark:text-white">
                        {n.sender?.name?.[0]?.toUpperCase() || 'S'}
                      </AvatarFallback>
                    </Avatar>
                    <div className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full border border-white/85 bg-white/90 shadow-xs backdrop-blur-md dark:border-white/25 dark:bg-slate-900/90">
                      <Icon size={10} color={color} />
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div
                      className={cn(
                        'text-[0.9643rem] leading-relaxed',
                        !n.isRead ? 'text-ink dark:text-white' : 'text-ink-muted dark:text-blue-100/80',
                      )}
                    >
                      <span className="font-semibold text-ink dark:text-white">{userName}</span>{' '}
                      {isJoined && n.text ? n.text.replace(/\s*Please accept or decline the invitation\.?/gi, '').trim() : n.text}
                    </div>

                    {n.type === 'invitation' && (
                      <div className="mt-2.5">
                        {isJoined ? (
                          <Badge variant="success" className="gap-1">
                            <Check size={12} strokeWidth={2.5} /> Joined
                          </Badge>
                        ) : isDeclined ? (
                          <Badge variant="neutral" className="gap-1">
                            <X size={12} /> Invitation declined
                          </Badge>
                        ) : isExpired ? (
                          <Badge variant="neutral">
                            Invitation no longer active
                          </Badge>
                        ) : invId ? (
                          <div className="flex flex-wrap gap-2">
                            <Button
                              type="button"
                              size="sm"
                              className="rounded-full"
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
                              className="rounded-full border-white/75 bg-white/60 backdrop-blur-md hover:bg-white dark:border-white/20 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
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

                    <div className="mt-1.5 flex items-center gap-2 text-[0.8214rem] text-ink-muted dark:text-blue-100/65">
                      <span>{timeLabel}</span>
                      {!n.isRead && (
                        <span className="size-2 rounded-full bg-primary ring-4 ring-primary/20 dark:bg-blue-400 dark:ring-blue-400/25" />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            {hasMore && !loading && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loadingMore}
                onClick={() => void handleViewMore()}
                className="mt-1 w-full rounded-full border-white/80 bg-white/55 text-xs font-medium text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] backdrop-blur-md hover:bg-white/80 dark:border-white/18 dark:bg-white/10 dark:text-white dark:hover:bg-white/18"
              >
                {loadingMore ? 'Loading more…' : 'View more'}
              </Button>
            )}
          </div>
        </div>

        {/* Footer */}
        <Separator className="bg-black/8 dark:bg-white/12" />
        <div className="p-4 pb-[calc(1.1429rem+env(safe-area-inset-bottom))]">
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => {
              onClose();
              pushWithLoader(router, '/settings?tab=preferences');
            }}
            className="w-full rounded-full border-white/80 bg-white/60 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-md hover:bg-white/85 dark:border-white/18 dark:bg-white/12 dark:text-white dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] dark:hover:bg-white/20"
          >
            View Notification Settings
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
