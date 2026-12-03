'use client';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { useFocusTrap } from '@/lib/useFocusTrap';
import {
  Crown,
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
  const mobileDrawerRef = useRef<HTMLElement>(null);

  useFocusTrap({
    containerRef: mobileDrawerRef,
    isOpen: mobileOpen,
    onClose: () => setMobileOpen(false),
  });

  useEffect(() => {
    const timer = setTimeout(() => setMobileOpen(false), 0);
    return () => clearTimeout(timer);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen]);

  const isNavActive = (href: string) => {
    if (href === '/admin') return pathname === '/admin';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const renderBody = (isDrawer: boolean) => (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Brand Header */}
      <div
        style={{
          padding: '22px 18px 18px',
          borderBottom: '1px solid rgba(251, 191, 36, 0.16)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <Link
          href="/admin"
          onClick={() => isDrawer && setMobileOpen(false)}
          style={{ display: 'flex', alignItems: 'center', gap: 11, textDecoration: 'none', minWidth: 0 }}
        >
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 11,
              background: 'linear-gradient(135deg, rgba(251, 191, 36, 0.3), rgba(245, 158, 11, 0.18))',
              border: '1px solid rgba(251, 191, 36, 0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: '0 0 18px rgba(251, 191, 36, 0.25)',
            }}
          >
            <Crown size={18} color="#fbbf24" />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontFamily: 'Fraunces, serif', fontSize: 17, fontWeight: 500, color: 'var(--text-primary)', lineHeight: 1.15 }}>
              TaskForge
            </div>
            <div
              style={{
                fontSize: 9.5,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: '#fbbf24',
                fontWeight: 700,
                marginTop: 2,
              }}
            >
              Super Admin
            </div>
          </div>
        </Link>

        {isDrawer && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close admin menu"
            style={{
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 8,
              padding: 6,
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              display: 'flex',
            }}
          >
            <X size={17} />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav aria-label="Super Admin navigation" style={{ flex: 1, padding: '16px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-muted)', padding: '0 10px 6px' }}>
          Control Sections
        </div>
        {ADMIN_NAV.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => isDrawer && setMobileOpen(false)}
              style={{ textDecoration: 'none' }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '10px 12px',
                  borderRadius: 10,
                  cursor: 'pointer',
                  transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                  background: active ? 'rgba(251, 191, 36, 0.14)' : 'transparent',
                  border: active ? '1px solid rgba(251, 191, 36, 0.35)' : '1px solid transparent',
                  boxShadow: active ? '0 0 18px rgba(251, 191, 36, 0.12)' : 'none',
                }}
              >
                <div
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 8,
                    background: active ? 'rgba(251, 191, 36, 0.18)' : 'rgba(255,255,255,0.03)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Icon size={16} color={active ? '#fbbf24' : 'var(--text-secondary)'} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 13.5,
                      fontWeight: active ? 600 : 500,
                      color: active ? '#fbbf24' : 'var(--text-primary)',
                      lineHeight: 1.2,
                    }}
                  >
                    {item.label}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{item.description}</div>
                </div>
              </div>
            </Link>
          );
        })}
      </nav>

      {/* Bottom Signed-in Admin Profile & Logout */}
      <div style={{ padding: '14px 12px 18px', borderTop: '1px solid rgba(255,255,255,0.06)', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 10,
            background: 'rgba(251, 191, 36, 0.06)',
            border: '1px solid rgba(251, 191, 36, 0.18)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, fontWeight: 700, color: '#4ade80', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
            <ShieldCheck size={12} /> Root Admin Verified
          </div>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {user?.name || 'Super Admin'}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {user?.email}
          </div>
        </div>

        <button
          type="button"
          onClick={() => logout('/admin/login')}
          className="btn-ghost"
          style={{
            width: '100%',
            justifyContent: 'center',
            padding: '10px',
            fontSize: 13,
            color: '#fca5a5',
            borderColor: 'rgba(239, 68, 68, 0.25)',
          }}
        >
          <LogOut size={15} /> Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile / Tablet Top Sticky Header (< 1024px) */}
      <header className="tf-mobile-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open admin menu"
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
          <Link href="/admin" style={{ display: 'flex', alignItems: 'center', gap: 9, textDecoration: 'none' }}>
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                background: 'linear-gradient(135deg, rgba(251, 191, 36, 0.3), rgba(245, 158, 11, 0.2))',
                border: '1px solid rgba(251, 191, 36, 0.4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Crown size={14} color="#fbbf24" />
            </div>
            <span style={{ fontFamily: 'Fraunces, serif', fontSize: 17, fontWeight: 500, color: 'var(--text-primary)' }}>
              TaskForge Admin
            </span>
          </Link>
        </div>

        <button
          type="button"
          onClick={() => logout('/admin/login')}
          aria-label="Sign out of Admin Panel"
          style={{
            background: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.25)',
            borderRadius: 8,
            padding: '6px 10px',
            color: '#fca5a5',
            fontSize: 12,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <LogOut size={14} /> Sign Out
        </button>
      </header>

      {/* Desktop Fixed Sidebar (>= 1024px) */}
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
          background: 'rgba(10, 10, 16, 0.92)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderRight: '1px solid rgba(251, 191, 36, 0.14)',
          flexDirection: 'column',
          flexShrink: 0,
          zIndex: 70,
        }}
      >
        {renderBody(false)}
      </aside>

      {/* Mobile / Tablet Drawer */}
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
            aria-label="Super Admin navigation menu"
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 276,
              maxWidth: '85vw',
              height: '100%',
              background: 'rgba(12, 12, 18, 0.98)',
              borderRight: '1px solid rgba(251, 191, 36, 0.18)',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '20px 0 50px rgba(0, 0, 0, 0.65)',
              overflowY: 'auto',
              outline: 'none',
            }}
          >
            {renderBody(true)}
          </aside>
        </div>
      )}
    </>
  );
}
