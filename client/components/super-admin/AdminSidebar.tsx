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
      {/* Brand Badge Header + Circular `<` Toggle */}
      <div
        className={`flex items-center gap-2 pt-5 pb-4 ${
          isCompact ? 'flex-col justify-center gap-2.5 px-2.5' : 'justify-between px-4'
        }`}
      >
        <Link
          href="/admin"
          onClick={() => isDrawer && setMobileOpen(false)}
          className="flex items-center gap-2.5 rounded-full no-underline focus-visible:ring-3 focus-visible:ring-ring/30 dark:focus-visible:ring-white/40 focus-visible:outline-none"
          title="Karyoflow admin overview"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-white/70 bg-white/70 shadow-sm backdrop-blur-md dark:border-white/25 dark:bg-white/15">
            <Logo size={22} tone="auto" markOnly />
          </span>
          {!isCompact && (
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-[15px] font-semibold tracking-tight text-ink dark:text-white">Karyoflow</span>
                <span className="rounded-full border border-black/10 bg-white/60 px-1.5 py-px text-[10px] font-semibold text-ink-muted dark:border-white/20 dark:bg-white/14 dark:text-blue-100">Admin</span>
              </div>
              <div className="text-[11px] text-ink-muted dark:text-blue-100/75">Control console</div>
            </div>
          )}
        </Link>

        {isDrawer ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setMobileOpen(false)}
            aria-label="Close admin menu"
            className="rounded-full border border-[var(--tf-glass-edge)] bg-white/50 text-ink-muted backdrop-blur-md hover:bg-white/80 hover:text-ink dark:border-white/20 dark:bg-white/12 dark:text-slate-100 dark:hover:bg-white/22 dark:hover:text-white"
          >
            <X size={16} />
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={toggleCollapsed}
            aria-label={isCompact ? 'Expand admin sidebar' : 'Collapse admin sidebar'}
            title={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-full border border-[var(--tf-glass-edge)] bg-white/55 text-ink-muted shadow-xs backdrop-blur-md hover:bg-white/85 hover:text-ink dark:border-white/25 dark:bg-white/15 dark:text-white dark:hover:bg-white/25"
          >
            {isCompact ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </Button>
        )}
      </div>

      {/* Glass Capsule Navigation */}
      <nav aria-label="Super Admin navigation" className={`flex flex-1 flex-col gap-1.5 overflow-y-auto pt-2 pb-3 ${isCompact ? 'px-2.5' : 'pl-3.5 pr-0'}`}>
        {!isCompact && (
          <div className="px-3.5 pb-1 text-[11px] font-semibold tracking-wider text-ink-muted/85 uppercase dark:text-blue-100/60">Control Sections</div>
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
              className={`relative flex h-10 items-center text-[13.5px] no-underline transition-all focus-visible:ring-3 focus-visible:ring-ring/30 dark:focus-visible:ring-white/30 focus-visible:outline-none ${
                isCompact
                  ? active
                    ? 'justify-center rounded-full bg-white font-semibold text-slate-900 shadow-lg dark:bg-blue-600 dark:text-white dark:shadow-[0_6px_18px_rgba(37,99,235,0.45)]'
                    : 'justify-center rounded-full border border-white/60 bg-white/40 text-ink-muted backdrop-blur-md hover:bg-white/70 hover:text-ink dark:border-white/14 dark:bg-white/8 dark:text-slate-200 dark:hover:bg-white/15 dark:hover:text-white'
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

      {/* Bottom Signed-in Admin Profile & Logout */}
      <Separator className="bg-black/8 dark:bg-white/12" />
      <div className={`flex flex-col gap-2.5 p-3 ${isCompact ? 'items-center px-2' : 'px-3.5'}`}>
        {!isCompact ? (
          <div className="rounded-2xl border border-white/75 bg-white/50 px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] backdrop-blur-md dark:border-white/15 dark:bg-white/8 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-primary dark:text-emerald-300">
              <ShieldCheck size={12} /> Root Admin Verified
            </div>
            <div className="mt-1 truncate text-[13px] font-semibold text-ink dark:text-white">
              {user?.name || 'Super Admin'}
            </div>
            <div className="truncate text-[11.5px] text-ink-muted dark:text-blue-100/70">
              {user?.email}
            </div>
          </div>
        ) : (
          <div
            title={`Root Admin Verified: ${user?.name || 'Super Admin'}`}
            className="flex size-9 items-center justify-center rounded-full border border-white/70 bg-white/55 text-ink-muted backdrop-blur-md dark:border-white/18 dark:bg-white/12 dark:text-emerald-300"
          >
            <ShieldCheck size={16} />
          </div>
        )}

        <button
          type="button"
          onClick={() => logout('/admin/login')}
          aria-label="Sign out of Admin Panel"
          title="Sign Out"
          className={`flex h-9 items-center justify-center gap-2 rounded-full border border-white/65 bg-white/45 text-[13px] font-medium text-ink-muted backdrop-blur-md transition-colors hover:bg-white/75 hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none dark:border-white/14 dark:bg-white/8 dark:text-slate-200 dark:hover:bg-white/16 dark:hover:text-white dark:focus-visible:ring-white/30 ${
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

      {/* Desktop Floating Glassy Sidebar (>= 1024px) */}
      <div
        className="tf-sidebar-spacer"
        aria-hidden="true"
        style={{ width: collapsed ? 100 : 268 }}
      />
      <aside
        data-sidebar-collapsed={collapsed ? 'true' : 'false'}
        className="tf-sidebar-desktop flex-col text-ink transition-colors dark:text-white"
        style={{
          width: collapsed ? 76 : 246,
          position: 'fixed',
          top: isImpersonating ? 58 : 12,
          left: 12,
          bottom: 12,
          overflowY: 'auto',
          overflowX: 'hidden',
          flexShrink: 0,
          zIndex: 70,
          transition: 'width 240ms cubic-bezier(0.22, 1, 0.36, 1), background-color 150ms ease',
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
          className="tf-glass-sheet-sidebar gap-0 overflow-y-auto border-r border-white/70 text-ink outline-none data-[side=left]:w-[282px] data-[side=left]:max-w-[85vw] data-[side=left]:sm:max-w-[85vw] dark:border-white/15 dark:text-white"
        >
          <SheetTitle className="sr-only">Super Admin navigation menu</SheetTitle>
          {renderBody(true, false)}
        </SheetContent>
      </Sheet>
    </>
  );
}
