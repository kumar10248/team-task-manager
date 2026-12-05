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

  const sidebarBody = (isDrawer: boolean) => (
    <>
      {/* Logo */}
      <div className="flex items-center justify-between px-4 pt-5 pb-4">
        <Link
          href="/"
          onClick={() => isDrawer && setMobileOpen(false)}
          className="rounded-lg no-underline focus-visible:ring-3 focus-visible:ring-white/40 focus-visible:outline-none"
          title="Go to Karyoflow home"
        >
          <Logo size={28} tone="dark" />
        </Link>

        {isDrawer && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X size={18} />
          </Button>
        )}
      </div>

      {/* ⌘K Command Palette Quick Launcher */}
      <div className="px-3 pb-3">
        <button
          type="button"
          onClick={() => {
            if (isDrawer) setMobileOpen(false);
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }));
          }}
          className="flex h-9 w-full items-center justify-between rounded-lg border border-white/10 bg-white/5 px-3 text-[13px] text-slate-400 transition-colors hover:bg-white/10 hover:text-slate-200 focus-visible:ring-3 focus-visible:ring-white/30 focus-visible:outline-none"
        >
          <span className="flex items-center gap-2">
            <Search size={14} />
            <span>Search…</span>
          </span>
          <kbd className="rounded border border-white/10 px-1.5 py-px text-[11px] text-slate-400">⌘K</kbd>
        </button>
      </div>

      {/* Nav */}
      <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-1" aria-label="Main">
        {nav.filter((item) => hasPageAccess(user, item.key)).map(({ label, href, icon: Icon }) => {
          const active = pathname === href || (href !== '/dashboard' && pathname.startsWith(href));
          return (
            <Link
              key={href}
              href={href}
              onClick={() => isDrawer && setMobileOpen(false)}
              aria-current={active ? 'page' : undefined}
              className={`flex h-9 items-center gap-3 rounded-lg px-3 text-sm no-underline transition-colors focus-visible:ring-3 focus-visible:ring-white/30 focus-visible:outline-none ${
                active
                  ? 'bg-white/10 font-medium text-white'
                  : 'font-normal text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon size={18} className={active ? 'text-white' : 'text-slate-400'} />
              {label}
            </Link>
          );
        })}
      </nav>

      {/* Persistent Free Trial Card */}
      {isTrialing && (
        <div className="mx-3 mb-3 rounded-xl border border-white/10 bg-white/5 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1 text-xs font-medium text-white">
              <Sparkles size={12} /> Free trial
            </span>
            <span className={`rounded-full px-2 py-px text-xs font-medium ${isUrgent ? 'bg-danger-soft text-danger-strong' : 'bg-warning-soft text-warning-strong'}`}>
              {daysRemaining}d left
            </span>
          </div>

          <Progress
            value={percentUsed}
            aria-label="Trial period used"
            className={`mb-2 **:data-[slot=progress-track]:h-1 **:data-[slot=progress-track]:rounded-full **:data-[slot=progress-track]:bg-white/10 **:data-[slot=progress-indicator]:rounded-full ${
              isUrgent ? '**:data-[slot=progress-indicator]:bg-danger' : '**:data-[slot=progress-indicator]:bg-warning'
            }`}
          />

          <div className="mb-3 text-xs leading-snug text-slate-400">
            Ends on <strong className="font-medium text-slate-200">{formattedEndDate}</strong>
          </div>

          <Link
            href="/billing"
            onClick={() => isDrawer && setMobileOpen(false)}
            className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-white text-xs font-medium text-navy no-underline transition-colors hover:bg-slate-100 focus-visible:ring-3 focus-visible:ring-white/40 focus-visible:outline-none"
          >
            <CreditCard size={13} />
            <span>Upgrade plan</span>
            <ArrowRight size={13} />
          </Link>
        </div>
      )}

      {/* User & Controls */}
      <Separator className="bg-white/10" />
      <div className="p-3">
        <div className="mb-3 flex items-center justify-between gap-2 px-1">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar className="after:hidden">
              {user?.avatar && <AvatarImage src={user.avatar} alt={user.name} />}
              <AvatarFallback className="bg-primary text-sm font-medium text-white">
                {user?.name?.[0]?.toUpperCase() ?? 'U'}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-medium text-white">{user?.name}</div>
              <div className="truncate text-xs text-slate-400">{user?.email}</div>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => {
              if (isDrawer) setMobileOpen(false);
              setNotifsOpen(true);
            }}
            aria-label={unreadCount > 0 ? `Open notifications (${unreadCount} unread)` : 'Open notifications'}
            className="relative text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 size-2 rounded-full bg-warning ring-2 ring-navy" />
            )}
          </Button>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            className="flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/5 text-[13px] font-medium text-white transition-colors hover:bg-white/10 focus-visible:ring-3 focus-visible:ring-white/30 focus-visible:outline-none"
            onClick={async () => {
              try {
                const res = user?.isClockedIn ? await authApi.clockOut() : await authApi.clockIn();
                if (res.success && setUser) {
                  setUser(res.user);
                }
              } catch {}
            }}
          >
            {user?.isClockedIn ? (
              <span className="inline-block size-2 shrink-0 rounded-full bg-teal" />
            ) : (
              <Clock size={15} className="text-slate-300" />
            )}
            {user?.isClockedIn ? `Clock out (${durationStr || '0h 0m'})` : 'Clock in'}
          </button>

          <button
            type="button"
            className="flex h-9 w-full items-center justify-center gap-2 rounded-lg text-[13px] text-slate-300 transition-colors hover:bg-white/5 hover:text-white focus-visible:ring-3 focus-visible:ring-white/30 focus-visible:outline-none"
            onClick={() => logout()}
          >
            <LogOut size={15} /> Log out
          </button>
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile / Tablet Sticky Header Bar (< 1024px) */}
      <header className="tf-mobile-header">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="text-white hover:bg-white/10 hover:text-white"
          >
            <Menu size={20} />
          </Button>
          <Link href="/dashboard" className="no-underline" title="Karyoflow dashboard">
            <Logo size={26} tone="dark" />
          </Link>
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))}
            aria-label="Quick search"
            className="text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <Search size={18} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setNotifsOpen(true)}
            aria-label={unreadCount > 0 ? `Open notifications (${unreadCount} unread)` : 'Open notifications'}
            className="relative text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-warning ring-2 ring-navy" />
            )}
          </Button>
        </div>
      </header>

      {/* Desktop & Laptop Fixed Sidebar (>= 1024px) */}
      <div className="tf-sidebar-spacer" aria-hidden="true" />
      <aside
        className="tf-sidebar-desktop flex-col bg-navy"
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
          className="gap-0 overflow-y-auto border-r-0 bg-navy text-white outline-none data-[side=left]:w-[276px] data-[side=left]:max-w-[85vw] data-[side=left]:sm:max-w-[85vw]"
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
