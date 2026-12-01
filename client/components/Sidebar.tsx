'use client';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '../lib/auth-context';
import { authApi, notificationsApi } from '../lib/api';
import { useRealtimeEvent } from '../lib/realtime-context';
import { useFocusTrap } from '../lib/useFocusTrap';
import {
  LayoutDashboard, FolderKanban, CheckSquare, Settings, LogOut,
  Zap, Bell, LucideIcon, Search, Video, CreditCard, Crown,
  Sparkles, ArrowRight, Menu, X, Clock
} from 'lucide-react';
import NotificationsPanel from './NotificationsPanel';
import CommandPalette from './CommandPalette';

interface NavItem { label: string; href: string; icon: LucideIcon }

const nav: NavItem[] = [
  { label: 'Dashboard',  href: '/dashboard',  icon: LayoutDashboard },
  { label: 'Projects',   href: '/projects',   icon: FolderKanban },
  { label: 'My Tasks',   href: '/tasks',      icon: CheckSquare },
  { label: 'Attendance', href: '/attendance', icon: Clock },
  { label: 'Meetings',   href: '/meetings',   icon: Video },
  { label: 'Billing',    href: '/billing',    icon: CreditCard },
  { label: 'Settings',   href: '/settings',   icon: Settings },
];

export default function Sidebar() {
  const { user, logout, setUser, subscription, isCoveredByAdmin, ownedProjectsCount, isImpersonating } = useAuth();
  const pathname = usePathname();
  const [notifsOpen, setNotifsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [now, setNow] = useState<number>(() => Date.now());
  const mobileDrawerRef = useRef<HTMLElement>(null);

  useFocusTrap({
    containerRef: mobileDrawerRef,
    isOpen: mobileOpen,
    onClose: () => setMobileOpen(false),
  });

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

  const isTrialing = Boolean(
    subscription?.status === 'trialing' &&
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

  // Escape key & scroll lock for mobile drawer
  useEffect(() => {
    if (!mobileOpen) return;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen]);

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
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            style={{
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 8,
              padding: 6,
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* ⌘K Command Palette Quick Launcher */}
      <div style={{ padding: '0 12px 10px' }}>
        <button
          onClick={() => {
            if (isDrawer) setMobileOpen(false);
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }));
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            padding: '8px 12px',
            background: 'rgba(255, 255, 255, 0.025)',
            border: '1px solid rgba(255, 255, 255, 0.06)',
            borderRadius: 8,
            color: 'var(--text-muted)',
            fontSize: 12,
            fontFamily: 'Outfit, sans-serif',
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Search size={14} color="var(--accent-primary)" />
            <span>Search…</span>
          </div>
          <kbd style={{ fontSize: 10, padding: '2px 5px', borderRadius: 4, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)' }}>⌘K</kbd>
        </button>
      </div>

      {/* Nav */}
      <nav style={{ flex:1, padding:'6px 12px', display:'flex', flexDirection:'column', gap:2, overflowY: 'auto' }}>
        {nav.map(({ label, href, icon: Icon }) => {
          const active = pathname === href || (href !== '/dashboard' && pathname.startsWith(href));
          return (
            <Link key={href} href={href} onClick={() => isDrawer && setMobileOpen(false)} style={{ textDecoration:'none' }}>
              <div style={{
                display:'flex', alignItems:'center', gap:12, padding:'8px 14px',
                borderRadius:10, cursor:'pointer', transition:'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                background: active ? 'rgba(129, 140, 248, 0.1)' : 'transparent',
                color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                fontFamily:'Outfit, sans-serif', fontSize:14, fontWeight: active ? 500 : 400,
                borderLeft: active ? '3px solid var(--accent-primary)' : '3px solid transparent',
              }}
              onMouseEnter={(e) => { if(!active) { e.currentTarget.style.background = 'rgba(255,255,255,0.03)'; e.currentTarget.style.color = 'var(--text-primary)'; } }}
              onMouseLeave={(e) => { if(!active) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-secondary)'; } }}>
                <Icon size={18} color={active ? 'var(--accent-primary)' : 'currentColor'} />
                {label}
              </div>
            </Link>
          );
        })}

        {/* Super Admin Panel link (Visible to Super Admins) */}
        {user?.isSuperAdmin && (
          <Link href="/super-admin" onClick={() => isDrawer && setMobileOpen(false)} style={{ textDecoration: 'none', marginTop: 10 }}>
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px',
              borderRadius: 10, cursor: 'pointer', transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
              background: pathname === '/super-admin' ? 'rgba(251, 191, 36, 0.15)' : 'rgba(251, 191, 36, 0.05)',
              color: pathname === '/super-admin' ? '#fbbf24' : 'var(--text-secondary)',
              fontFamily: 'Outfit, sans-serif', fontSize: 14, fontWeight: 500,
              border: pathname === '/super-admin' ? '1px solid rgba(251, 191, 36, 0.4)' : '1px solid rgba(251, 191, 36, 0.15)',
              boxShadow: pathname === '/super-admin' ? '0 0 15px rgba(251, 191, 36, 0.2)' : 'none',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Crown size={18} color="#fbbf24" />
                <span style={{ color: pathname === '/super-admin' ? '#fbbf24' : 'var(--text-primary)' }}>Super Admin</span>
              </div>
              <span style={{ fontSize: 9, padding: '2px 6px', borderRadius: 10, background: 'rgba(251, 191, 36, 0.2)', color: '#fbbf24', fontWeight: 700 }}>
                VIP
              </span>
            </div>
          </Link>
        )}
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

          <div style={{
            width: '100%',
            height: 4,
            background: 'rgba(255, 255, 255, 0.08)',
            borderRadius: 2,
            overflow: 'hidden',
            marginBottom: 8,
          }}>
            <div style={{
              width: `${percentUsed}%`,
              height: '100%',
              background: isUrgent ? '#ef4444' : 'linear-gradient(90deg, #f59e0b, #fbbf24)',
              borderRadius: 2,
            }} />
          </div>

          <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontFamily: 'Outfit, sans-serif', marginBottom: 10, lineHeight: 1.4 }}>
            Ends on <strong style={{ color: 'var(--text-primary)' }}>{formattedEndDate}</strong>
          </div>

          <Link
            href="/billing"
            onClick={() => isDrawer && setMobileOpen(false)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              padding: '8px 12px',
              borderRadius: 8,
              fontSize: 12,
              fontWeight: 600,
              fontFamily: 'Outfit, sans-serif',
              textDecoration: 'none',
              color: '#fff',
              background: isUrgent
                ? 'linear-gradient(135deg, #ef4444, #dc2626)'
                : 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
            }}
          >
            <CreditCard size={13} />
            <span>Pay for Subscription</span>
            <ArrowRight size={13} />
          </Link>
        </div>
      )}

      {/* User & Controls */}
      <div style={{ padding:'12px 14px', borderTop:'1px solid var(--bg-border)' }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'8px 10px', borderRadius:12, marginBottom:10, background:'rgba(255,255,255,0.02)', border:'1px solid rgba(255,255,255,0.05)' }}>
          <div style={{ display:'flex', alignItems:'center', gap:10, overflow:'hidden' }}>
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt={user.name}
                style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover', flexShrink: 0, border: '1.5px solid rgba(129, 140, 248, 0.5)' }}
              />
            ) : (
              <div style={{ width:32, height:32, borderRadius:'50%', background:'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))', display:'flex', alignItems:'center', justifyContent:'center', fontFamily:'Outfit, sans-serif', fontSize:14, color:'#fff', fontWeight:500, flexShrink:0 }}>
                {user?.name?.[0]?.toUpperCase() ?? 'U'}
              </div>
            )}
            <div style={{ overflow:'hidden' }}>
              <div style={{ fontSize:13, color:'var(--text-primary)', fontWeight:500, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', fontFamily:'Outfit, sans-serif' }}>{user?.name}</div>
              <div style={{ fontSize:11, color:'var(--text-muted)', fontFamily:'Outfit, sans-serif', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{user?.email}</div>
            </div>
          </div>

          <button 
            onClick={() => {
              if (isDrawer) setMobileOpen(false);
              setNotifsOpen(true);
            }}
            aria-label={unreadCount > 0 ? `Open notifications (${unreadCount} unread)` : 'Open notifications'}
            style={{ background:'none', border:'none', cursor:'pointer', color:'var(--text-secondary)', display:'flex', padding:4, position:'relative', transition:'all 0.2s' }}
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span style={{ position:'absolute', top:1, right:2, minWidth:8, height:8, borderRadius:'50%', background:'var(--amber)', boxShadow:'0 0 8px var(--amber)' }} />
            )}
          </button>
        </div>

        <div style={{ display:'flex', gap: 8, marginBottom: 8 }}>
          <button 
            className={user?.isClockedIn ? 'btn-secondary' : 'btn-primary'} 
            style={{ 
              flex: 1, 
              padding: '8px 10px', 
              fontSize: 12, 
              fontFamily: 'Outfit, sans-serif',
              fontWeight: 500,
              justifyContent: 'center', 
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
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
          </button>
        </div>

        <button className="btn-ghost" style={{ width:'100%', justifyContent:'center', padding:'10px', fontSize:13 }} onClick={logout}>
          <LogOut size={16} /> Logout
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile / Tablet Sticky Header Bar (< 1024px) */}
      <header className="tf-mobile-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            style={{
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 9,
              padding: '7px 9px',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Menu size={19} />
          </button>
          <Link href="/dashboard" style={{ display: 'flex', alignItems: 'center', gap: 9, textDecoration: 'none' }}>
            <div style={{ width: 28, height: 28, background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))', borderRadius: 7, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Zap size={14} color="#fff" fill="#fff" />
            </div>
            <span style={{ fontFamily: 'Fraunces, serif', fontSize: 18, fontWeight: 500, color: 'var(--text-primary)' }}>TaskForge</span>
          </Link>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))}
            aria-label="Quick search"
            style={{
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: 8,
              padding: 7,
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              display: 'flex',
            }}
          >
            <Search size={17} />
          </button>
          <button
            type="button"
            onClick={() => setNotifsOpen(true)}
            aria-label={unreadCount > 0 ? `Open notifications (${unreadCount} unread)` : 'Open notifications'}
            style={{
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: 8,
              padding: 7,
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              display: 'flex',
              position: 'relative',
            }}
          >
            <Bell size={17} />
            {unreadCount > 0 && (
              <span style={{ position: 'absolute', top: 4, right: 5, width: 7, height: 7, borderRadius: '50%', background: 'var(--amber)' }} />
            )}
          </button>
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
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.72)',
            backdropFilter: 'blur(6px)',
            zIndex: 1100,
            display: 'flex',
          }}
        >
          <aside
            ref={mobileDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 276,
              maxWidth: '85vw',
              height: '100%',
              background: 'rgba(12, 12, 18, 0.98)',
              borderRight: '1px solid var(--bg-border)',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '20px 0 50px rgba(0, 0, 0, 0.65)',
              overflowY: 'auto',
              outline: 'none',
            }}
          >
            {sidebarBody(true)}
          </aside>
        </div>
      )}

      <NotificationsPanel
        isOpen={notifsOpen}
        onClose={() => setNotifsOpen(false)}
        onUnreadChange={setUnreadCount}
      />
      <CommandPalette />
    </>
  );
}
