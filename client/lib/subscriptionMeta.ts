import type { AccessScope, Subscription } from './api';

export interface SubscriptionDisplayMeta {
  isManualGrant: boolean;
  isCustomGrant: boolean;
  isLifetime: boolean;
  isPageWiseOnly: boolean;
  customDays: number | null;
  isPaidActivePlan: (planKey: 'standard' | 'pro') => boolean;
}

function isAdminHistoryEntry(entry?: Subscription['history'][number] | null): boolean {
  if (!entry) return false;
  return Boolean(
    entry.gateway === 'Admin Panel' ||
    String(entry.paymentId || '').startsWith('admin_') ||
    String(entry.paymentId || '').startsWith('vip_grant_') ||
    String(entry.orderId || '').startsWith('admin_') ||
    ['custom_access', 'custom_days', 'custom_subscription', 'admin_override'].includes(entry.method || '')
  );
}

export function getSubscriptionDisplayMeta(
  sub?: Subscription | null,
  accessScope?: AccessScope | null
): SubscriptionDisplayMeta {
  const isPageWiseOnly = Boolean(accessScope === 'custom' && !sub?.razorpayPaymentId);

  if (!sub) {
    return {
      isManualGrant: false,
      isCustomGrant: false,
      isLifetime: false,
      isPageWiseOnly,
      customDays: null,
      isPaidActivePlan: () => false,
    };
  }

  if (isPageWiseOnly) {
    return {
      isManualGrant: false,
      isCustomGrant: false,
      isLifetime: false,
      isPageWiseOnly: true,
      customDays: null,
      isPaidActivePlan: () => false,
    };
  }

  const hist = Array.isArray(sub.history) ? sub.history : [];
  const latestHist = hist.length > 0 ? hist[hist.length - 1] : null;
  const isLifetime = Boolean(sub.isLifetime);
  const isManualGrant = Boolean(
    isLifetime ||
    sub.isManualGrant ||
    sub.isCustomGrant ||
    sub.billingCycle === 'custom' ||
    isAdminHistoryEntry(latestHist) ||
    (sub.status === 'active' && !sub.razorpayPaymentId && Number(sub.amount || 0) <= 0)
  );
  const isCustomGrant = Boolean(
    !isLifetime &&
    (sub.isCustomGrant || sub.billingCycle === 'custom' || (isManualGrant && sub.status !== 'expired' && sub.status !== 'cancelled'))
  );

  let customDays: number | null = Number(sub.customDays) > 0 ? Number(sub.customDays) : null;
  if (isCustomGrant && !customDays) {
    const match =
      String(latestHist?.plan || '').match(/(\d+)\s*d(?:ays?)?/i) ||
      String(latestHist?.paymentMethod || '').match(/(\d+)\s*d(?:ays?)?/i);
    if (match) {
      customDays = Number(match[1]);
    } else if (sub.currentPeriodStart && sub.currentPeriodEnd) {
      const diff = Math.round(
        (new Date(sub.currentPeriodEnd).getTime() - new Date(sub.currentPeriodStart).getTime()) /
          (1000 * 60 * 60 * 24)
      );
      if (diff > 0) customDays = diff;
    } else if (Number(sub.daysRemaining) > 0) {
      customDays = Number(sub.daysRemaining);
    }
  }

  const isNotExpired = !sub.currentPeriodEnd || new Date(sub.currentPeriodEnd) > new Date();

  return {
    isManualGrant,
    isCustomGrant,
    isLifetime,
    isPageWiseOnly: false,
    customDays,
    isPaidActivePlan: (planKey: 'standard' | 'pro') =>
      Boolean(
        !isManualGrant &&
        !isCustomGrant &&
        !isLifetime &&
        sub.plan === planKey &&
        sub.status === 'active' &&
        isNotExpired
      ),
  };
}
