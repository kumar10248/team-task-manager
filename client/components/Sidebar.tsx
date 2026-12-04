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
  Zap, Bell, LucideIcon, Search, Video, CreditCard,
  Sparkles, ArrowRight, Menu, X, Clock
} from 'lucide-react';
import NotificationsPanel from './NotificationsPanel';
import CommandPalette from './CommandPalette';
import { Button } from '@/components/ui/button';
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
      <div style={{ padding: isDrawer ? '20px 20px 14px' : '18px 18px 10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Link
          href="/"
          onClick={() => isDrawer && setMobileOpen(false)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            textDecoration: 'none',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
          }}
          title="Go to TaskForge Home"
        >
          <div style={{ width:32, height:32, background:'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))', borderRadius:8, display:'flex', alignItems:'center', justifyContent:'center', boxShadow:'0 0 15px var(--accent-glow)' }}>
            <Zap size={16} color="#fff" fill="#fff" />
          </div>
          <span style={{ fontFamily:'Fraunces, serif', fontSize:20, fontWeight:500, color:'var(--text-primary)', letterSpacing:'-0.02em' }}>TaskForge</span>
        </Link>

        {isDrawer && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="border-white/10 bg-white/5 text-[var(--text-secondary)] dark:border-white/10 dark:bg-white/5"
          >
            <X size={18} />
          </Button>
        )}
      </div>

      {/* ⌘K Command Palette Quick Launcher */}
      <div style={{ padding: '0 12px 10px' }}>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            if (isDrawer) setMobileOpen(false);
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }));
          }}
          className="h-auto w-full justify-between border-white/[0.06] bg-white/[0.025] px-3 py-2 text-xs font-normal text-[var(--text-muted)] dark:border-white/[0.06] dark:bg-white/[0.025]"
          style={{ fontFamily: 'Outfit, sans-serif' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Search size={14} color="var(--accent-primary)" />
            <span>Search…</span>
          </div>
          <kbd style={{ fontSize: 10, padding: '2px 5px', borderRadius: 4, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)' }}>⌘K</kbd>
        </Button>
      </div>

      {/* Nav */}
      <nav style={{ flex:1, padding:'6px 12px', display:'flex', flexDirection:'column', gap:2, overflowY: 'auto' }}>
        {nav.filter((item) => hasPageAccess(user, item.key)).map(({ label, href, icon: Icon }) => {
          const active = pathname === href || (href !== '/dashboard' && pathname.startsWith(href));
          return (
            <Button
              key={href}
              variant="ghost"
              render={<Link href={href} />}
              onClick={() => isDrawer && setMobileOpen(false)}
              aria-current={active ? 'page' : undefined}
              className={`h-auto w-full justify-start gap-3 rounded-[10px] border-0 border-l-[3px] px-3.5 py-2 text-sm no-underline ${
                active
                  ? 'border-l-indigo-400 bg-indigo-400/10 font-medium text-[var(--text-primary)] hover:bg-indigo-400/10 dark:hover:bg-indigo-400/10'
                  : 'border-l-transparent font-normal text-[var(--text-secondary)] hover:bg-white/[0.03] hover:text-[var(--text-primary)] dark:hover:bg-white/[0.03]'
              }`}
              style={{ fontFamily: 'Outfit, sans-serif' }}
            >
              <Icon size={18} color={active ? 'var(--accent-primary)' : 'currentColor'} />
              {label}
            </Button>
          );
        })}

      </nav>

      {/* Persistent Free Trial Card */}
      {isTrialing && (
        <div style={{
          margin: '0 12px 10px',
          padding: '10px 12px',
          borderRadius: 12,
          background: isUrgent
            ? 'linear-gradient(135deg, rgba(239, 68, 68, 0.14), rgba(220, 38, 38, 0.06))'
            : 'linear-gradient(135deg, rgba(251, 191, 36, 0.12), rgba(245, 158, 11, 0.04))',
          border: isUrgent
            ? '1px solid rgba(239, 68, 68, 0.4)'
            : '1px solid rgba(251, 191, 36, 0.35)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{
              fontSize: 10,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              fontWeight: 700,
              color: isUrgent ? '#f87171' : '#fbbf24',
              fontFamily: 'Outfit, sans-serif',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}>
              <Sparkles size={11} /> 14-Day Free Trial
            </span>
            <span style={{
              fontSize: 11,
              fontWeight: 700,
              color: isUrgent ? '#f87171' : '#fbbf24',
              fontFamily: 'Outfit, sans-serif',
            }}>
              {daysRemaining}d left
            </span>
          </div>

          <Progress
            value={percentUsed}
            aria-label="Trial period used"
            className={`mb-2 **:data-[slot=progress-track]:h-1 **:data-[slot=progress-track]:rounded-[2px] **:data-[slot=progress-track]:bg-white/[0.08] **:data-[slot=progress-indicator]:rounded-[2px] ${
              isUrgent
                ? '**:data-[slot=progress-indicator]:bg-[#ef4444]'
                : '**:data-[slot=progress-indicator]:bg-linear-to-r **:data-[slot=progress-indicator]:from-[#f59e0b] **:data-[slot=progress-indicator]:to-[#fbbf24]'
            }`}
          />

          <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontFamily: 'Outfit, sans-serif', marginBottom: 10, lineHeight: 1.4 }}>
            Ends on <strong style={{ color: 'var(--text-primary)' }}>{formattedEndDate}</strong>
          </div>

          <Button
            render={<Link href="/billing" />}
            onClick={() => isDrawer && setMobileOpen(false)}
            className="h-auto w-full px-3 py-2 text-xs font-semibold text-white no-underline hover:brightness-110"
            style={{
              fontFamily: 'Outfit, sans-serif',
              background: isUrgent
                ? 'linear-gradient(135deg, #ef4444, #dc2626)'
                : 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
            }}
          >
            <CreditCard size={13} />
            <span>Pay for Subscription</span>
            <ArrowRight size={13} />
          </Button>
        </div>
      )}

      {/* User & Controls */}
      <Separator className="bg-[var(--bg-border)]" />
      <div style={{ padding:'12px 14px' }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'8px 10px', borderRadius:12, marginBottom:10, background:'rgba(255,255,255,0.02)', border:'1px solid rgba(255,255,255,0.05)' }}>
          <div style={{ display:'flex', alignItems:'center', gap:10, overflow:'hidden' }}>
            <Avatar className="after:hidden">
              {user?.avatar && (
                <AvatarImage
                  src={user.avatar}
                  alt={user.name}
                  className="border-[1.5px] border-[rgba(129,140,248,0.5)]"
                />
              )}
              <AvatarFallback
                className="bg-linear-135 from-[var(--accent-primary)] to-[var(--accent-secondary)] text-sm font-medium text-white"
                style={{ fontFamily: 'Outfit, sans-serif' }}
              >
                {user?.name?.[0]?.toUpperCase() ?? 'U'}
              </AvatarFallback>
            </Avatar>
            <div style={{ overflow:'hidden' }}>
              <div style={{ fontSize:13, color:'var(--text-primary)', fontWeight:500, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', fontFamily:'Outfit, sans-serif' }}>{user?.name}</div>
              <div style={{ fontSize:11, color:'var(--text-muted)', fontFamily:'Outfit, sans-serif', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{user?.email}</div>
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
            className="relative text-[var(--text-secondary)]"
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span style={{ position:'absolute', top:1, right:2, minWidth:8, height:8, borderRadius:'50%', background:'var(--amber)', boxShadow:'0 0 8px var(--amber)' }} />
            )}
          </Button>
        </div>

        <div style={{ display:'flex', gap: 8, marginBottom: 8 }}>
          <Button
            type="button"
            variant={user?.isClockedIn ? 'secondary' : 'default'}
            className={`h-auto flex-1 px-2.5 py-2 text-xs font-medium ${
              user?.isClockedIn
                ? ''
                : 'bg-linear-to-br from-[var(--accent-primary)] to-[var(--accent-secondary)] text-white hover:brightness-110'
            }`}
            style={{ fontFamily: 'Outfit, sans-serif' }}
            onClick={async () => {
              try {
                const res = user?.isClockedIn ? await authApi.clockOut() : await authApi.clockIn();
                if (res.success && setUser) {
                  setUser(res.user);
                }
              } catch {}
            }}
          >
            {user?.isClockedIn && (
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#4ade80', boxShadow: '0 0 8px #4ade80', display: 'inline-block', flexShrink: 0 }} />
            )}
            {user?.isClockedIn ? `Clock Out (${durationStr || '0h 0m'})` : 'Clock In'}
          </Button>
        </div>

        <Button
          type="button"
          variant="outline"
          className="h-10 w-full border-white/10 bg-white/[0.03] text-[13px] text-[var(--text-secondary)] dark:border-white/10 dark:bg-white/[0.03]"
          onClick={() => logout()}
        >
          <LogOut size={16} /> Logout
        </Button>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile / Tablet Sticky Header Bar (< 1024px) */}
      <header className="tf-mobile-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Button
            type="button"
            variant="outline"
            size="icon-lg"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="rounded-[9px] border-white/10 bg-white/[0.04] text-[var(--text-primary)] dark:border-white/10 dark:bg-white/[0.04]"
          >
            <Menu size={19} />
          </Button>
          <Link href="/dashboard" style={{ display: 'flex', alignItems: 'center', gap: 9, textDecoration: 'none' }}>
            <div style={{ width: 28, height: 28, background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))', borderRadius: 7, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Zap size={14} color="#fff" fill="#fff" />
            </div>
            <span style={{ fontFamily: 'Fraunces, serif', fontSize: 18, fontWeight: 500, color: 'var(--text-primary)' }}>TaskForge</span>
          </Link>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))}
            aria-label="Quick search"
            className="border-white/[0.08] bg-white/[0.04] text-[var(--text-secondary)] dark:border-white/[0.08] dark:bg-white/[0.04]"
          >
            <Search size={17} />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => setNotifsOpen(true)}
            aria-label={unreadCount > 0 ? `Open notifications (${unreadCount} unread)` : 'Open notifications'}
            className="relative border-white/[0.08] bg-white/[0.04] text-[var(--text-secondary)] dark:border-white/[0.08] dark:bg-white/[0.04]"
          >
            <Bell size={17} />
            {unreadCount > 0 && (
              <span style={{ position: 'absolute', top: 4, right: 5, width: 7, height: 7, borderRadius: '50%', background: 'var(--amber)' }} />
            )}
          </Button>
        </div>
      </header>

      {/* Desktop & Laptop Fixed Sidebar (>= 1024px) */}
      <div className="tf-sidebar-spacer" aria-hidden="true" />
      <aside
        className="tf-sidebar-desktop"
        style={{
          width: 240,
          position: 'fixed',
          top: isImpersonating ? 46 : 0,
          left: 0,
          bottom: 0,
          overflowY: 'auto',
          background: 'rgba(10, 10, 16, 0.88)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderRight: '1px solid var(--bg-border)',
          flexDirection: 'column',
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
          className="gap-0 overflow-y-auto border-r-[var(--bg-border)] bg-[rgba(12,12,18,0.98)] text-[var(--text-primary)] shadow-[20px_0_50px_rgba(0,0,0,0.65)] outline-none data-[side=left]:w-[276px] data-[side=left]:max-w-[85vw] data-[side=left]:sm:max-w-[85vw]"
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
