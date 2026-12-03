'use client';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import type { ServerSessionPayload } from '@/lib/serverApi';
import { isAuthorizedSuperAdminAccount } from '@/lib/adminConfig';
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
  const { user, loading } = useAuth();
  const activeUser = user ?? initialSession?.user ?? null;
  const effectiveLoading = loading && !initialSession;

  if (pathname === '/admin/login') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', width: '100%', background: 'var(--bg-base)' }}>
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
          background: '#050507',
          color: 'var(--text-muted)',
          fontSize: 14,
          fontFamily: 'Outfit, sans-serif',
        }}
      >
        Verifying Super Admin session…
      </div>
    );
  }

  if (!isAuthorizedSuperAdminAccount(activeUser)) {
    return <AdminLoginScreen />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', width: '100%', background: 'var(--bg-base)' }}>
      <ImpersonationBanner />
      <div style={{ display: 'flex', flex: 1, minHeight: 0, width: '100%' }}>
        <AdminSidebar />
        <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '32px 36px 48px', overflowX: 'clip' }}>
          {children}
        </main>
      </div>
    </div>
  );
}
