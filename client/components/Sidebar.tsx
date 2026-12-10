'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '../lib/auth-context';
import { authApi, notificationsApi, AppPageKey } from '../lib/api';
import { hasPageAccess } from '../lib/pageAccess';
import { getSubscriptionDisplayMeta } from '../lib/subscriptionMeta';
import { useRealtimeEvent } from '../lib/realtime-context';
import {
  LayoutDashboard, FolderKanban, CheckSquare, Settings, LogOut,
  Bell, LucideIcon, Search, Video, CreditCard,
  Sparkles, ArrowRight, Menu, X, Clock
} from 'lucide-react';
import NotificationsPanel from './NotificationsPanel';
import CommandPalette from './CommandPalette';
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

export default function Sidebar() {
  const { user, logout, setUser, subscription, isCoveredByAdmin, ownedProjectsCount, isImpersonating } = useAuth();
  const pathname = usePathname();
  const [notifsOpen, setNotifsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!user) return;
    let active = true;
    notificationsApi.list()
      .then((res) => {
        if (active && res.success) {
          setUnreadCount(res.notifications.filter((n) => !n.isRead).length);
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

  const toggleClock = async () => {
    try {
      const res = user?.isClockedIn ? await authApi.clockOut() : await authApi.clockIn();
      if (res.success && setUser) {
        setUser(res.user);
      }
    } catch {}
  };

  const bellButton = (inSidebar: boolean, onClick: () => void) => (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={onClick}
      aria-label={unreadCount > 0 ? `Open notifications (${unreadCount} unread)` : 'Open notifications'}
      className={cn(
        'relative',
        inSidebar
          ? 'text-ink-muted hover:bg-page hover:text-ink dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white'
          : 'text-ink-muted hover:bg-page hover:text-ink',
      )}
    >
      <Bell size={18} />
      {unreadCount > 0 && (
        <span
          className={cn(
            'absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-white ring-2',
            inSidebar ? 'ring-surface dark:ring-navy' : 'ring-surface',
          )}
        >
          {unreadLabel}
        </span>
      )}
    </Button>
  );

  const userAvatar = (className?: string) => (
    <Avatar className={cn('after:hidden', className)}>
      {user?.avatar && <AvatarImage src={user.avatar} alt={user.name} />}
      <AvatarFallback className="bg-brand text-sm font-medium text-white">
        {user?.name?.[0]?.toUpperCase() ?? 'U'}
      </AvatarFallback>
    </Avatar>
  );

  const sidebarBody = (isDrawer: boolean) => (
    <>
      {/* Logo + notifications */}
      <div className="flex items-center justify-between gap-2 px-4 pt-5 pb-4">
        <Link
          href="/dashboard"
          onClick={() => isDrawer && setMobileOpen(false)}
          className="rounded-lg no-underline focus-visible:ring-3 focus-visible:ring-ring/30 dark:focus-visible:ring-white/40 focus-visible:outline-none"
          title="Karyoflow dashboard"
        >
          <Logo size={28} tone="auto" />
        </Link>

        {isDrawer ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="text-ink-muted hover:bg-page hover:text-ink dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X size={18} />
          </Button>
        ) : (
          bellButton(true, () => setNotifsOpen(true))
        )}
      </div>

      {/* ⌘K Command Palette Quick Launcher */}
      <div className="px-3 pb-2">
        <button
          type="button"
          onClick={() => {
            if (isDrawer) setMobileOpen(false);
            openSearch();
          }}
          className="flex h-9 w-full items-center justify-between rounded-lg border border-border bg-page px-3 text-[13px] text-ink-muted transition-colors hover:border-[var(--color-border-strong)] hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none dark:border-white/10 dark:bg-white/5 dark:text-slate-400 dark:hover:border-white/15 dark:hover:bg-white/10 dark:hover:text-slate-200 dark:focus-visible:ring-white/30"
        >
          <span className="flex items-center gap-2">
            <Search size={14} />
            <span>Search…</span>
          </span>
          <kbd className="rounded border border-border bg-surface px-1.5 py-px text-[11px] text-ink-muted dark:border-white/10 dark:bg-transparent dark:text-slate-400">⌘K</kbd>
        </button>
      </div>

      {/* Nav, grouped */}
      <nav className="flex flex-1 flex-col overflow-y-auto px-3 pb-3" aria-label="Main">
        {NAV_GROUPS.map((group) => {
          const items = visibleNav.filter((item) => group.keys.includes(item.key));
          if (items.length === 0) return null;
          return (
            <div key={group.label} className="pt-4">
              <div className="px-3 pb-1.5 text-xs font-medium text-ink-muted dark:text-slate-400">{group.label}</div>
              <div className="flex flex-col gap-0.5">
                {items.map(({ label, href, icon: Icon }) => {
                  const active = isActive(href);
                  return (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => isDrawer && setMobileOpen(false)}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'relative flex h-9 items-center gap-3 rounded-lg px-3 text-sm no-underline transition-colors focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none dark:focus-visible:ring-white/30',
                        active
                          ? 'bg-primary/10 font-medium text-primary dark:bg-white/10 dark:text-white'
                          : 'font-normal text-ink-muted hover:bg-page hover:text-ink dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white',
                      )}
                    >
                      {active && <span aria-hidden="true" className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-primary dark:bg-teal" />}
                      <Icon size={18} className={active ? 'text-primary dark:text-white' : 'text-ink-muted dark:text-slate-400'} />
                      {label}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Persistent Free Trial Card */}
      {isTrialing && (
        <div className="mx-3 mb-3 rounded-xl border border-border bg-page p-3 dark:border-white/10 dark:bg-white/5">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1 text-xs font-medium text-ink dark:text-white">
              <Sparkles size={12} /> Free trial
            </span>
            <span className={`rounded-full px-2 py-px text-xs font-medium ${isUrgent ? 'bg-danger-soft text-danger-strong' : 'bg-warning-soft text-warning-strong'}`}>
              {daysRemaining}d left
            </span>
          </div>

          <Progress
            value={percentUsed}
            aria-label="Trial period used"
            className={`mb-2 **:data-[slot=progress-track]:h-1 **:data-[slot=progress-track]:rounded-full **:data-[slot=progress-track]:bg-[var(--color-neutral-soft)] dark:**:data-[slot=progress-track]:bg-white/10 **:data-[slot=progress-indicator]:rounded-full ${
              isUrgent ? '**:data-[slot=progress-indicator]:bg-danger' : '**:data-[slot=progress-indicator]:bg-warning'
            }`}
          />

          <div className="mb-3 text-xs leading-snug text-ink-muted dark:text-slate-400">
            Ends on <strong className="font-medium text-ink dark:text-slate-200">{formattedEndDate}</strong>
          </div>

          <Link
            href="/billing"
            onClick={() => isDrawer && setMobileOpen(false)}
            className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-primary text-xs font-medium text-white no-underline transition-colors hover:bg-brand-hover focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none dark:bg-white dark:text-navy dark:hover:bg-slate-100 dark:focus-visible:ring-white/40"
          >
            <CreditCard size={13} />
            <span>Upgrade plan</span>
            <ArrowRight size={13} />
          </Link>
        </div>
      )}

      {/* Clock status */}
      <div className="mx-3 mb-3 flex items-center justify-between gap-2 rounded-xl border border-border bg-page py-2 pr-2 pl-3 dark:border-white/10 dark:bg-white/5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={cn('size-2 shrink-0 rounded-full', user?.isClockedIn ? 'bg-teal ring-4 ring-teal/20' : 'bg-slate-400 dark:bg-slate-500')}
          />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[13px] font-medium text-ink dark:text-white">{user?.isClockedIn ? 'On the clock' : 'Off the clock'}</div>
            <div className="truncate text-xs text-ink-muted dark:text-slate-400">{user?.isClockedIn ? durationStr || '0h 0m' : 'Not clocked in'}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleClock}
          className={cn(
            'h-8 shrink-0 rounded-lg px-3 text-xs font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none dark:focus-visible:ring-white/40',
            user?.isClockedIn
              ? 'border border-border bg-surface text-ink hover:bg-page dark:border-white/15 dark:bg-transparent dark:text-white dark:hover:bg-white/10'
              : 'bg-primary text-white hover:bg-brand-hover dark:bg-white dark:text-navy dark:hover:bg-slate-100',
          )}
        >
          {user?.isClockedIn ? 'Clock out' : 'Clock in'}
        </button>
      </div>

      {/* User */}
      <Separator className="bg-border dark:bg-white/10" />
      <div className="flex items-center justify-between gap-2 p-3">
        <Link
          href="/settings"
          onClick={() => isDrawer && setMobileOpen(false)}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1 no-underline transition-colors hover:bg-page focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none dark:hover:bg-white/5 dark:focus-visible:ring-white/30"
          title="Account settings"
        >
          {userAvatar()}
          <div className="min-w-0">
            <div className="truncate text-[13px] font-medium text-ink dark:text-white">{user?.name}</div>
            <div className="truncate text-xs text-ink-muted dark:text-slate-400">{user?.email}</div>
          </div>
        </Link>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => logout()}
          aria-label="Log out"
          title="Log out"
          className="shrink-0 text-ink-muted hover:bg-page hover:text-ink dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
        >
          <LogOut size={17} />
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

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={openSearch}
            aria-label="Quick search"
            className="text-ink-muted hover:bg-page hover:text-ink"
          >
            <Search size={18} />
          </Button>
          {bellButton(false, () => setNotifsOpen(true))}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open account and navigation menu"
            className="ml-1 rounded-full focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none"
          >
            {userAvatar('size-8')}
          </button>
        </div>
      </header>

      {/* Phone / Tablet Bottom Tab Bar (< 1024px) */}
      <nav className="tf-bottom-nav" aria-label="Primary">
        {tabItems.map(({ label, href, icon: Icon }) => {
          const active = isActive(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex flex-1 flex-col items-center justify-center gap-1 text-[11px] no-underline transition-colors',
                active ? 'font-medium text-brand' : 'text-ink-muted hover:text-ink',
              )}
            >
              <span className={cn('flex h-7 w-12 items-center justify-center rounded-full transition-colors', active && 'bg-brand/10')}>
                <Icon size={20} />
              </span>
              {TAB_LABELS[href] ?? label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          className="flex flex-1 flex-col items-center justify-center gap-1 text-[11px] text-ink-muted transition-colors hover:text-ink"
        >
          <span className="flex h-7 w-12 items-center justify-center rounded-full">
            <Menu size={20} />
          </span>
          More
        </button>
      </nav>

      {/* Desktop & Laptop Fixed Sidebar (>= 1024px) */}
      <div className="tf-sidebar-spacer" aria-hidden="true" />
      <aside
        className="tf-sidebar-desktop flex-col border-r border-[var(--tf-glass-edge)] bg-[var(--tf-glass-sidebar)] text-ink shadow-[var(--tf-glass-highlight)] backdrop-blur-xl transition-colors dark:border-white/10 dark:bg-[var(--tf-glass-sidebar)] dark:text-white"
        style={{
          width: 240,
          position: 'fixed',
          top: isImpersonating ? 46 : 0,
          left: 0,
          bottom: 0,
          overflowY: 'auto',
          flexShrink: 0,
          zIndex: 70,
        }}
      >
        {sidebarBody(false)}
      </aside>

      {/* Mobile / Tablet Slide-Over Drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          aria-label="Navigation menu"
          className="gap-0 overflow-y-auto border-r border-[var(--tf-glass-edge)] bg-[var(--tf-glass-sidebar)] text-ink backdrop-blur-2xl outline-none data-[side=left]:w-[276px] data-[side=left]:max-w-[85vw] data-[side=left]:sm:max-w-[85vw] dark:border-white/10 dark:bg-[var(--tf-glass-sidebar)] dark:text-white"
        >
          <SheetTitle className="sr-only">Navigation menu</SheetTitle>
          {sidebarBody(true)}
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
