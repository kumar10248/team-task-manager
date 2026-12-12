'use client';
import { useState, useEffect, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { authApi, adminApi } from '@/lib/api';
import type { UserPreferences } from '@/lib/api';
import { applyDarkMode, DARK_MODE_STORAGE_KEY, readStoredDarkMode } from '@/lib/theme';
import { getErrorMessage, runOptimistic } from '@/lib/optimistic';
import { useRealtimeEvent } from '@/lib/realtime-context';
import { usePersistedSidebarCollapse } from '@/lib/sidebarCollapse';
import { useToast } from '@/components/Toast';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import Logo from '@/components/brand/Logo';
import AdminNotificationsPanel from './AdminNotificationsPanel';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Separator } from '@/components/ui/separator';
import {
  LayoutDashboard,
  Users,
  FolderKanban,
  ArchiveRestore,
  TrendingUp,
  Activity,
  Clock,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Moon,
  Sun,
  Bell,
  Newspaper,
  CircleHelp,
  UserCog,
  LucideIcon,
} from 'lucide-react';
import type { AdminSection } from '@/lib/api';
import { hasAdminPermission, isAuthorizedSuperAdminAccount } from '@/lib/adminConfig';

interface AdminNavItem {
  /** Admin page this link opens; `'admins'` is Super Admin only. */
  section: AdminSection | 'admins';
  label: string;
  href: string;
  icon: LucideIcon;
  description: string;
}

const ADMIN_NAV: AdminNavItem[] = [
  { section: 'overview',   label: 'Overview',          href: '/admin',            icon: LayoutDashboard, description: 'Platform KPIs' },
  { section: 'users',      label: 'Users & Access',    href: '/admin/users',      icon: Users,           description: 'Accounts & trials' },
  { section: 'attendance', label: 'Attendance',        href: '/admin/attendance', icon: Clock,           description: 'Live shifts & logs' },
  { section: 'projects',   label: 'Workspaces',        href: '/admin/projects',   icon: FolderKanban,    description: 'Projects & tasks' },
  { section: 'trash',      label: 'Trash & Recovery',  href: '/admin/trash',      icon: ArchiveRestore,  description: 'Soft-deleted items' },
  { section: 'payments',   label: 'Payments & Log',    href: '/admin/payments',   icon: TrendingUp,      description: 'Revenue & overrides' },
  { section: 'activity',   label: 'API Activity & IPs',href: '/admin/activity',   icon: Activity,        description: 'Live audit trail' },
  { section: 'blogs',      label: 'Blog',              href: '/admin/blogs',      icon: Newspaper,       description: 'Public blog posts' },
  { section: 'faqs',       label: 'FAQ',               href: '/admin/faqs',       icon: CircleHelp,      description: 'Public FAQ questions' },
  { section: 'admins',     label: 'Admins & Roles',    href: '/admin/admins',     icon: UserCog,         description: 'Admin accounts & permissions' },
];

const ADMIN_SIDEBAR_COLLAPSE_KEY = 'karyoflow:adminSidebarCollapsed';

const darkThemeListeners = new Set<() => void>();

function notifyDarkThemeListeners() {
  for (const listener of darkThemeListeners) {
    listener();
  }
}

function subscribeDarkTheme(listener: () => void) {
  darkThemeListeners.add(listener);
  if (typeof window === 'undefined') {
    return () => {
      darkThemeListeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key === DARK_MODE_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    darkThemeListeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

function readClientDarkTheme(): boolean {
  const stored = readStoredDarkMode();
  if (stored !== null) return stored;
  if (typeof document !== 'undefined') {
    return document.documentElement.classList.contains('dark');
  }
  return false;
}

export default function AdminSidebar() {
  const { user, setUser, logout, isImpersonating } = useAuth();
  const pathname = usePathname();
  const toast = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifsOpen, setNotifsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [togglingTheme, setTogglingTheme] = useState(false);
  const { collapsed, animateWidth, toggleCollapsed } = usePersistedSidebarCollapse(ADMIN_SIDEBAR_COLLAPSE_KEY);
  const isSuper = isAuthorizedSuperAdminAccount(user);
  const roleLabel = isSuper ? 'Super Admin' : 'Admin';
  // Page-wise access: only show the admin pages this account may open.
  const navItems = ADMIN_NAV.filter((item) =>
    item.section === 'admins' ? isSuper : hasAdminPermission(user, item.section, 'read'),
  );
  const canSeeActivity = hasAdminPermission(user, 'activity', 'read');

  useEffect(() => {
    if (!user || !canSeeActivity) return;
    let active = true;
    adminApi.getNotifications({ page: 1, limit: 20 })
      .then((res) => {
        if (active && res.success) {
          setUnreadCount(res.unreadCount);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, canSeeActivity]);

  useRealtimeEvent('admin:activity', () => {
    if (!notifsOpen) {
      setUnreadCount((prev) => prev + 1);
    }
  });

  const unreadLabel = unreadCount > 99 ? '99+' : String(unreadCount);

  const bellButton = !canSeeActivity ? null : (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      onClick={() => setNotifsOpen(true)}
      aria-label={unreadCount > 0 ? `Open platform notifications (${unreadCount} unread)` : 'Open platform notifications'}
      title="Platform Activity Notifications"
      className="relative rounded-full border border-white/75 bg-white/55 text-ink-muted shadow-xs backdrop-blur-md hover:bg-white/85 hover:text-ink dark:border-white/18 dark:bg-white/12 dark:text-slate-100 dark:hover:bg-white/22 dark:hover:text-white"
    >
      <Bell size={16} />
      {unreadCount > 0 && (
        <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[0.7143rem] font-semibold leading-none text-white ring-2 ring-white/80 dark:ring-[#1c3259]">
          {unreadLabel}
        </span>
      )}
    </Button>
  );

  const storedDark = useSyncExternalStore(
    subscribeDarkTheme,
    readClientDarkTheme,
    () => false,
  );
  const isDark = typeof user?.preferences?.darkMode === 'boolean' ? user.preferences.darkMode : storedDark;

  const toggleDarkMode = async (requestedDark?: boolean) => {
    if (togglingTheme) return;
    const nextDark = typeof requestedDark === 'boolean' ? requestedDark : !isDark;
    if (nextDark === isDark) return;
    const nextPrefs: UserPreferences = {
      emailNotifs: user?.preferences?.emailNotifs !== false,
      pushNotifs: Boolean(user?.preferences?.pushNotifs),
      darkMode: nextDark,
    };
    setTogglingTheme(true);
    try {
      await runOptimistic({
        snapshot: () => ({ prevUser: user, prevDark: isDark }),
        apply: (snap) => {
          applyDarkMode(nextDark, true);
          notifyDarkThemeListeners();
          if (snap.prevUser) {
            setUser({
              ...snap.prevUser,
              preferences: nextPrefs,
            });
          }
        },
        commit: () => authApi.updateMe({ preferences: { darkMode: nextDark } }),
        rollback: (snap) => {
          applyDarkMode(snap.prevDark, true);
          notifyDarkThemeListeners();
          if (snap.prevUser) {
            setUser(snap.prevUser);
          }
        },
        onSuccess: (res) => {
          if (res.user) {
            setUser({
              ...res.user,
              preferences: {
                ...nextPrefs,
                ...(res.user.preferences || {}),
                darkMode: nextDark,
              },
            });
          }
          toast(nextDark ? 'Dark mode enabled' : 'Light mode enabled', 'success');
        },
        onError: (err) => {
          toast(getErrorMessage(err, 'Failed to update theme preference'), 'error');
        },
      });
    } finally {
      setTogglingTheme(false);
    }
  };

  // Close mobile drawer on route change
  useEffect(() => {
    const timer = setTimeout(() => setMobileOpen(false), 0);
    return () => clearTimeout(timer);
  }, [pathname]);

  const isNavActive = (href: string) => {
    if (href === '/admin') return pathname === '/admin';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const renderBody = (isDrawer: boolean, isCompact = false) => (
    <>
      {/* Brand Badge Header + Circular `<` Toggle */}
      <div
        className={`flex items-center gap-2 pt-5 pb-4 ${
          isCompact ? 'flex-col justify-center gap-2.5 px-2.5' : 'justify-between px-4'
        }`}
      >
        <Link
          href="/admin"
          onClick={() => isDrawer && setMobileOpen(false)}
          className="flex items-center gap-2.5 rounded-xl no-underline focus-visible:ring-3 focus-visible:ring-ring/30 dark:focus-visible:ring-white/40 focus-visible:outline-none"
          title="Karyoflow super admin overview"
        >
          <Logo size={isCompact ? 30 : 28} tone="auto" markOnly className="drop-shadow-xs" />
          {!isCompact && (
            <div className="min-w-0 leading-tight">
              <div className="text-[1.0714rem] font-semibold tracking-tight text-ink dark:text-white">Karyoflow</div>
              <div className="text-[0.7857rem] font-medium text-primary dark:text-blue-200/90">{roleLabel}</div>
            </div>
          )}
        </Link>

        {isDrawer ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setMobileOpen(false)}
            aria-label="Close super admin menu"
            className="rounded-full border border-[var(--tf-glass-edge)] bg-white/50 text-ink-muted backdrop-blur-md hover:bg-white/80 hover:text-ink dark:border-white/20 dark:bg-white/12 dark:text-slate-100 dark:hover:bg-white/22 dark:hover:text-white"
          >
            <X size={16} />
          </Button>
        ) : (
          <div className={isCompact ? 'flex items-center' : 'flex items-center pr-2'}>
            {bellButton}
          </div>
        )}
      </div>

      {/* Glass Capsule Navigation */}
      <nav aria-label="Super Admin navigation" className={`flex flex-1 flex-col gap-1.5 overflow-y-auto pt-2 pb-3 ${isCompact ? 'px-2.5' : 'pl-3.5 pr-0'}`}>
        {!isCompact && (
          <div className="px-3.5 pb-1 text-[0.7857rem] font-semibold tracking-wider text-ink-muted/85 uppercase dark:text-blue-100/60">Control Sections</div>
        )}
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => isDrawer && setMobileOpen(false)}
              aria-current={active ? 'page' : undefined}
              aria-label={isCompact ? item.label : undefined}
              title={isCompact ? `${item.label} — ${item.description}` : item.description}
              className={`relative flex h-10 items-center text-[0.9643rem] no-underline transition-all focus-visible:ring-3 focus-visible:ring-ring/30 dark:focus-visible:ring-white/30 focus-visible:outline-none ${
                isCompact
                  ? active
                    ? 'justify-center rounded-full bg-white font-semibold text-slate-900 shadow-[0_6px_16px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,1)] dark:bg-gradient-to-b dark:from-blue-500 dark:to-blue-600 dark:text-white dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.34),0_6px_18px_rgba(37,99,235,0.48)]'
                    : 'justify-center rounded-full border border-white/60 bg-white/40 text-ink-muted backdrop-blur-md hover:bg-white/75 hover:text-ink dark:border-white/14 dark:bg-white/8 dark:text-slate-200 dark:hover:bg-white/16 dark:hover:text-white'
                  : active
                  ? 'tf-nav-pill-active gap-3 pl-4 pr-5'
                  : 'mr-3.5 gap-3 rounded-full border border-white/65 bg-white/45 px-4 font-medium text-ink-muted shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] backdrop-blur-md hover:border-white hover:bg-white/70 hover:text-ink dark:border-white/14 dark:bg-white/8 dark:text-slate-100/90 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] dark:hover:border-white/25 dark:hover:bg-white/14 dark:hover:text-white'
              }`}
            >
              <Icon size={17} className={active ? 'text-primary dark:text-white' : 'text-ink-muted dark:text-blue-100/80'} />
              {!isCompact && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      {/* Bottom Theme Toggle, Signed-in Super Admin Profile & Logout */}
      <Separator className="bg-black/8 dark:bg-white/12" />
      <div className={`flex flex-col gap-2.5 p-3 ${isCompact ? 'items-center px-2' : 'px-3.5'}`}>
        {!isCompact ? (
          <>
            <div className="flex h-10 w-full items-center justify-between gap-2 rounded-2xl border border-white/75 bg-white/50 px-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] backdrop-blur-md dark:border-white/15 dark:bg-white/10 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]">
              <label
                htmlFor={isDrawer ? 'admin-dark-mode-drawer' : 'admin-dark-mode-desktop'}
                className="flex cursor-pointer items-center gap-2 text-[0.8929rem] font-medium text-ink select-none dark:text-white"
              >
                {isDark ? <Sun size={15} className="text-amber-300" /> : <Moon size={15} className="text-primary" />}
                <span>Dark Mode</span>
              </label>
              <Switch
                id={isDrawer ? 'admin-dark-mode-drawer' : 'admin-dark-mode-desktop'}
                checked={isDark}
                disabled={togglingTheme}
                onCheckedChange={(checked) => void toggleDarkMode(checked)}
                aria-label="Dark Mode"
              />
            </div>

            <div className="rounded-2xl border border-white/75 bg-white/50 px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] backdrop-blur-md dark:border-white/15 dark:bg-white/8 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
              <div className="flex items-center gap-1.5 text-[0.7857rem] font-semibold text-primary dark:text-emerald-300">
                <ShieldCheck size={12} /> {roleLabel} Verified
              </div>
              <div className="mt-1 truncate text-[0.9286rem] font-semibold text-ink dark:text-white">
                {user?.name || roleLabel}
              </div>
              <div className="truncate text-[0.8214rem] text-ink-muted dark:text-blue-100/70">
                {user?.email}
              </div>
            </div>
          </>
        ) : (
          <>
            <div
              title={isDark ? 'Dark Mode: On' : 'Dark Mode: Off'}
              className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/70 bg-white/55 px-2 py-2 text-ink-muted backdrop-blur-md dark:border-white/18 dark:bg-white/12"
            >
              {isDark ? <Sun size={14} className="text-amber-300" /> : <Moon size={14} className="text-primary" />}
              <Switch
                size="sm"
                checked={isDark}
                disabled={togglingTheme}
                onCheckedChange={(checked) => void toggleDarkMode(checked)}
                aria-label="Dark Mode"
              />
            </div>

            <div
              title={`Super Admin Verified: ${user?.name || 'Super Admin'}`}
              className="flex size-9 items-center justify-center rounded-full border border-white/70 bg-white/55 text-ink-muted backdrop-blur-md dark:border-white/18 dark:bg-white/12 dark:text-emerald-300"
            >
              <ShieldCheck size={16} />
            </div>
          </>
        )}

        <button
          type="button"
          onClick={() => logout('/admin/login')}
          aria-label="Sign out of Super Admin Panel"
          title="Sign Out"
          className={`flex h-9 items-center justify-center gap-2 rounded-full border border-white/65 bg-white/45 text-[0.9286rem] font-medium text-ink-muted backdrop-blur-md transition-colors hover:bg-white/75 hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none dark:border-white/14 dark:bg-white/8 dark:text-slate-200 dark:hover:bg-white/16 dark:hover:text-white dark:focus-visible:ring-white/30 ${
            isCompact ? 'w-9' : 'w-full'
          }`}
        >
          <LogOut size={15} /> {!isCompact && 'Sign Out'}
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile / Tablet Top Sticky Header (< 1024px) */}
      <header className="tf-mobile-header">
        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setMobileOpen(true)}
            aria-label="Open super admin menu"
            className="rounded-full border border-white/75 bg-white/55 text-ink-muted shadow-xs backdrop-blur-md hover:bg-white/85 hover:text-ink dark:border-white/18 dark:bg-white/12 dark:text-slate-100 dark:hover:bg-white/22 dark:hover:text-white"
          >
            <Menu size={18} />
          </Button>
          <Link href="/admin" className="flex items-center gap-2 no-underline" title="Karyoflow super admin overview">
            <Logo size={26} tone="auto" />
            <span className="rounded-full border border-black/10 bg-white/65 px-2 py-0.5 text-[0.7857rem] font-semibold text-primary dark:border-white/20 dark:bg-white/14 dark:text-blue-200">
              {roleLabel}
            </span>
          </Link>
        </div>

        <div className="flex items-center gap-1.5">
          {bellButton}
          <div
            title={isDark ? 'Dark Mode: On' : 'Dark Mode: Off'}
            className="flex h-8 items-center gap-1.5 rounded-full border border-white/75 bg-white/55 px-2.5 shadow-xs backdrop-blur-md dark:border-white/18 dark:bg-white/12"
          >
            {isDark ? <Sun size={14} className="text-amber-300" /> : <Moon size={14} className="text-primary" />}
            <Switch
              size="sm"
              checked={isDark}
              disabled={togglingTheme}
              onCheckedChange={(checked) => void toggleDarkMode(checked)}
              aria-label="Dark Mode"
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => logout('/admin/login')}
            aria-label="Sign out of Super Admin Panel"
            className="rounded-full border border-white/75 bg-white/55 px-3 text-ink-muted shadow-xs backdrop-blur-md hover:bg-white/85 hover:text-ink dark:border-white/18 dark:bg-white/12 dark:text-slate-100 dark:hover:bg-white/22 dark:hover:text-white"
          >
            <LogOut size={14} /> <span className="max-sm:hidden">Sign Out</span>
          </Button>
        </div>
      </header>

      {/* Desktop Floating Glassy Sidebar (>= 1024px) */}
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
          {renderBody(false, collapsed)}
        </aside>
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? 'Expand super admin sidebar' : 'Collapse super admin sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="absolute top-3.5 -right-3.5 z-20 flex size-7 items-center justify-center rounded-full bg-white text-slate-800 shadow-[0_4px_14px_rgba(15,23,42,0.18)] ring-[0.3571rem] ring-white/40 backdrop-blur-md transition-all duration-150 hover:scale-105 hover:ring-white/60 active:scale-95 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none dark:border dark:border-blue-200/30 dark:bg-[#1a3363]/95 dark:text-white dark:shadow-[0_6px_18px_rgba(2,6,23,0.6)] dark:ring-white/15 dark:hover:bg-blue-600 dark:hover:ring-white/30"
        >
          {collapsed ? <ChevronRight size={14} strokeWidth={2.4} /> : <ChevronLeft size={14} strokeWidth={2.4} />}
        </button>
      </div>

      {/* Mobile / Tablet Drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          aria-label="Super Admin navigation menu"
          className="tf-glass-sheet-sidebar gap-0 overflow-y-auto border-r border-white/75 pb-[calc(0.8571rem+env(safe-area-inset-bottom))] text-ink outline-none data-[side=left]:w-[20.1429rem] data-[side=left]:max-w-[85vw] data-[side=left]:sm:max-w-[85vw] dark:border-white/15 dark:text-white"
        >
          <SheetTitle className="sr-only">Super Admin navigation menu</SheetTitle>
          {renderBody(true, false)}
        </SheetContent>
      </Sheet>

      {canSeeActivity && (
        <AdminNotificationsPanel
          isOpen={notifsOpen}
          onClose={() => setNotifsOpen(false)}
          onUnreadChange={setUnreadCount}
        />
      )}
    </>
  );
}
