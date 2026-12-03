'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { isAuthorizedSuperAdminAccount } from '@/lib/adminConfig';
import Sidebar from '@/components/Sidebar';
import TrialExpiredPaywall from '@/components/TrialExpiredPaywall';
import TrialBanner from '@/components/TrialBanner';
import ActiveTimerWidget from '@/components/ActiveTimerWidget';
import ImpersonationBanner from '@/components/ImpersonationBanner';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, subscription, isCoveredByAdmin, isImpersonating, loading, refreshSubscription } = useAuth();

  const isExclusiveAdmin = Boolean(user && !isImpersonating && isAuthorizedSuperAdminAccount(user));
  const isAdminInspectingProject = Boolean(isExclusiveAdmin && /^\/projects\/[^/]+/.test(pathname || ''));
  const shouldRedirectAdmin = Boolean(isExclusiveAdmin && !isAdminInspectingProject);

  // Pages & roles that are exempt from the paywall lock screen
  const isExempt = pathname === '/billing' || pathname === '/settings' || Boolean(user?.isSuperAdmin);

  // Route the Super Admin account straight to the dedicated standalone Admin Panel unless impersonating or inspecting a workspace
  useEffect(() => {
    if (!loading && shouldRedirectAdmin) {
      router.replace('/admin');
    }
  }, [loading, shouldRedirectAdmin, router]);

  // Always refresh subscription on navigation to prevent stale cache
  useEffect(() => {
    if (user) {
      refreshSubscription();
    }
  }, [pathname, user, refreshSubscription]);

  if (!loading && shouldRedirectAdmin) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#050507', color: 'var(--text-muted)', fontSize: 14, fontFamily: 'Outfit, sans-serif' }}>
        Opening Super Admin Panel…
      </div>
    );
  }

  // If user is an invited member covered by an active admin's subscription, they are NEVER blocked!
  if (isCoveredByAdmin) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', width: '100%', maxWidth: '100vw' }}>
        <ImpersonationBanner />
        <TrialBanner />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, width: '100%' }}>
          {children}
        </div>
        <ActiveTimerWidget />
      </div>
    );
  }

  const isExpired = Boolean(
    subscription && (
      subscription.status === 'expired' ||
      (subscription.currentPeriodEnd && new Date(subscription.currentPeriodEnd) < new Date() && subscription.status !== 'active') ||
      (subscription.status === 'trialing' && (subscription.daysRemaining ?? 0) <= 0)
    )
  );

  // If user is logged in but subscription status is still fetching, show loading state on protected pages
  if (loading || (user && !subscription && !isExempt)) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', width: '100%', background: 'var(--bg-base)' }}>
        <ImpersonationBanner />
        <div style={{ display: 'flex', flex: 1, minWidth: 0, width: '100%' }}>
          <Sidebar />
          <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div style={{ color: 'var(--text-muted)', fontSize: 14, fontFamily: 'Outfit, sans-serif' }}>
              Verifying workspace access…
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Option A: Hard Paywall (Lock Screen) for expired subscriptions
  if (user && !isExempt && isExpired) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', width: '100%' }}>
        <ImpersonationBanner />
        <TrialExpiredPaywall />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', width: '100%', maxWidth: '100vw' }}>
      <ImpersonationBanner />
      <TrialBanner />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, width: '100%' }}>
        {children}
      </div>
      <ActiveTimerWidget />
    </div>
  );
}
