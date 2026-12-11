'use client';
import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth-context';
import { getSubscriptionDisplayMeta } from '@/lib/subscriptionMeta';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Sparkles, AlertTriangle, ArrowRight, Clock, CreditCard } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export default function TrialBanner() {
  const { user, subscription, isCoveredByAdmin, ownedProjectsCount } = useAuth();
  const pathname = usePathname();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(interval);
  }, []);

  if (!user || user.isSuperAdmin || !subscription || isCoveredByAdmin || ownedProjectsCount === 0) {
    return null;
  }

  const subMeta = getSubscriptionDisplayMeta(subscription, user.accessScope);
  if (subscription.status !== 'trialing' || subMeta.isCustomGrant || subMeta.isManualGrant) {
    return null;
  }

  const daysRemaining =
    subscription.daysRemaining !== undefined
      ? Math.max(0, subscription.daysRemaining)
      : subscription.currentPeriodEnd
      ? Math.max(0, Math.ceil((new Date(subscription.currentPeriodEnd).getTime() - nowMs) / (1000 * 60 * 60 * 24)))
      : 14;

  const endDate = subscription.currentPeriodEnd ? new Date(subscription.currentPeriodEnd) : null;
  const formattedEndDate = endDate
    ? endDate.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
    : 'soon';

  const isUrgent = daysRemaining <= 3;
  const isOnBillingPage = pathname === '/billing';

  return (
    <aside
      className="tf-trial-banner sticky top-0 z-60 w-full px-6 py-2 backdrop-blur-md"
      aria-label="Subscription Trial Status"
      style={{
        background: isUrgent ? 'var(--color-danger-bg)' : 'var(--color-warning-bg)',
        color: isUrgent ? 'var(--color-danger-text)' : 'var(--color-warning-text)',
        borderBottom: `1px solid ${isUrgent ? 'var(--color-danger)' : 'var(--color-warning)'}`,
      }}
    >
      <div className="mx-auto flex max-w-[100rem] flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Badge
            variant={isUrgent ? 'danger' : 'warning'}
            className="gap-1.5 bg-surface"
          >
            {isUrgent ? <AlertTriangle className="size-3" /> : <Sparkles className="size-3" />}
            {isUrgent ? 'Trial Ending Soon' : 'Free Trial Active'}
          </Badge>

          <div className="text-sm leading-snug">
            <span>You are currently using the <strong className="font-semibold">14-Day Free Trial</strong>. Your trial ends in </span>
            <strong className="mx-0.5 inline-flex items-center gap-1 font-semibold">
              <Clock className="size-3" />
              {daysRemaining === 0 ? 'today!' : `${daysRemaining} day${daysRemaining === 1 ? '' : 's'}`}
            </strong>
            <span> on </span>
            <strong className="font-semibold">
              {formattedEndDate}
            </strong>
            .
            <span className="ml-1.5">
              {isUrgent
                ? 'Upgrade today to prevent workspace lockout.'
                : 'Subscribe to lock in full workspace access and features.'}
            </span>
          </div>
        </div>

        <Button
          render={<Link href="/billing" />}
          variant="outline"
          size="sm"
        >
          <CreditCard className="size-3.5" />
          <span>{isOnBillingPage ? 'Choose Your Plan' : 'Pay for Subscription'}</span>
          <ArrowRight className="size-3.5" />
        </Button>
      </div>
    </aside>
  );
}
