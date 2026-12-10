'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import Logo from '@/components/brand/Logo';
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
  LucideIcon,
} from 'lucide-react';

interface AdminNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  description: string;
}

const ADMIN_NAV: AdminNavItem[] = [
  { label: 'Overview',          href: '/admin',          icon: LayoutDashboard, description: 'Platform KPIs' },
  { label: 'Users & Access',    href: '/admin/users',      icon: Users,           description: 'Accounts & trials' },
  { label: 'Attendance',        href: '/admin/attendance', icon: Clock,           description: 'Live shifts & logs' },
  { label: 'Workspaces',        href: '/admin/projects',   icon: FolderKanban,    description: 'Projects & tasks' },
  { label: 'Trash & Recovery',  href: '/admin/trash',    icon: ArchiveRestore,  description: 'Soft-deleted items' },
  { label: 'Payments & Log',    href: '/admin/payments', icon: TrendingUp,      description: 'Revenue & overrides' },
  { label: 'API Activity & IPs',href: '/admin/activity', icon: Activity,        description: 'Live audit trail' },
];

const ADMIN_SIDEBAR_COLLAPSE_KEY = 'karyoflow:adminSidebarCollapsed';

export default function AdminSidebar() {
  const { user, logout, isImpersonating } = useAuth();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(ADMIN_SIDEBAR_COLLAPSE_KEY);
      if (saved === '1') {
        const timer = setTimeout(() => setCollapsed(true), 0);
        return () => clearTimeout(timer);
      }
    } catch {}
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(ADMIN_SIDEBAR_COLLAPSE_KEY, next ? '1' : '0');
      } catch {}
      return next;
    });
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
      {/* Brand Header */}
      <div
        className={`flex items-center gap-2 pt-5 pb-4 ${
          isCompact ? 'flex-col justify-center px-2.5 gap-2.5' : 'justify-between px-4'
        }`}
      >
        <Link
          href="/admin"
          onClick={() => isDrawer && setMobileOpen(false)}
          className="flex items-center gap-2 rounded-lg no-underline focus-visible:ring-3 focus-visible:ring-ring/30 dark:focus-visible:ring-white/40 focus-visible:outline-none"
          title="Karyoflow admin overview"
        >
          <Logo size={28} tone="auto" markOnly={isCompact} />
          {!isCompact && (
            <span className="rounded-full border border-[var(--tf-glass-edge)] bg-white/55 px-2 py-px text-xs font-medium text-[var(--color-neutral-text)] backdrop-blur-sm dark:border-white/10 dark:bg-white/10 dark:text-slate-300">Admin</span>
          )}
        </Link>

        {isDrawer ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen(false)}
            aria-label="Close admin menu"
            className="text-ink-muted hover:bg-page hover:text-ink dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X size={18} />
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={toggleCollapsed}
            aria-label={isCompact ? 'Expand admin sidebar' : 'Collapse admin sidebar'}
            title={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
            className="border border-[var(--tf-glass-edge)] bg-white/55 text-ink-muted backdrop-blur-md hover:bg-white/80 hover:text-ink dark:border-white/15 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/20 dark:hover:text-white"
          >
            {isCompact ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </Button>
        )}
      </div>

      {/* Navigation */}
      <nav aria-label="Super Admin navigation" className={`flex flex-1 flex-col gap-0.5 overflow-y-auto py-1 ${isCompact ? 'px-2.5' : 'px-3'}`}>
        {!isCompact && (
          <div className="px-3 pb-2 text-xs font-medium text-ink-muted dark:text-slate-400">Control Sections</div>
        )}
        {ADMIN_NAV.map((item) => {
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
              className={`relative flex h-9 items-center rounded-lg text-sm no-underline transition-all focus-visible:ring-3 focus-visible:ring-ring/30 dark:focus-visible:ring-white/30 focus-visible:outline-none ${
                isCompact ? 'justify-center px-0' : 'gap-3 px-3'
              } ${
                active
                  ? 'border border-primary/20 bg-primary/12 font-medium text-primary shadow-[var(--tf-glass-highlight)] backdrop-blur-sm dark:border-white/15 dark:bg-white/12 dark:text-white'
                  : 'border border-transparent font-normal text-ink-muted hover:bg-white/55 hover:text-ink dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white'
              }`}
            >
              {active && <span aria-hidden="true" className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-primary dark:bg-teal" />}
              <Icon size={18} className={active ? 'text-primary dark:text-white' : 'text-ink-muted dark:text-slate-400'} />
              {!isCompact && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      {/* Bottom Signed-in Admin Profile & Logout */}
      <Separator className="bg-[var(--tf-glass-edge)] dark:bg-white/10" />
      <div className={`flex flex-col gap-3 p-3 ${isCompact ? 'items-center px-2' : ''}`}>
        {!isCompact ? (
          <div className="min-w-0 px-1">
            <div className="flex items-center gap-1 text-xs font-medium text-ink-muted dark:text-slate-400">
              <ShieldCheck size={12} /> Root Admin Verified
            </div>
            <div className="mt-1 truncate text-[13px] font-medium text-ink dark:text-white">
              {user?.name || 'Super Admin'}
            </div>
            <div className="truncate text-xs text-ink-muted dark:text-slate-400">
              {user?.email}
            </div>
          </div>
        ) : (
          <div
            title={`Root Admin Verified: ${user?.name || 'Super Admin'}`}
            className="flex size-8 items-center justify-center rounded-lg border border-[var(--tf-glass-edge)] bg-white/55 text-ink-muted backdrop-blur-md dark:border-white/12 dark:bg-white/10 dark:text-slate-300"
          >
            <ShieldCheck size={15} />
          </div>
        )}

        <button
          type="button"
          onClick={() => logout('/admin/login')}
          aria-label="Sign out of Admin Panel"
          title="Sign Out"
          className={`flex h-9 items-center justify-center gap-2 rounded-lg text-[13px] text-ink-muted transition-colors hover:bg-white/60 hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white dark:focus-visible:ring-white/30 ${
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
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen(true)}
            aria-label="Open admin menu"
            className="text-ink hover:bg-page hover:text-ink dark:text-white dark:hover:bg-white/10 dark:hover:text-white"
          >
            <Menu size={20} />
          </Button>
          <Link href="/admin" className="flex items-center gap-2 no-underline" title="Karyoflow admin overview">
            <Logo size={26} tone="auto" />
            <span className="rounded-full bg-[var(--color-neutral-soft)] px-2 py-px text-xs font-medium text-[var(--color-neutral-text)] dark:bg-white/10 dark:text-slate-300">Admin</span>
          </Link>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => logout('/admin/login')}
          aria-label="Sign out of Admin Panel"
          className="text-ink-muted hover:bg-page hover:text-ink dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
        >
          <LogOut size={14} /> Sign Out
        </Button>
      </header>

      {/* Desktop Fixed Sidebar (>= 1024px) */}
      <div
        className="tf-sidebar-spacer"
        aria-hidden="true"
        style={{ width: collapsed ? 76 : 240 }}
      />
      <aside
        data-sidebar-collapsed={collapsed ? 'true' : 'false'}
        className="tf-sidebar-desktop flex-col border-r border-[var(--tf-glass-edge)] bg-[var(--tf-glass-sidebar)] text-ink backdrop-blur-2xl transition-colors dark:border-white/12 dark:bg-[var(--tf-glass-sidebar)] dark:text-white"
        style={{
          width: collapsed ? 76 : 240,
          position: 'fixed',
          top: isImpersonating ? 46 : 0,
          left: 0,
          bottom: 0,
          overflowY: 'auto',
          overflowX: 'hidden',
          flexShrink: 0,
          zIndex: 70,
          transition: 'width 220ms cubic-bezier(0.22, 1, 0.36, 1), background-color 150ms ease',
        }}
      >
        {renderBody(false, collapsed)}
      </aside>

      {/* Mobile / Tablet Drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          aria-label="Super Admin navigation menu"
          className="gap-0 overflow-y-auto border-r border-[var(--tf-glass-edge)] bg-[var(--tf-glass-sidebar)] text-ink backdrop-blur-2xl outline-none data-[side=left]:w-[276px] data-[side=left]:max-w-[85vw] data-[side=left]:sm:max-w-[85vw] dark:border-white/12 dark:bg-[var(--tf-glass-sidebar)] dark:text-white"
        >
          <SheetTitle className="sr-only">Super Admin navigation menu</SheetTitle>
          {renderBody(true, false)}
        </SheetContent>
      </Sheet>
    </>
  );
}
