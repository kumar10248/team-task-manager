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
      className="tf-trial-banner sticky top-0 z-60 w-full px-6 py-2.5 backdrop-blur-xl"
      aria-label="Subscription Trial Status"
      style={{
        background: isUrgent
          ? 'linear-gradient(90deg, rgba(239, 68, 68, 0.16) 0%, rgba(220, 38, 38, 0.1) 50%, rgba(239, 68, 68, 0.16) 100%)'
          : 'linear-gradient(90deg, rgba(245, 158, 11, 0.14) 0%, rgba(217, 119, 6, 0.08) 50%, rgba(245, 158, 11, 0.14) 100%)',
        borderBottom: isUrgent ? '1px solid rgba(239, 68, 68, 0.35)' : '1px solid rgba(245, 158, 11, 0.3)',
      }}
    >
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Badge
            variant="outline"
            className="gap-1.5 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider"
            style={{
              background: isUrgent ? 'rgba(239, 68, 68, 0.25)' : 'rgba(245, 158, 11, 0.25)',
              color: isUrgent ? '#fca5a5' : '#fde047',
              borderColor: isUrgent ? 'rgba(239, 68, 68, 0.5)' : 'rgba(245, 158, 11, 0.5)',
            }}
          >
            {isUrgent ? <AlertTriangle className="size-3" /> : <Sparkles className="size-3" />}
            {isUrgent ? 'Trial Ending Soon' : 'Free Trial Active'}
          </Badge>

          <div className="text-[13px] leading-snug text-foreground">
            <span>You are currently using the <strong>14-Day Free Trial</strong>. Your trial ends in </span>
            <Badge
              variant="outline"
              className="mx-0.5 gap-1 rounded-md px-2 py-0.5 font-bold"
              style={{
                color: isUrgent ? '#ef4444' : '#fbbf24',
                background: isUrgent ? 'rgba(239, 68, 68, 0.15)' : 'rgba(251, 191, 36, 0.15)',
                borderColor: isUrgent ? 'rgba(239, 68, 68, 0.3)' : 'rgba(251, 191, 36, 0.3)',
              }}
            >
              <Clock className="size-3" />
              {daysRemaining === 0 ? 'today!' : `${daysRemaining} day${daysRemaining === 1 ? '' : 's'}`}
            </Badge>
            <span> on </span>
            <strong
              className="text-foreground underline underline-offset-4"
              style={{ textDecorationColor: isUrgent ? '#ef4444' : '#fbbf24' }}
            >
              {formattedEndDate}
            </strong>
            .
            <span className="ml-1.5 text-muted-foreground">
              {isUrgent
                ? 'Upgrade today to prevent workspace lockout.'
                : 'Subscribe to lock in full workspace access and features.'}
            </span>
          </div>
        </div>

        <Button
          render={<Link href="/billing" />}
          size="sm"
          className={
            isUrgent
              ? 'bg-red-600 text-white hover:bg-red-500'
              : 'bg-primary text-primary-foreground hover:bg-primary/90'
          }
        >
          <CreditCard className="size-3.5" />
          <span>{isOnBillingPage ? 'Choose Your Plan' : 'Pay for Subscription'}</span>
          <ArrowRight className="size-3.5" />
        </Button>
      </div>
    </aside>
  );
}
