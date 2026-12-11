'use client';
import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '../lib/auth-context';
import { authApi, notificationsApi, AppPageKey } from '../lib/api';
import { hasPageAccess } from '../lib/pageAccess';
import { getSubscriptionDisplayMeta } from '../lib/subscriptionMeta';
import { useRealtimeEvent } from '../lib/realtime-context';
import { usePersistedSidebarCollapse } from '../lib/sidebarCollapse';
import {
  LayoutDashboard, FolderKanban, CheckSquare, Settings, LogOut,
  Bell, LucideIcon, Search, Video, CreditCard,
  Sparkles, Menu, X, Clock, ChevronLeft, ChevronRight, Loader2
} from 'lucide-react';
import NotificationsPanel from './NotificationsPanel';
import CommandPalette from './CommandPalette';
import { useToast } from './Toast';
import { Button } from '@/components/ui/button';
import Logo from '@/components/brand/Logo';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';

interface NavItem { key: AppPageKey; label: string; href: string; icon: LucideIcon }

const nav: NavItem[] = [
  { key: 'dashboard',  label: 'Dashboard',  href: '/dashboard',  icon: LayoutDashboard },
  { key: 'projects',   label: 'Projects',   href: '/projects',   icon: FolderKanban },
  { key: 'tasks',      label: 'My Tasks',   href: '/tasks',      icon: CheckSquare },
  { key: 'attendance', label: 'Attendance', href: '/attendance', icon: Clock },
  { key: 'meetings',   label: 'Meetings',   href: '/meetings',   icon: Video },
  { key: 'billing',    label: 'Billing',    href: '/billing',    icon: CreditCard },
  { key: 'settings',   label: 'Settings',   href: '/settings',   icon: Settings },
];

const NAV_GROUPS: Array<{ label: string; keys: AppPageKey[] }> = [
  { label: 'Workspace', keys: ['dashboard', 'projects', 'tasks'] },
  { label: 'Team',      keys: ['attendance', 'meetings'] },
  { label: 'Account',   keys: ['billing', 'settings'] },
];

/** Destinations eligible for the phone bottom bar, in priority order. */
const TAB_KEYS: AppPageKey[] = ['dashboard', 'projects', 'tasks', 'meetings', 'attendance'];
const TAB_LABELS: Record<string, string> = { '/dashboard': 'Home', '/tasks': 'Tasks' };

const SIDEBAR_COLLAPSE_KEY = 'karyoflow:sidebarCollapsed';

export default function Sidebar() {
  const { user, logout, setUser, subscription, isCoveredByAdmin, ownedProjectsCount, isImpersonating } = useAuth();
  const toast = useToast();
  const pathname = usePathname();
  const [notifsOpen, setNotifsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { collapsed, animateWidth, toggleCollapsed } = usePersistedSidebarCollapse(SIDEBAR_COLLAPSE_KEY);
  const [unreadCount, setUnreadCount] = useState(0);
  const [clockBusy, setClockBusy] = useState(false);
  const clockLockRef = useRef(false);
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!user) return;
    let active = true;
    notificationsApi.list({ page: 1, limit: 20 })
      .then((res) => {
        if (active && res.success) {
          setUnreadCount(typeof res.unreadCount === 'number' ? res.unreadCount : res.notifications.filter((n) => !n.isRead).length);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  useRealtimeEvent('notification:new', () => {
    setUnreadCount((prev) => prev + 1);
  });

  // Notifications held during focus mode arrive together.
  useRealtimeEvent('notifications:released', (payload) => {
    const count = Number(payload.count) || 0;
    if (count > 0) setUnreadCount((prev) => prev + count);
  });

  const subMeta = getSubscriptionDisplayMeta(subscription, user?.accessScope);
  const isTrialing = Boolean(
    subscription?.status === 'trialing' &&
    !subMeta.isCustomGrant &&
    !subMeta.isManualGrant &&
    ownedProjectsCount > 0 &&
    !isCoveredByAdmin &&
    !user?.isSuperAdmin
  );

  const daysRemaining = subscription?.daysRemaining !== undefined
    ? Math.max(0, subscription.daysRemaining)
    : (subscription?.currentPeriodEnd
        ? Math.max(0, Math.ceil((new Date(subscription.currentPeriodEnd).getTime() - now) / (1000 * 60 * 60 * 24)))
        : 14);

  const endDate = subscription?.currentPeriodEnd ? new Date(subscription.currentPeriodEnd) : null;
  const formattedEndDate = endDate
    ? endDate.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })
    : '';

  const isUrgent = daysRemaining <= 3;
  const percentUsed = Math.min(100, Math.max(0, Math.round(((14 - daysRemaining) / 14) * 100)));

  useEffect(() => {
    if (!user?.isClockedIn || !user?.lastClockIn) return;
    const interval = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(interval);
  }, [user?.isClockedIn, user?.lastClockIn]);

  // Close mobile drawer on route change
  useEffect(() => {
    const timer = setTimeout(() => setMobileOpen(false), 0);
    return () => clearTimeout(timer);
  }, [pathname]);

  let durationStr = '';
  if (user?.isClockedIn && user?.lastClockIn) {
    const clockInTime = new Date(user.lastClockIn).getTime();
    const elapsedMs = Math.max(0, now - clockInTime);
    const totalMinutes = Math.floor(elapsedMs / 60000);
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    durationStr = hours >= 14 ? '14h cap' : `${hours}h ${mins}m`;
  }

  const visibleNav = nav.filter((item) => hasPageAccess(user, item.key));
  const isActive = (href: string) => pathname === href || (href !== '/dashboard' && pathname.startsWith(href));
  const unreadLabel = unreadCount > 9 ? '9+' : String(unreadCount);
  const openSearch = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }));

  // Phone bottom bar: the first four allowed primary destinations, plus "More" for the full drawer.
  const tabItems = TAB_KEYS
    .map((key) => visibleNav.find((item) => item.key === key))
    .filter((item): item is NavItem => Boolean(item))
    .slice(0, 4);

  // Bottom dock: a glass highlight glides to the tapped tab right away, then settles on the active route.
  const [pendingTab, setPendingTab] = useState<{ href: string; from: string } | null>(null);
  const [dockGlider, setDockGlider] = useState<{ left: number; top: number; width: number; height: number; instant: boolean } | null>(null);
  const dockRef = useRef<HTMLElement | null>(null);
  const dockTabRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const activeTabHref = tabItems.find((item) => isActive(item.href))?.href ?? null;
  const dockTarget = pendingTab && pendingTab.from === pathname ? pendingTab.href : activeTabHref;

  useLayoutEffect(() => {
    const place = () => {
      const el = dockTarget ? dockTabRefs.current[dockTarget] : null;
      if (!el || el.offsetWidth === 0) {
        setDockGlider(null);
        return;
      }
      setDockGlider((prev) => ({
        left: el.offsetLeft,
        top: el.offsetTop,
        width: el.offsetWidth,
        height: el.offsetHeight,
        instant: prev === null,
      }));
    };
    place();
    const dock = dockRef.current;
    if (!dock || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(place);
    observer.observe(dock);
    return () => observer.disconnect();
  }, [dockTarget]);

  const toggleClock = async () => {
    if (clockLockRef.current || clockBusy || !user) return;
    clockLockRef.current = true;
    setClockBusy(true);
    const wasClockedIn = Boolean(user.isClockedIn);
    try {
      const res = wasClockedIn ? await authApi.clockOut() : await authApi.clockIn();
      if (res.success && setUser) {
        setUser(res.user);
        toast(wasClockedIn ? 'Clocked out' : 'Clocked in');
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update attendance', 'error');
    } finally {
      clockLockRef.current = false;
      setClockBusy(false);
    }
  };

  const bellButton = (inSidebar: boolean, onClick: () => void) => (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      onClick={onClick}
      aria-label={unreadCount > 0 ? `Open notifications (${unreadCount} unread)` : 'Open notifications'}
      title="Notifications"
      className={cn(
        'relative rounded-full',
        inSidebar
          ? 'border border-[var(--tf-glass-edge)] bg-white/50 text-ink-muted backdrop-blur-md hover:bg-white/80 hover:text-ink dark:border-white/20 dark:bg-white/12 dark:text-slate-100 dark:hover:bg-white/22 dark:hover:text-white'
          : 'border border-white/75 bg-white/55 text-ink-muted shadow-xs backdrop-blur-md hover:bg-white/85 hover:text-ink dark:border-white/18 dark:bg-white/12 dark:text-slate-100 dark:hover:bg-white/22 dark:hover:text-white',
      )}
    >
      <Bell size={16} />
      {unreadCount > 0 && (
        <span
          className={cn(
            'absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[0.7143rem] font-semibold leading-none text-white ring-2',
            inSidebar ? 'ring-white/80 dark:ring-[#1c3259]' : 'ring-surface',
          )}
        >
          {unreadLabel}
        </span>
      )}
    </Button>
  );

  const userAvatar = (className?: string) => (
    <Avatar className={cn('ring-2 ring-white/60 after:hidden dark:ring-white/25', className)}>
      {user?.avatar && <AvatarImage src={user.avatar} alt={user.name} />}
      <AvatarFallback className="bg-brand text-sm font-semibold text-white">
        {user?.name?.[0]?.toUpperCase() ?? 'U'}
      </AvatarFallback>
    </Avatar>
  );

  const sidebarBody = (isDrawer: boolean, isCompact = false) => (
    <>
      {/* Logo Badge Header + Circular `<` Collapse Toggle */}
      <div
        className={cn(
          'flex items-center gap-2 pt-5 pb-4',
          isCompact ? 'flex-col justify-center gap-2.5 px-2.5' : 'justify-between px-4',
        )}
      >
        <Link
          href="/dashboard"
          onClick={() => isDrawer && setMobileOpen(false)}
          className={cn(
            'flex items-center gap-2.5 rounded-xl no-underline focus-visible:ring-3 focus-visible:ring-ring/30 dark:focus-visible:ring-white/40 focus-visible:outline-none',
          )}
          title="Karyoflow workspace"
        >
          <Logo size={isCompact ? 30 : 28} tone="auto" markOnly className="drop-shadow-xs" />
          {!isCompact && (
            <div className="min-w-0 leading-tight">
              <div className="text-[1.0714rem] font-semibold tracking-tight text-ink dark:text-white">Karyoflow</div>
              <div className="text-[0.7857rem] text-ink-muted dark:text-blue-100/75">Team workspace</div>
            </div>
          )}
        </Link>

        {isDrawer ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-full border border-[var(--tf-glass-edge)] bg-white/50 text-ink-muted backdrop-blur-md hover:bg-white/80 hover:text-ink dark:border-white/20 dark:bg-white/12 dark:text-slate-100 dark:hover:bg-white/22 dark:hover:text-white"
          >
            <X size={16} />
          </Button>
        ) : (
          <div className={cn('flex items-center', !isCompact && 'pr-2')}>
            {bellButton(true, () => setNotifsOpen(true))}
          </div>
        )}
      </div>

      {/* ⌘K Command Palette Pill Search */}
      <div className={cn('pb-3', isCompact ? 'px-2.5' : 'px-3.5')}>
        <button
          type="button"
          onClick={() => {
            if (isDrawer) setMobileOpen(false);
            openSearch();
          }}
          title="Quick search (⌘K)"
          aria-label="Quick search"
          className={cn(
            'flex h-10 w-full items-center rounded-full border border-white/75 bg-white/50 text-[0.9286rem] text-ink-muted shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] backdrop-blur-md transition-all hover:border-white hover:bg-white/75 hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none dark:border-white/18 dark:bg-white/10 dark:text-blue-100/80 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] dark:hover:border-white/30 dark:hover:bg-white/16 dark:hover:text-white dark:focus-visible:ring-white/30',
            isCompact ? 'justify-center px-0' : 'justify-between px-3.5',
          )}
        >
          <span className="flex items-center gap-2">
            <Search size={14} />
            {!isCompact && <span>Search…</span>}
          </span>
          {!isCompact && (
            <kbd className="rounded-full border border-black/10 bg-white/60 px-2 py-0.5 text-[0.7143rem] font-medium text-ink-muted dark:border-white/20 dark:bg-white/12 dark:text-blue-100/90">⌘K</kbd>
          )}
        </button>
      </div>

      {/* Glass Capsule Navigation */}
      <nav className={cn('flex flex-1 flex-col overflow-y-auto pb-3', isCompact ? 'px-2.5' : 'pl-3.5 pr-0')} aria-label="Main">
        {NAV_GROUPS.map((group) => {
          const items = visibleNav.filter((item) => group.keys.includes(item.key));
          if (items.length === 0) return null;
          return (
            <div key={group.label} className={isCompact ? 'pt-3' : 'pt-3.5'}>
              {!isCompact && (
                <div className="px-3.5 pb-1.5 text-[0.7857rem] font-semibold tracking-wider text-ink-muted/85 uppercase dark:text-blue-100/60">{group.label}</div>
              )}
              <div className="flex flex-col gap-1.5">
                {items.map(({ label, href, icon: Icon }) => {
                  const active = isActive(href);
                  return (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => isDrawer && setMobileOpen(false)}
                      aria-current={active ? 'page' : undefined}
                      aria-label={isCompact ? label : undefined}
                      title={isCompact ? label : undefined}
                      className={cn(
                        'relative flex h-10 items-center text-[0.9643rem] no-underline transition-all focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none dark:focus-visible:ring-white/30',
                        isCompact
                          ? active
                            ? 'justify-center rounded-full bg-white font-semibold text-slate-900 shadow-[0_6px_16px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,1)] dark:bg-gradient-to-b dark:from-blue-500 dark:to-blue-600 dark:text-white dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.34),0_6px_18px_rgba(37,99,235,0.48)]'
                            : 'justify-center rounded-full border border-white/60 bg-white/40 text-ink-muted backdrop-blur-md hover:bg-white/75 hover:text-ink dark:border-white/14 dark:bg-white/8 dark:text-slate-200 dark:hover:bg-white/16 dark:hover:text-white'
                          : active
                          ? 'tf-nav-pill-active gap-3 pl-4 pr-5'
                          : 'mr-3.5 gap-3 rounded-full border border-white/65 bg-white/45 px-4 font-medium text-ink-muted shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] backdrop-blur-md hover:border-white hover:bg-white/70 hover:text-ink dark:border-white/14 dark:bg-white/8 dark:text-slate-100/90 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] dark:hover:border-white/25 dark:hover:bg-white/14 dark:hover:text-white',
                      )}
                    >
                      <Icon size={17} className={active ? 'text-primary dark:text-white' : 'text-ink-muted dark:text-blue-100/80'} />
                      {!isCompact && <span className="truncate">{label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Persistent Free Trial Card */}
      {isTrialing && !isCompact && (
        <div className="mx-3.5 mb-2.5 rounded-2xl border border-white/75 bg-white/55 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-md dark:border-white/15 dark:bg-white/8 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-amber-400/40 bg-amber-400/20 text-amber-600 dark:text-amber-300">
                <Sparkles size={13} />
              </span>
              <div className="min-w-0 leading-tight">
                <div className="truncate text-xs font-semibold text-ink dark:text-white">Free trial</div>
                <div className="truncate text-[0.7857rem] text-ink-muted dark:text-blue-100/70">{daysRemaining}d left • {percentUsed}% used</div>
              </div>
            </div>

            <Link
              href="/billing"
              onClick={() => isDrawer && setMobileOpen(false)}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-amber-400 px-3 text-xs font-semibold text-slate-950 no-underline shadow-sm transition-colors hover:bg-amber-300 focus-visible:ring-3 focus-visible:ring-amber-400/50 focus-visible:outline-none"
            >
              Upgrade
            </Link>
          </div>

          <Progress
            value={percentUsed}
            aria-label="Trial period used"
            className={`mb-1.5 **:data-[slot=progress-track]:h-1.5 **:data-[slot=progress-track]:rounded-full **:data-[slot=progress-track]:bg-black/10 dark:**:data-[slot=progress-track]:bg-white/15 **:data-[slot=progress-indicator]:rounded-full ${
              isUrgent ? '**:data-[slot=progress-indicator]:bg-danger' : '**:data-[slot=progress-indicator]:bg-amber-400'
            }`}
          />

          <div className="text-[0.7857rem] text-ink-muted dark:text-blue-100/70">
            Ends on <strong className="font-medium text-ink dark:text-white">{formattedEndDate}</strong>
          </div>
        </div>
      )}

      {isTrialing && isCompact && (
        <div className="px-2.5 pb-2">
          <Link
            href="/billing"
            title={`Free trial: ${daysRemaining}d left — Upgrade plan`}
            aria-label={`Free trial (${daysRemaining} days left) — Upgrade plan`}
            className="flex h-10 w-full items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-sm transition-colors hover:bg-amber-300"
          >
            <Sparkles size={16} />
          </Link>
        </div>
      )}

      {/* Clock status */}
      {!isCompact ? (
        <div className="mx-3.5 mb-3 flex items-center justify-between gap-2 rounded-2xl border border-white/75 bg-white/50 py-2 pr-2 pl-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] backdrop-blur-md dark:border-white/15 dark:bg-white/8 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className={cn('size-2 shrink-0 rounded-full', user?.isClockedIn ? 'bg-teal ring-4 ring-teal/25' : 'bg-slate-400 dark:bg-slate-400')}
            />
            <div className="min-w-0 leading-tight">
              <div className="truncate text-[0.8929rem] font-medium text-ink dark:text-white">{user?.isClockedIn ? 'On the clock' : 'Off the clock'}</div>
              <div className="truncate text-[0.7857rem] text-ink-muted dark:text-blue-100/70">{user?.isClockedIn ? durationStr || '0h 0m' : 'Not clocked in'}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleClock}
            disabled={clockBusy}
            aria-busy={clockBusy}
            className={cn(
              'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-70 dark:focus-visible:ring-white/40',
              user?.isClockedIn
                ? 'border border-[var(--tf-glass-edge)] bg-white/70 text-ink hover:bg-white dark:border-white/20 dark:bg-white/14 dark:text-white dark:hover:bg-white/24'
                : 'bg-primary text-white shadow-sm hover:bg-brand-hover dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100',
            )}
          >
            {clockBusy && <Loader2 size={12} className="animate-spin" />}
            <span>{clockBusy ? 'Syncing…' : user?.isClockedIn ? 'Clock out' : 'Clock in'}</span>
          </button>
        </div>
      ) : (
        <div className="px-2.5 pb-2">
          <button
            type="button"
            onClick={toggleClock}
            disabled={clockBusy}
            aria-busy={clockBusy}
            title={
              clockBusy
                ? 'Updating clock status…'
                : user?.isClockedIn
                  ? `Clock out (${durationStr || '0h 0m'})`
                  : 'Clock in'
            }
            aria-label={user?.isClockedIn ? 'Clock out' : 'Clock in'}
            className={cn(
              'relative flex h-10 w-full items-center justify-center rounded-full border border-[var(--tf-glass-edge)] backdrop-blur-md transition-colors focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-70',
              user?.isClockedIn
                ? 'border-teal/40 bg-teal/20 text-teal hover:bg-teal/30 dark:text-teal-300'
                : 'bg-white/50 text-ink-muted hover:bg-white/80 hover:text-ink dark:border-white/15 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/20',
            )}
          >
            {clockBusy ? <Loader2 size={16} className="animate-spin" /> : <Clock size={16} />}
            {!clockBusy && user?.isClockedIn && (
              <span aria-hidden="true" className="absolute top-2 right-2 size-2 rounded-full bg-teal" />
            )}
          </button>
        </div>
      )}

      {/* User Footer */}
      <Separator className="bg-black/8 dark:bg-white/12" />
      <div className={cn('flex items-center gap-2 p-3', isCompact ? 'flex-col justify-center px-2' : 'justify-between px-3.5')}>
        <Link
          href="/settings"
          onClick={() => isDrawer && setMobileOpen(false)}
          className={cn(
            'flex items-center rounded-full p-1 no-underline transition-colors hover:bg-white/55 focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none dark:hover:bg-white/10 dark:focus-visible:ring-white/30',
            isCompact ? 'justify-center' : 'min-w-0 flex-1 gap-2.5 pr-2',
          )}
          title={isCompact ? `${user?.name || 'User'} — Account settings` : 'Account settings'}
        >
          {userAvatar(isCompact ? 'size-8' : 'size-9')}
          {!isCompact && (
            <div className="min-w-0">
              <div className="truncate text-[0.9286rem] font-semibold text-ink dark:text-white">{user?.name}</div>
              <div className="truncate text-[0.8214rem] text-ink-muted dark:text-blue-100/70">{user?.email}</div>
            </div>
          )}
        </Link>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={() => logout()}
          aria-label="Log out"
          title="Log out"
          className="shrink-0 rounded-full text-ink-muted hover:bg-white/60 hover:text-ink dark:text-blue-100/80 dark:hover:bg-white/15 dark:hover:text-white"
        >
          <LogOut size={16} />
        </Button>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile / Tablet Sticky Header Bar (< 1024px) */}
      <header className="tf-mobile-header">
        <Link href="/dashboard" className="no-underline" title="Karyoflow dashboard">
          <Logo size={26} />
        </Link>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={openSearch}
            aria-label="Quick search"
            className="rounded-full border border-white/75 bg-white/55 text-ink-muted shadow-xs backdrop-blur-md hover:bg-white/85 hover:text-ink dark:border-white/18 dark:bg-white/12 dark:text-slate-100 dark:hover:bg-white/22 dark:hover:text-white"
          >
            <Search size={16} />
          </Button>
          {bellButton(false, () => setNotifsOpen(true))}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open account and navigation menu"
            className="ml-0.5 rounded-full focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none"
          >
            {userAvatar('size-8')}
          </button>
        </div>
      </header>

      {/* Phone / Tablet Floating Glass Capsule Dock (< 1024px) */}
      <nav ref={dockRef} className="tf-bottom-nav" aria-label="Primary">
        <span
          aria-hidden="true"
          className={cn('tf-dock-glider pointer-events-none absolute left-0 top-0 rounded-full', dockGlider?.instant && 'is-instant')}
          style={{
            transform: `translate3d(${dockGlider?.left ?? 0}px, ${dockGlider?.top ?? 0}px, 0)`,
            width: dockGlider?.width ?? 0,
            height: dockGlider?.height ?? 0,
            opacity: dockGlider ? 1 : 0,
          }}
        />
        {tabItems.map(({ label, href, icon: Icon }) => {
          const active = isActive(href);
          const highlighted = dockTarget === href;
          return (
            <Link
              key={href}
              href={href}
              ref={(el) => {
                dockTabRefs.current[href] = el;
              }}
              onPointerDown={() => setPendingTab({ href, from: pathname })}
              onClick={() => setPendingTab({ href, from: pathname })}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative z-10 flex h-[3.5714rem] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 no-underline transition-[color,transform] duration-300 active:scale-[0.96] focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none dark:focus-visible:ring-white/30',
                highlighted
                  ? 'font-semibold text-slate-900 dark:text-white'
                  : 'text-ink-muted hover:text-ink dark:text-blue-100/75 dark:hover:text-white',
              )}
            >
              <span className="flex items-center justify-center">
                <Icon
                  size={18}
                  strokeWidth={highlighted ? 2.2 : 1.85}
                  className={cn('transition-colors duration-300', highlighted && 'text-primary dark:text-white')}
                />
              </span>
              <span className="max-w-full truncate text-[0.75rem] leading-tight tracking-[-0.01em]">
                {TAB_LABELS[href] ?? label}
              </span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          className="relative z-10 flex h-[3.5714rem] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-ink-muted transition-all duration-200 hover:bg-white/55 hover:text-ink active:scale-[0.96] focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none dark:text-blue-100/75 dark:hover:bg-white/12 dark:hover:text-white dark:focus-visible:ring-white/30"
        >
          <span className="relative flex items-center justify-center">
            <Menu size={18} strokeWidth={1.85} />
            {user?.isClockedIn && (
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-1.5 size-2 rounded-full bg-teal ring-2 ring-white/80 dark:ring-slate-900"
              />
            )}
          </span>
          <span className="max-w-full truncate text-[0.75rem] leading-tight tracking-[-0.01em]">More</span>
        </button>
      </nav>

      {/* Desktop & Laptop Floating Glassy Sidebar (>= 1024px) */}
      <div
        className="tf-sidebar-spacer"
        aria-hidden="true"
        style={{
          width: collapsed ? '7.1429rem' : '19.1429rem', // 100px / 268px at the 14px base; scales on large screens
          transition: animateWidth ? undefined : 'none',
        }}
      />
      <div
        className="tf-sidebar-desktop-frame"
        style={{
          width: collapsed ? '5.4286rem' : '17.5714rem', // 76px / 246px at the 14px base
          position: 'fixed',
          top: isImpersonating ? 58 : 12,
          left: '0.8571rem',
          bottom: '0.8571rem',
          zIndex: 70,
          overflow: 'visible',
          transition: animateWidth
            ? 'width 240ms cubic-bezier(0.22, 1, 0.36, 1)'
            : 'none',
        }}
      >
        <aside
          data-sidebar-collapsed={collapsed ? 'true' : 'false'}
          className="tf-sidebar-desktop h-full w-full flex-col text-ink transition-colors dark:text-white"
          style={{
            overflowY: 'auto',
            overflowX: 'hidden',
            transition: 'background-color 150ms ease',
          }}
        >
          {sidebarBody(false, collapsed)}
        </aside>
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="absolute top-3.5 -right-3.5 z-20 flex size-7 items-center justify-center rounded-full bg-white text-slate-800 shadow-[0_4px_14px_rgba(15,23,42,0.18)] ring-[0.3571rem] ring-white/40 backdrop-blur-md transition-all duration-150 hover:scale-105 hover:ring-white/60 active:scale-95 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none dark:border dark:border-blue-200/30 dark:bg-[#1a3363]/95 dark:text-white dark:shadow-[0_6px_18px_rgba(2,6,23,0.6)] dark:ring-white/15 dark:hover:bg-blue-600 dark:hover:ring-white/30"
        >
          {collapsed ? <ChevronRight size={14} strokeWidth={2.4} /> : <ChevronLeft size={14} strokeWidth={2.4} />}
        </button>
      </div>

      {/* Mobile / Tablet Slide-Over Drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          aria-label="Navigation menu"
          className="tf-glass-sheet-sidebar gap-0 overflow-y-auto border-r border-white/75 pb-[calc(0.8571rem+env(safe-area-inset-bottom))] text-ink outline-none data-[side=left]:w-[20.1429rem] data-[side=left]:max-w-[85vw] data-[side=left]:sm:max-w-[85vw] dark:border-white/15 dark:text-white"
        >
          <SheetTitle className="sr-only">Navigation menu</SheetTitle>
          {sidebarBody(true, false)}
        </SheetContent>
      </Sheet>

      <NotificationsPanel
        isOpen={notifsOpen}
        onClose={() => setNotifsOpen(false)}
        onUnreadChange={setUnreadCount}
      />
      <CommandPalette />
    </>
  );
}
