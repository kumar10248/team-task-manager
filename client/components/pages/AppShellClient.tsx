'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import type { ServerSessionPayload } from '@/lib/serverApi';
import { isAuthorizedSuperAdminAccount } from '@/lib/adminConfig';
import { ALL_APP_PAGES, getPageKeyForPath, getUserAllowedPages, hasPageAccess, hasManualPageGrant } from '@/lib/pageAccess';
import Sidebar from '@/components/Sidebar';
import TrialExpiredPaywall from '@/components/TrialExpiredPaywall';
import TrialBanner from '@/components/TrialBanner';
import ActiveTimerWidget from '@/components/ActiveTimerWidget';
import ImpersonationBanner from '@/components/ImpersonationBanner';
import { ShieldAlert, ArrowRight, RefreshCw } from 'lucide-react';

export default function AppShellClient({
  children,
  initialSession = null,
}: {
  children: React.ReactNode;
  initialSession?: ServerSessionPayload | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user: ctxUser,
    subscription: ctxSub,
    isCoveredByAdmin: ctxCovered,
    isImpersonating: ctxImpersonating,
    loading: ctxLoading,
    refreshSubscription,
    refreshUser,
  } = useAuth();
  const [checkingAccess, setCheckingAccess] = useState(false);

  const user = ctxUser ?? initialSession?.user ?? null;
  const subscription = ctxSub ?? initialSession?.subscription ?? null;
  const isCoveredByAdmin = ctxUser ? ctxCovered : Boolean(initialSession?.isCoveredByAdmin);
  const isImpersonating = ctxUser ? ctxImpersonating : Boolean(initialSession?.isImpersonating);
  const loading = ctxLoading && !initialSession;

  const isExclusiveAdmin = Boolean(user && !isImpersonating && isAuthorizedSuperAdminAccount(user));
  const isAdminInspectingProject = Boolean(isExclusiveAdmin && /^\/projects\/[^/]+/.test(pathname || ''));
  const shouldRedirectAdmin = Boolean(isExclusiveAdmin && !isAdminInspectingProject);
  const currentPageKey = getPageKeyForPath(pathname);
  const currentPageMeta = ALL_APP_PAGES.find((p) => p.key === currentPageKey) || null;
  const userAllowedPages = getUserAllowedPages(user);
  const isPageBlocked = Boolean(user && !isExclusiveAdmin && currentPageKey && !hasPageAccess(user, currentPageKey));

  // Pages & roles that are exempt from the paywall lock screen
  const isExempt = pathname === '/billing' || pathname === '/settings' || Boolean(user?.isSuperAdmin);

  // Route the Super Admin account straight to the dedicated standalone Admin Panel unless impersonating or inspecting a workspace
  useEffect(() => {
    if (!loading && shouldRedirectAdmin) {
      router.replace('/admin');
    }
  }, [loading, shouldRedirectAdmin, router]);

  // Always refresh subscription and page permissions on navigation to prevent stale cache
  const userId = user?._id;
  useEffect(() => {
    if (userId) {
      void refreshUser();
      void refreshSubscription();
    }
  }, [pathname, userId, refreshUser, refreshSubscription]);

  if (!loading && shouldRedirectAdmin) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#050507', color: 'var(--text-muted)', fontSize: 14, fontFamily: 'Outfit, sans-serif' }}>
        Opening Super Admin Panel…
      </div>
    );
  }

  if (!loading && isPageBlocked) {
    const allowedOptions = ALL_APP_PAGES.filter((p) => userAllowedPages.includes(p.key));
    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', width: '100%', background: 'var(--bg-base)' }}>
        <ImpersonationBanner />
        <div style={{ display: 'flex', flex: 1, minWidth: 0, width: '100%' }}>
          <Sidebar />
          <main style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            <div
              className="tf-card-pad"
              style={{
                maxWidth: 520,
                width: '100%',
                background: 'var(--bg-surface)',
                border: '1px solid rgba(251, 191, 36, 0.25)',
                borderRadius: 20,
                textAlign: 'center',
                boxShadow: '0 20px 50px rgba(0, 0, 0, 0.35)',
              }}
            >
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 16,
                  margin: '0 auto 16px',
                  background: 'rgba(251, 191, 36, 0.14)',
                  border: '1px solid rgba(251, 191, 36, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fbbf24',
                }}
              >
                <ShieldAlert size={26} />
              </div>

              <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 24, color: 'var(--text-primary)', margin: '0 0 8px' }}>
                {currentPageMeta ? `${currentPageMeta.label} Access Restricted` : 'Page Access Restricted'}
              </h1>
              <p style={{ color: 'var(--text-secondary)', fontSize: 14, fontFamily: 'Outfit, sans-serif', margin: '0 0 20px', lineHeight: 1.6 }}>
                Your account currently has page-wise access configured by the Super Admin, and{' '}
                <strong style={{ color: 'var(--text-primary)' }}>{currentPageMeta?.label || pathname}</strong> is not enabled yet.
                {allowedOptions.length === 0
                  ? ' Please contact the administrator after payment to enable your workspace pages.'
                  : ' You can jump directly to any of your enabled pages below:'}
              </p>

              {allowedOptions.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginBottom: 20 }}>
                  {allowedOptions.map((page) => (
                    <Link
                      key={page.key}
                      href={page.href}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '8px 14px',
                        borderRadius: 10,
                        background: 'rgba(129, 140, 248, 0.14)',
                        border: '1px solid rgba(129, 140, 248, 0.35)',
                        color: '#c7d2fe',
                        fontSize: 13,
                        fontWeight: 600,
                        textDecoration: 'none',
                      }}
                    >
                      <span>{page.label}</span>
                      <ArrowRight size={13} />
                    </Link>
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={checkingAccess}
                onClick={async () => {
                  setCheckingAccess(true);
                  await refreshUser();
                  await refreshSubscription();
                  setCheckingAccess(false);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '9px 18px',
                  borderRadius: 10,
                  border: '1px solid rgba(255,255,255,0.14)',
                  background: 'rgba(255,255,255,0.04)',
                  color: 'var(--text-primary)',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <RefreshCw size={14} className={checkingAccess ? 'animate-spin' : ''} />
                {checkingAccess ? 'Checking Access…' : 'Refresh Access Permissions'}
              </button>
            </div>
          </main>
        </div>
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
    subscription && !subscription.isLifetime && (
      subscription.status === 'expired' ||
      (subscription.currentPeriodEnd && new Date(subscription.currentPeriodEnd) < new Date()) ||
      (subscription.status === 'trialing' && (subscription.daysRemaining ?? 0) <= 0)
    )
  );

  const hasGrantedCurrentPage = Boolean(
    hasManualPageGrant(user) && currentPageKey && hasPageAccess(user, currentPageKey)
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

  // Option A: Hard Paywall (Lock Screen) for expired subscriptions (bypassed on Admin-granted pages)
  if (user && !isExempt && isExpired && !hasGrantedCurrentPage) {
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
