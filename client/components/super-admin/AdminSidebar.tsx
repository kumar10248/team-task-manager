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

export default function AdminSidebar() {
  const { user, logout, isImpersonating } = useAuth();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Close mobile drawer on route change
  useEffect(() => {
    const timer = setTimeout(() => setMobileOpen(false), 0);
    return () => clearTimeout(timer);
  }, [pathname]);

  const isNavActive = (href: string) => {
    if (href === '/admin') return pathname === '/admin';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const renderBody = (isDrawer: boolean) => (
    <>
      {/* Brand Header */}
      <div className="flex items-center justify-between px-4 pt-5 pb-4">
        <Link
          href="/admin"
          onClick={() => isDrawer && setMobileOpen(false)}
          className="flex items-center gap-2 rounded-lg no-underline focus-visible:ring-3 focus-visible:ring-ring/30 dark:focus-visible:ring-white/40 focus-visible:outline-none"
          title="Karyoflow admin overview"
        >
          <Logo size={28} tone="auto" />
          <span className="rounded-full bg-[var(--color-neutral-soft)] px-2 py-px text-xs font-medium text-[var(--color-neutral-text)] dark:bg-white/10 dark:text-slate-300">Admin</span>
        </Link>

        {isDrawer && (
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
        )}
      </div>

      {/* Navigation */}
      <nav aria-label="Super Admin navigation" className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-1">
        <div className="px-3 pb-2 text-xs font-medium text-ink-muted dark:text-slate-400">Control Sections</div>
        {ADMIN_NAV.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => isDrawer && setMobileOpen(false)}
              aria-current={active ? 'page' : undefined}
              title={item.description}
              className={`relative flex h-9 items-center gap-3 rounded-lg px-3 text-sm no-underline transition-colors focus-visible:ring-3 focus-visible:ring-ring/30 dark:focus-visible:ring-white/30 focus-visible:outline-none ${
                active
                  ? 'bg-primary/10 font-medium text-primary dark:bg-white/10 dark:text-white'
                  : 'font-normal text-ink-muted hover:bg-page hover:text-ink dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white'
              }`}
            >
              {active && <span aria-hidden="true" className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-primary dark:bg-teal" />}
              <Icon size={18} className={active ? 'text-primary dark:text-white' : 'text-ink-muted dark:text-slate-400'} />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Bottom Signed-in Admin Profile & Logout */}
      <Separator className="bg-border dark:bg-white/10" />
      <div className="flex flex-col gap-3 p-3">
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

        <button
          type="button"
          onClick={() => logout('/admin/login')}
          className="flex h-9 w-full items-center justify-center gap-2 rounded-lg text-[13px] text-ink-muted transition-colors hover:bg-page hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white dark:focus-visible:ring-white/30"
        >
          <LogOut size={15} /> Sign Out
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
        {renderBody(false)}
      </aside>

      {/* Mobile / Tablet Drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          aria-label="Super Admin navigation menu"
          className="gap-0 overflow-y-auto border-r border-[var(--tf-glass-edge)] bg-[var(--tf-glass-sidebar)] text-ink backdrop-blur-2xl outline-none data-[side=left]:w-[276px] data-[side=left]:max-w-[85vw] data-[side=left]:sm:max-w-[85vw] dark:border-white/10 dark:bg-[var(--tf-glass-sidebar)] dark:text-white"
        >
          <SheetTitle className="sr-only">Super Admin navigation menu</SheetTitle>
          {renderBody(true)}
        </SheetContent>
      </Sheet>
    </>
  );
}
