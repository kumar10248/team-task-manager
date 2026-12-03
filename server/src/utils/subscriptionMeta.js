function isAdminHistoryEntry(entry) {
  if (!entry || typeof entry !== 'object') return false;
  return Boolean(
    entry.gateway === 'Admin Panel' ||
    String(entry.paymentId || '').startsWith('admin_') ||
    String(entry.paymentId || '').startsWith('vip_grant_') ||
    String(entry.orderId || '').startsWith('admin_') ||
    ['custom_access', 'custom_days', 'custom_subscription', 'admin_override'].includes(entry.method)
  );
}

/**
 * Determines whether a subscription record represents a Super Admin manual/custom grant
 * (including legacy records saved before explicit isManualGrant/isCustomGrant flags existed).
 */
function isManualSubscriptionGrant(sub) {
  if (!sub) return false;
  if (sub.isLifetime || sub.isManualGrant || sub.isCustomGrant || sub.billingCycle === 'custom') {
    return true;
  }
  const hist = Array.isArray(sub.history) ? sub.history : [];
  const latestHist = hist.length > 0 ? hist[hist.length - 1] : null;
  if (isAdminHistoryEntry(latestHist)) {
    return true;
  }
  if (sub.status === 'active' && Number(sub.amount || 0) <= 0 && !sub.razorpayPaymentId) {
    return true;
  }
  if (sub.status === 'active' && !sub.razorpayPaymentId && hist.length > 0 && hist.every(isAdminHistoryEntry)) {
    return true;
  }
  return false;
}

/**
 * Extracts normalized custom grant metadata for display & MRR calculation.
 */
function normalizeSubscriptionOutput(subDoc, userDoc = null) {
  if (!subDoc) return null;
  const raw = typeof subDoc.toJSON === 'function' ? subDoc.toJSON() : { ...subDoc };
  const hist = Array.isArray(raw.history) ? raw.history : [];
  const latestHist = hist.length > 0 ? hist[hist.length - 1] : null;
  const hasPaidRazorpay = Boolean(raw.razorpayPaymentId);
  const isPageWiseOnly = Boolean(
    userDoc &&
    userDoc.accessScope === 'custom' &&
    !hasPaidRazorpay
  );
  const isManual = isManualSubscriptionGrant(raw);
  const isCustom = !isPageWiseOnly && Boolean(
    !raw.isLifetime &&
    (raw.isCustomGrant || raw.billingCycle === 'custom' || (isManual && raw.status !== 'expired' && raw.status !== 'cancelled'))
  );

  let customDays = !isPageWiseOnly && Number(raw.customDays) > 0 ? Number(raw.customDays) : null;
  if (isCustom && !customDays) {
    const match =
      String(latestHist?.plan || '').match(/(\d+)\s*d(?:ays?)?/i) ||
      String(latestHist?.paymentMethod || '').match(/(\d+)\s*d(?:ays?)?/i);
    if (match) {
      customDays = Number(match[1]);
    } else if (raw.currentPeriodStart && raw.currentPeriodEnd) {
      const diff = Math.round(
        (new Date(raw.currentPeriodEnd).getTime() - new Date(raw.currentPeriodStart).getTime()) /
          (1000 * 60 * 60 * 24)
      );
      if (diff > 0) customDays = diff;
    } else if (Number(raw.daysRemaining) > 0) {
      customDays = Number(raw.daysRemaining);
    }
  }

  return {
    ...raw,
    amount: isManual ? 0 : (raw.amount || 0),
    billingCycle: isManual ? 'custom' : (raw.billingCycle || 'monthly'),
    isLifetime: isPageWiseOnly ? false : Boolean(raw.isLifetime),
    isManualGrant: isPageWiseOnly ? false : isManual,
    isCustomGrant: isCustom,
    isPageWiseOnly,
    customDays,
  };
}

module.exports = {
  isAdminHistoryEntry,
  isManualSubscriptionGrant,
  normalizeSubscriptionOutput,
};
