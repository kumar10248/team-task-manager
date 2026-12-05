'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { isAuthorizedSuperAdminAccount } from '@/lib/adminConfig';
import AdminLoginScreen from '@/components/super-admin/AdminLoginScreen';

export default function AdminLoginPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && isAuthorizedSuperAdminAccount(user)) {
      router.replace('/admin');
    }
  }, [loading, user, router]);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-bg)', color: 'var(--color-text-muted)', fontSize: 14 }}>
        Verifying admin session…
      </div>
    );
  }

  return <AdminLoginScreen onSuccess={() => router.replace('/admin')} />;
}
