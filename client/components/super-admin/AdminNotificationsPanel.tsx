'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  Bell,
  CheckCircle2,
  Eye,
  KeyRound,
  Pencil,
  PlusCircle,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  adminApi,
  AdminNotificationFilter,
  AdminNotificationItem,
} from '@/lib/api';
import { formatTimeAgo } from '@/lib/format';
import { pushWithLoader } from '@/lib/urlNav';
import { useRealtimeEvent } from '@/lib/realtime-context';
import { getErrorMessage, runOptimistic } from '@/lib/optimistic';
import { useToast } from '@/components/Toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

const ADMIN_NOTIFICATION_CHUNK_SIZE = 20;

const FILTER_OPTIONS: Array<{ key: AdminNotificationFilter; label: string }> = [
  { key: 'all', label: 'All Activity' },
  { key: 'auth', label: 'Auth' },
  { key: 'changes', label: 'CRUD Changes' },
];

interface AdminNotificationsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onUnreadChange?: (count: number) => void;
}

export default function AdminNotificationsPanel({
  isOpen,
  onClose,
  onUnreadChange,
}: AdminNotificationsPanelProps) {
  const router = useRouter();
  const toast = useToast();
  const [notifications, setNotifications] = useState<AdminNotificationItem[]>([]);
  const [filter, setFilter] = useState<AdminNotificationFilter>('all');
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const startTimer = setTimeout(() => {
      if (active) setLoading(true);
    }, 0);

    adminApi
      .getNotifications({
        page: 1,
        limit: ADMIN_NOTIFICATION_CHUNK_SIZE,
        filter,
      })
      .then((res) => {
        if (active && res.success) {
          setNotifications(res.notifications);
          setPage(res.page || 1);
          setHasMore(Boolean(res.hasMore));
          setUnreadCount(res.unreadCount);
          onUnreadChange?.(res.unreadCount);
        }
      })
      .catch((err) => {
        if (active) {
          toast(getErrorMessage(err, 'Failed to load activity notifications'), 'error');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      clearTimeout(startTimer);
    };
  }, [isOpen, filter, onUnreadChange, toast]);

  useRealtimeEvent('admin:activity', (payload) => {
    if (!isOpen) return;
    const category = String(payload.category || 'UPDATE').toUpperCase() as AdminNotificationItem['category'];
    if (filter === 'auth' && category !== 'AUTH') return;
    if (filter === 'changes' && category === 'AUTH') return;

    const incoming: AdminNotificationItem = {
      _id: String(payload._id || `rt-${Date.now()}`),
      user: null,
      userName: payload.userName ? String(payload.userName) : null,
      userEmail: payload.userEmail ? String(payload.userEmail) : null,
      method: String(payload.method || 'POST'),
      category,
      actionLabel: String(payload.actionLabel || 'User Activity'),
      path: String(payload.path || '/api'),
      statusCode: Number(payload.statusCode) || 200,
      ip: null,
      outcomeMessage: payload.outcomeMessage ? String(payload.outcomeMessage) : null,
      impersonatedBy: null,
      createdAt: String(payload.createdAt || new Date().toISOString()),
      isRead: false,
    };

    setNotifications((prev) => {
      if (prev.some((item) => item._id === incoming._id)) return prev;
      return [incoming, ...prev];
    });
    setUnreadCount((prev) => {
      const next = prev + 1;
      onUnreadChange?.(next);
      return next;
    });
  });

  const handleViewMore = async () => {
    if (loadingMore || !hasMore) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const res = await adminApi.getNotifications({
        page: nextPage,
        limit: ADMIN_NOTIFICATION_CHUNK_SIZE,
        filter,
      });
      if (res.success) {
        setNotifications((prev) => {
          const seen = new Set(prev.map((item) => item._id));
          const appended = res.notifications.filter((item) => !seen.has(item._id));
          return [...prev, ...appended];
        });
        setPage(res.page || nextPage);
        setHasMore(Boolean(res.hasMore));
      }
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to load more notifications'), 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleMarkAllRead = () => {
    void runOptimistic({
      snapshot: () => ({ prevNotifications: notifications, prevUnread: unreadCount }),
      apply: () => {
        setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
        setUnreadCount(0);
        onUnreadChange?.(0);
      },
      commit: () => adminApi.markNotificationsRead(),
      rollback: (snap) => {
        setNotifications(snap.prevNotifications);
        setUnreadCount(snap.prevUnread);
        onUnreadChange?.(snap.prevUnread);
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to mark notifications as read'), 'error');
      },
    });
  };

  const handleItemClick = (item: AdminNotificationItem) => {
    onClose();
    const targetUserId = item.user?._id;
    pushWithLoader(
      router,
      targetUserId ? `/admin/activity?userId=${encodeURIComponent(targetUserId)}` : '/admin/activity',
    );
  };

  return (
    <Sheet open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="tf-glass-sheet-right gap-0 border-l border-white/75 text-ink outline-none data-[side=right]:w-[30rem] data-[side=right]:max-w-full data-[side=right]:sm:max-w-[30rem] dark:border-white/15 dark:text-white"
      >
        {/* Header */}
        <SheetHeader className="flex-row items-center justify-between gap-0 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-full border border-white/75 bg-white/60 text-primary shadow-xs backdrop-blur-md dark:border-white/20 dark:bg-white/12 dark:text-blue-200">
              <Bell size={16} />
            </div>
            <div>
              <SheetTitle className="text-base font-semibold tracking-tight text-ink dark:text-white">
                Platform Activity Feed
              </SheetTitle>
              <p className="text-[0.7857rem] text-ink-muted dark:text-blue-100/70">
                All user actions &amp; authentication events
              </p>
            </div>
          </div>
          <SheetClose
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Close platform activity feed"
                className="rounded-full border border-white/75 bg-white/55 text-ink-muted shadow-xs backdrop-blur-md hover:bg-white/85 hover:text-ink dark:border-white/18 dark:bg-white/12 dark:text-slate-100 dark:hover:bg-white/22 dark:hover:text-white"
              />
            }
          >
            <X size={16} />
          </SheetClose>
        </SheetHeader>
        <Separator className="bg-black/8 dark:bg-white/12" />

        {/* Filter Pills + Mark Read */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3 pb-1">
          <div className="flex items-center gap-1.5">
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setFilter(opt.key)}
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-medium transition-all',
                    active
                      ? 'bg-white font-semibold text-slate-900 shadow-xs dark:bg-blue-600 dark:text-white'
                      : 'border border-white/65 bg-white/40 text-ink-muted hover:bg-white/70 hover:text-ink dark:border-white/14 dark:bg-white/8 dark:text-blue-100/80 dark:hover:bg-white/15',
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          {unreadCount > 0 && (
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

        {/* Content */}
        <div className="tf-glass-sheet-right-scroll flex-1 overflow-y-auto p-4 pt-2.5">
          <div className="flex flex-col gap-2.5">
            {loading ? (
              <div className="py-10 text-center text-sm text-ink-muted dark:text-blue-100/70">
                Loading platform activity…
              </div>
            ) : notifications.length === 0 ? (
              <div className="tf-empty rounded-2xl border border-white/65 bg-white/40 py-10 backdrop-blur-md dark:border-white/14 dark:bg-white/[0.06]">
                <Bell size={36} strokeWidth={1.5} className="text-ink-muted dark:text-blue-100/60" />
                <span>No activity notifications yet</span>
              </div>
            ) : (
              notifications.map((item) => {
                const actorName = item.user?.name || item.userName || item.userEmail || 'Visitor';
                const isError = item.statusCode >= 400;
                let Icon = Activity;
                let iconColor = 'var(--color-primary)';

                if (isError) {
                  Icon = ShieldAlert;
                  iconColor = 'var(--color-danger)';
                } else if (item.category === 'AUTH') {
                  Icon = KeyRound;
                  iconColor = 'var(--color-primary)';
                } else if (item.category === 'CREATE') {
                  Icon = PlusCircle;
                  iconColor = 'var(--color-success)';
                } else if (item.category === 'UPDATE') {
                  Icon = Pencil;
                  iconColor = 'var(--color-warning)';
                } else if (item.category === 'DELETE') {
                  Icon = Trash2;
                  iconColor = 'var(--color-danger)';
                } else if (item.category === 'READ') {
                  Icon = Eye;
                  iconColor = 'var(--color-text-muted)';
                }

                const timeLabel = formatTimeAgo(item.createdAt) || new Date(item.createdAt).toLocaleTimeString('en-IN');

                return (
                  <div
                    key={item._id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleItemClick(item)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleItemClick(item);
                      }
                    }}
                    className={cn(
                      'flex cursor-pointer gap-3 rounded-2xl border p-3.5 backdrop-blur-md transition-all duration-150 focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none dark:focus-visible:ring-white/30',
                      !item.isRead
                        ? 'border-white/85 bg-white/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_8px_22px_rgba(37,99,235,0.09)] ring-1 ring-primary/15 hover:bg-white/90 dark:border-blue-300/30 dark:bg-blue-500/18 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_8px_24px_rgba(37,99,235,0.22)] dark:ring-blue-400/20 dark:hover:bg-blue-500/26'
                        : 'border-white/65 bg-white/42 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] hover:border-white/85 hover:bg-white/65 dark:border-white/14 dark:bg-white/[0.06] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.10)] dark:hover:border-white/25 dark:hover:bg-white/[0.12]',
                    )}
                  >
                    <div className="relative shrink-0 self-start">
                      <Avatar size="lg" className="ring-2 ring-white/75 after:hidden dark:ring-white/20">
                        {item.user?.avatar && <AvatarImage src={item.user.avatar} alt={actorName} />}
                        <AvatarFallback className="bg-primary/12 text-sm font-semibold text-primary dark:bg-white/15 dark:text-white">
                          {actorName[0]?.toUpperCase() || 'U'}
                        </AvatarFallback>
                      </Avatar>
                      <div className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full border border-white/85 bg-white/90 shadow-xs backdrop-blur-md dark:border-white/25 dark:bg-slate-900/90">
                        <Icon size={10} color={iconColor} />
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="truncate text-[0.9643rem] font-semibold text-ink dark:text-white">
                          {actorName}
                        </span>
                        <Badge
                          variant={
                            isError
                              ? 'danger'
                              : item.category === 'AUTH'
                              ? 'default'
                              : item.category === 'DELETE'
                              ? 'danger'
                              : item.category === 'CREATE'
                              ? 'success'
                              : 'neutral'
                          }
                          className="h-5 px-2 text-[0.7143rem]"
                        >
                          {item.category}
                        </Badge>
                      </div>

                      <div className="mt-0.5 text-[0.9286rem] font-medium text-ink dark:text-blue-50">
                        {item.actionLabel}
                      </div>

                      {item.outcomeMessage && (
                        <div className="mt-0.5 line-clamp-2 text-[0.8571rem] text-ink-muted dark:text-blue-100/75">
                          {item.outcomeMessage}
                        </div>
                      )}

                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[0.7857rem] text-ink-muted dark:text-blue-100/65">
                        <span>{timeLabel}</span>
                        <span>· {item.statusCode}</span>
                        {item.ip && <span className="truncate">· {item.ip}</span>}
                        {!item.isRead && (
                          <span className="inline-flex items-center gap-1 text-primary dark:text-blue-300">
                            <span className="size-2 rounded-full bg-primary ring-4 ring-primary/20 dark:bg-blue-400 dark:ring-blue-400/25" />
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}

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
              pushWithLoader(router, '/admin/activity');
            }}
            className="w-full gap-2 rounded-full border-white/80 bg-white/60 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-md hover:bg-white/85 dark:border-white/18 dark:bg-white/12 dark:text-white dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] dark:hover:bg-white/20"
          >
            <CheckCircle2 size={15} />
            Open Full Activity &amp; IP Log
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
