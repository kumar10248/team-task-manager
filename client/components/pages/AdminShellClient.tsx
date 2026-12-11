'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import type { ServerSessionPayload } from '@/lib/serverApi';
import {
  getAdminHomeRoute,
  getAdminSectionForPath,
  hasAdminPermission,
  isAdminPanelAccount,
  isAuthorizedSuperAdminAccount,
} from '@/lib/adminConfig';
import { Button } from '@/components/ui/button';
import ImpersonationBanner from '@/components/ImpersonationBanner';
import AdminSidebar from '@/components/super-admin/AdminSidebar';
import AdminLoginScreen from '@/components/super-admin/AdminLoginScreen';

export default function AdminShellClient({
  children,
  initialSession = null,
}: {
  children: React.ReactNode;
  initialSession?: ServerSessionPayload | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout, refreshUser } = useAuth();
  const activeUser = user ?? initialSession?.user ?? null;
  const effectiveLoading = loading && !initialSession;

  // Page-wise access: staff admins only see the admin pages they were granted.
  const section = getAdminSectionForPath(pathname);
  const canOpenSection =
    !section ||
    (section === 'admins'
      ? isAuthorizedSuperAdminAccount(activeUser)
      : hasAdminPermission(activeUser, section, 'read'));
  const homeRoute = isAdminPanelAccount(activeUser) ? getAdminHomeRoute(activeUser) : null;
  // A staff admin without Overview lands on their first allowed page instead.
  const redirectTo =
    pathname === '/admin' && !canOpenSection && homeRoute && homeRoute !== '/admin' ? homeRoute : null;

  // Staff admins re-check their permissions on every page change, so edits by
  // the Super Admin apply without a reload (the server enforces them anyway).
  const isStaff = Boolean(user?.isAdmin && !user?.isSuperAdmin);
  useEffect(() => {
    if (isStaff) void refreshUser();
  }, [isStaff, pathname, refreshUser]);

  useEffect(() => {
    if (!effectiveLoading && redirectTo) router.replace(redirectTo);
  }, [effectiveLoading, redirectTo, router]);

  if (pathname === '/admin/login') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', width: '100%', background: 'var(--color-bg)' }}>
        <ImpersonationBanner />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, width: '100%' }}>
          {children}
        </div>
      </div>
    );
  }

  if (effectiveLoading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--color-bg)',
          color: 'var(--color-text-muted)',
          fontSize: 14,
        }}
      >
        Verifying admin session…
      </div>
    );
  }

  if (!isAdminPanelAccount(activeUser)) {
    return <AdminLoginScreen />;
  }

  const noAccess = !canOpenSection && !redirectTo;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', width: '100%', background: 'var(--color-bg)' }}>
      <ImpersonationBanner />
      <div style={{ display: 'flex', flex: 1, minHeight: 0, width: '100%' }}>
        <AdminSidebar />
        <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '32px 32px 48px', overflowX: 'clip' }}>
          {noAccess ? (
            <div className="mx-auto mt-16 max-w-md rounded-2xl border border-line bg-surface p-8 text-center shadow-[var(--shadow-card)]">
              <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-danger-soft">
                <ShieldAlert size={22} className="text-danger" />
              </div>
              <h1 className="mb-2 text-xl font-semibold text-heading">No access to this page</h1>
              <p className="mb-6 text-sm leading-relaxed text-ink-muted">
                {homeRoute
                  ? 'Your admin account has not been given access to this page. Ask the Super Admin if you need it.'
                  : 'Your admin account has not been given access to any admin page yet. Ask the Super Admin to set your permissions.'}
              </p>
              {homeRoute ? (
                <Button render={<Link href={homeRoute} />} className="no-underline">
                  Go to my admin pages
                </Button>
              ) : (
                <Button type="button" variant="outline" onClick={() => logout('/admin/login')}>
                  Sign out
                </Button>
              )}
            </div>
          ) : redirectTo ? null : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
