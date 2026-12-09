'use client';
import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { subscriptionApi, Subscription, RazorpayOptions, RazorpayResponse } from '@/lib/api';
import { getSubscriptionDisplayMeta } from '@/lib/subscriptionMeta';
import { ALL_PAGE_KEYS, getUserAllowedPages } from '@/lib/pageAccess';
import { useToast } from '@/components/Toast';
import Sidebar from '@/components/Sidebar';
import ConfirmModal from '@/components/ConfirmModal';
import { triggerConfetti } from '@/lib/confetti';
import {
  Check, Sparkles, Zap, ShieldCheck,
  Calendar, ArrowRight, RefreshCw, HelpCircle, FileText, Lock, Download
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(false);
    if (window.Razorpay) return resolve(true);

    const existingScript = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existingScript) {
      if (window.Razorpay) return resolve(true);
      existingScript.addEventListener('load', () => resolve(true));
      existingScript.addEventListener('error', () => resolve(false));
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function BillingClient({
  initialSubscription = null,
  initialIsConfigured = null,
  initialRazorpayKeyId = '',
}: {
  initialSubscription?: Subscription | null;
  initialIsConfigured?: boolean | null;
  initialRazorpayKeyId?: string;
} = {}) {
  const { user, loading: authLoading, setSubscription: setGlobalSubscription, refreshSubscription, refreshUser, isCoveredByAdmin, coveringAdminName } = useAuth();
  const router = useRouter();
  const toast = useToast();

  const [loading, setLoading] = useState(!initialSubscription);
  const skipInitialFetchRef = useRef(Boolean(initialSubscription));
  const [subscribingPlan, setSubscribingPlan] = useState<'standard' | 'pro' | null>(null);
  const [subscription, setSubscription] = useState<Subscription | null>(initialSubscription);
  const [isConfigured, setIsConfigured] = useState<boolean | null>(initialIsConfigured);
  const [razorpayKeyId, setRazorpayKeyId] = useState(initialRazorpayKeyId);
  const [canceling, setCanceling] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [downloadingInvoiceKey, setDownloadingInvoiceKey] = useState<string | null>(null);

  const syncSubscription = useCallback(
    (sub: Subscription | null) => {
      setSubscription(sub);
      setGlobalSubscription(sub);
    },
    [setGlobalSubscription]
  );

  useEffect(() => {
    if (!authLoading && !user) router.push('/login');
  }, [user, authLoading, router]);

  useEffect(() => {
    loadRazorpayScript().catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    if (!user) return;
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }

    subscriptionApi
      .get()
      .then((res) => {
        if (active && res.success) {
          syncSubscription(res.subscription);
          setIsConfigured(res.isConfigured);
          setRazorpayKeyId(res.razorpayKeyId || '');
        }
      })
      .catch((err) => {
        if (active) {
          console.error('Failed to load subscription:', err);
          toast('Failed to load subscription details', 'error');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, toast, syncSubscription]);

  const handleSubscribe = async (planKey: 'standard' | 'pro') => {
    setSubscribingPlan(planKey);
    try {
      const scriptReady = await loadRazorpayScript();
      if (!scriptReady || !window.Razorpay) {
        toast('Razorpay checkout SDK failed to load. Please disable ad blockers and refresh.', 'error');
        setSubscribingPlan(null);
        return;
      }

      const orderRes = await subscriptionApi.createOrder(planKey);
      if (!orderRes.success || !orderRes.orderId) {
        throw new Error(orderRes.message || 'Could not initiate payment order with Razorpay');
      }

      const razorpayKey = (orderRes.razorpayKeyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '').trim();
      if (!razorpayKey) {
        throw new Error('Payment gateway key is not configured (set RAZORPAY_KEY_ID / NEXT_PUBLIC_RAZORPAY_KEY_ID in .env).');
      }

      const options: RazorpayOptions = {
        key: razorpayKey,
        amount: orderRes.amountInPaise,
        currency: orderRes.currency || 'INR',
        name: 'Karyoflow',
        description: `${orderRes.plan.name} - ₹${orderRes.amount.toLocaleString('en-IN')}/month`,
        order_id: orderRes.order_id || orderRes.orderId,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
        },
        theme: {
          color: '#2547D0',
        },
        config: {
          display: {
            blocks: {
              upi: {
                name: 'Pay using UPI (QR / UPI ID)',
                instruments: [
                  {
                    method: 'upi',
                    flows: ['collect', 'qr', 'intent'],
                  },
                ],
              },
            },
            sequence: ['block.upi', 'card', 'netbanking', 'wallet'],
            preferences: {
              show_default_blocks: true,
            },
          },
        },
        handler: async (response: RazorpayResponse) => {
          try {
            const verifyRes = await subscriptionApi.verifyPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              plan: planKey,
            });
            if (verifyRes.success) {
              toast(verifyRes.message || '🎉 Subscription activated successfully!', 'success');
              triggerConfetti();
              syncSubscription(verifyRes.subscription);
              await Promise.all([refreshSubscription(), refreshUser()]);
            } else {
              toast('Payment signature verification failed on server.', 'error');
            }
          } catch (vErr) {
            console.error('Verification error:', vErr);
            toast('Payment verification failed. Please contact support.', 'error');
          } finally {
            setSubscribingPlan(null);
          }
        },
        modal: {
          ondismiss: () => {
            setSubscribingPlan(null);
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (failData: unknown) => {
        console.error('Payment failed:', failData);
        toast('Payment was cancelled or unsuccessful', 'error');
        setSubscribingPlan(null);
      });
      rzp.open();
    } catch (err) {
      console.error('Subscription error:', err);
      toast(err instanceof Error ? err.message : 'Checkout initiation failed', 'error');
      setSubscribingPlan(null);
    }
  };

  const handleCancelSubscription = () => {
    setShowCancelConfirm(true);
  };

  const confirmCancelSubscription = async () => {
    setCanceling(true);
    try {
      const res = await subscriptionApi.cancel();
      if (res.success) {
        toast(res.message, 'success');
        syncSubscription(res.subscription);
        await refreshSubscription();
        setShowCancelConfirm(false);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to cancel subscription', 'error');
    } finally {
      setCanceling(false);
    }
  };

  const subMeta = getSubscriptionDisplayMeta(subscription, user?.accessScope);
  const allowedPagesCount = getUserAllowedPages(user).length;
  const isPaidPlanActive = (planKey: 'standard' | 'pro') => subMeta.isPaidActivePlan(planKey);

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case 'active':
        return <Badge variant="success">Active</Badge>;
      case 'trialing':
        return <Badge variant="warning">Free Trial</Badge>;
      case 'expired':
        return <Badge variant="danger">Expired</Badge>;
      default:
        return <Badge variant="neutral">Inactive</Badge>;
    }
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', width: '100%', flex: 1, background: 'var(--color-bg)' }}>
      <Sidebar />

      <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '32px 48px', overflowY: 'auto' }}>
        <div className="mb-8">
          <h1 className="tf-page-title">Subscription &amp; Plans</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your Karyoflow subscription, automated monthly payments via Razorpay (UPI, Cards, Netbanking), and billing history.
          </p>
        </div>

        {isConfigured === false && !loading && (
          <Alert variant="destructive" className="mb-6 border-danger/30 bg-danger-soft">
            <Sparkles className="size-4 text-danger" />
            <AlertDescription className="text-sm text-danger-strong">
              {process.env.NODE_ENV === 'production' ? (
                <>
                  <strong className="font-semibold">Online payments are temporarily unavailable.</strong> Please try again later or contact support if this persists.
                </>
              ) : (
                <>
                  <strong className="font-semibold">Razorpay API Keys Needed:</strong> Set your{' '}
                  <code className="rounded bg-surface px-1.5 py-0.5 text-ink">RAZORPAY_KEY_ID</code> and{' '}
                  <code className="rounded bg-surface px-1.5 py-0.5 text-ink">RAZORPAY_KEY_SECRET</code> in{' '}
                  <code className="rounded bg-surface px-1.5 py-0.5 text-ink">server/.env</code> to enable live Razorpay Checkout modal with UPI, Cards, and Netbanking.
                </>
              )}
            </AlertDescription>
          </Alert>
        )}

        {process.env.NODE_ENV !== 'production' && isConfigured && razorpayKeyId?.startsWith('rzp_test_') && (
          <Card className="mb-6 border-border bg-primary/8">
            <CardContent className="p-5">
              <div className="mb-2 flex flex-wrap items-center gap-2.5">
                <Badge variant="default" className="bg-surface">
                  🧪 Razorpay Test Mode Sandbox Active
                </Badge>
                <span className="text-xs text-muted-foreground">
                  Test Key: <code className="rounded bg-surface px-1.5 py-0.5 text-ink">{razorpayKeyId}</code>
                </span>
              </div>
              <div className="space-y-2 text-sm leading-relaxed text-muted-foreground">
                <p>
                  <strong className="font-semibold text-foreground">Why scanning the QR code says &quot;Receiver UPI is invalid or inactive&quot;:</strong> Because this is Razorpay Test Mode. Real banking apps (PhonePe, Google Pay, Paytm) verify accounts against NPCI; since test accounts do not hold real bank funds, NPCI automatically marks the sandbox QR code as inactive.
                </p>
                <p className="font-semibold text-foreground">How to test simulated payments in Test Mode:</p>
                <ul className="list-disc space-y-1 pl-5">
                  <li><strong>Cards (Fastest &amp; Recommended):</strong> Click <em>Cards</em> in the checkout modal &rarr; Enter card <code className="rounded bg-surface px-1.5 py-0.5 text-ink">4012 0000 0000 0002</code>, any future expiry (e.g., 12/28), CVV <code className="rounded bg-surface px-1.5 py-0.5 text-ink">123</code> &rarr; Click <em>Success</em> on Razorpay&apos;s simulation screen.</li>
                  <li><strong>Netbanking:</strong> Click <em>Netbanking</em> &rarr; Select any bank &rarr; Click <em>Success</em>.</li>
                  <li><strong>UPI Simulation:</strong> Under UPI, enter test VPA <code className="rounded bg-surface px-1.5 py-0.5 text-ink">success@razorpay</code> to test an instant success response.</li>
                </ul>
                <div className="border-t border-border pt-2 text-xs text-muted-foreground">
                  ✨ <strong>Want real PhonePe/GPay QR code scanning?</strong> Switch to <strong>Live Mode keys</strong> (<code className="text-ink">rzp_live_...</code>) from your Razorpay Dashboard. Live QR codes work with all real banking apps.
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {isCoveredByAdmin && (
          <Alert className="mb-6 border-success/30 bg-success-soft">
            <ShieldCheck className="size-5 text-success" />
            <AlertTitle className="text-base font-semibold text-success-strong">
              Team Member Access — Covered by {coveringAdminName || 'Workspace Admin'}
            </AlertTitle>
            <AlertDescription className="text-sm text-success-strong">
              You are an invited team member. Your workspace access, task management, checklists, and video meeting privileges are fully covered by your workspace admin. You do not need to purchase a personal subscription.
            </AlertDescription>
          </Alert>
        )}

        {subscription?.status === 'expired' && (
          <Alert
            className={`mb-6 ${
              subMeta.isPageWiseOnly
                ? 'border-primary/25 bg-primary/8'
                : 'border-danger/30 bg-danger-soft'
            }`}
          >
            <Lock className={`size-5 ${subMeta.isPageWiseOnly ? 'text-primary' : 'text-danger'}`} />
            <AlertDescription className="text-sm text-muted-foreground">
              {subMeta.isPageWiseOnly ? (
                <>
                  <strong className="font-semibold text-primary">Page-Wise Access Enabled ({allowedPagesCount}/{ALL_PAGE_KEYS.length} Pages):</strong> Selected pages are unlocked without an active subscription. Select a plan below (Standard ₹2,000/mo or Pro ₹3,000/mo) anytime to unlock all workspace pages.
                </>
              ) : (
                <>
                  <strong className="font-semibold text-danger-strong">Free Trial Has Ended:</strong> Workspace access is currently locked. Select a plan below (Standard ₹2,000/mo or Pro ₹3,000/mo) to unlock your workspace.
                </>
              )}
            </AlertDescription>
          </Alert>
        )}

        {subscription && (
          <Card className="mb-8 border-border bg-surface shadow-[var(--shadow-card)]">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-6">
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  {user?.avatar && (
                    <Avatar size="sm" className="size-5.5">
                      <AvatarImage src={user.avatar} alt={user.name} />
                      <AvatarFallback>{user.name[0]?.toUpperCase()}</AvatarFallback>
                    </Avatar>
                  )}
                  <span className="text-xs font-medium text-muted-foreground">
                    Current Subscription {user?.name ? `(${user.name})` : ''}
                  </span>
                  {subMeta.isPageWiseOnly ? (
                    <Badge variant="default">
                      Page-Wise Access ({allowedPagesCount}/{ALL_PAGE_KEYS.length} Pages)
                    </Badge>
                  ) : subMeta.isCustomGrant || subMeta.isLifetime ? (
                    <Badge variant="default">
                      {subMeta.isLifetime ? 'Lifetime VIP (Admin)' : `Custom Subscription (${subMeta.customDays || subscription.daysRemaining}d)`}
                    </Badge>
                  ) : (
                    getStatusBadge(subscription.status)
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xl font-semibold text-foreground">
                  {subMeta.isPageWiseOnly
                    ? subscription.status === 'trialing'
                      ? `Free Trial (Page-Wise Access: ${allowedPagesCount} of ${ALL_PAGE_KEYS.length} Pages)`
                      : `No Active Subscription (Page-Wise Access: ${allowedPagesCount} of ${ALL_PAGE_KEYS.length} Pages)`
                    : subMeta.isLifetime
                    ? 'Lifetime VIP — Granted by Super Admin'
                    : subMeta.isCustomGrant
                    ? `Custom Subscription (${subMeta.customDays || subscription.daysRemaining} Days) — Granted by Super Admin`
                    : subscription.plan === 'pro'
                    ? 'Pro Plan'
                    : subscription.plan === 'standard'
                    ? 'Standard Plan'
                    : 'Free Trial'}
                  {subscription.amount > 0 && !subMeta.isPageWiseOnly && !subMeta.isManualGrant && !subMeta.isCustomGrant && !subMeta.isLifetime && (
                    <span className="text-base font-normal text-muted-foreground">
                      • ₹{subscription.amount.toLocaleString('en-IN')} / month
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-6">
                {subscription.currentPeriodEnd && (!subMeta.isPageWiseOnly || subscription.status === 'trialing') && (
                  <div className="text-right">
                    <div className="text-xs text-muted-foreground">
                      {subMeta.isCustomGrant || subMeta.isManualGrant
                        ? 'Access Expires'
                        : subscription.status === 'trialing'
                        ? 'Trial Ends'
                        : subscription.cancelAtPeriodEnd
                        ? 'Access Expires'
                        : 'Renews On'}
                    </div>
                    <div className="flex items-center justify-end gap-1.5 text-sm font-medium text-foreground">
                      <Calendar size={14} color="var(--color-text-muted)" />
                      {new Date(subscription.currentPeriodEnd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      <span className="text-xs font-medium text-muted-foreground">
                        ({subscription.daysRemaining} days left)
                      </span>
                    </div>
                  </div>
                )}

                {subscription.status === 'active' &&
                  !subscription.cancelAtPeriodEnd &&
                  !subMeta.isPageWiseOnly &&
                  !subMeta.isManualGrant &&
                  !subMeta.isCustomGrant &&
                  !subMeta.isLifetime && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCancelSubscription}
                      disabled={canceling}
                      className="text-danger hover:border-danger/40 hover:bg-danger-soft hover:text-danger-strong"
                    >
                      {canceling ? 'Cancelling…' : 'Cancel Renewal'}
                    </Button>
                  )}
              </div>
            </CardContent>
          </Card>
        )}

        <h2 className="tf-section-title mb-4">
          Select Your Monthly Plan
        </h2>

        <div className="mb-12 grid grid-cols-1 gap-6 md:grid-cols-2">
          <Card
            className="rounded-xl border border-primary bg-surface shadow-[var(--shadow-card)]"
          >
            <CardContent className="flex h-full flex-col p-6">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-base font-semibold text-foreground">
                  Standard Tier
                </span>
                <Badge variant="default">
                  Most Popular
                </Badge>
              </div>

              <div className="mb-4">
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-semibold text-foreground">₹2,000</span>
                  <span className="text-sm text-muted-foreground">/ month</span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  Ideal for growing teams needing full project tracking, subtasks, custom taglines &amp; video meetings.
                </p>
              </div>

              <div className="mb-6 flex-1 border-t border-border pt-4">
                <div className="mb-3 text-xs font-medium text-muted-foreground">
                  Everything included:
                </div>
                <ul className="flex flex-col gap-2">
                  {[
                    'Up to 15 Active Projects',
                    'Up to 25 Team Members',
                    'Kanban Board with Drag & Drop',
                    'Interactive Subtask Checklists',
                    'Project-Specific Custom Taglines (with DB deletion)',
                    'Schedule Video Meetings with Jitsi sync',
                    'Attendance & Shift Clock-In/Clock-Out logs',
                    'Export Tasks & Reports to CSV',
                    'Standard Email Support',
                  ].map((feat, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-foreground">
                      <Check size={16} color="var(--color-success)" className="mt-0.5 shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Button
                type="button"
                size="lg"
                onClick={() => handleSubscribe('standard')}
                disabled={subscribingPlan !== null || isPaidPlanActive('standard')}
                className="w-full"
                variant={isPaidPlanActive('standard') ? 'secondary' : 'default'}
              >
                {subscribingPlan === 'standard' ? (
                  <>
                    <RefreshCw className="size-4 animate-spin" /> Processing…
                  </>
                ) : isPaidPlanActive('standard') ? (
                  'Current Plan'
                ) : (
                  <>
                    Subscribe for ₹2,000/mo <ArrowRight className="size-4" />
                  </>
                )}
              </Button>
            </CardContent>
          </Card>

          <Card
            className={`rounded-xl bg-surface shadow-[var(--shadow-card)] ${
              isPaidPlanActive('pro')
                ? 'border border-primary'
                : 'border border-border'
            }`}
          >
            <CardContent className="flex h-full flex-col p-6">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-base font-semibold text-foreground">
                  Pro / Enterprise
                </span>
                <Badge variant="neutral">
                  ★ Best Value
                </Badge>
              </div>

              <div className="mb-4">
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-semibold text-foreground">₹3,000</span>
                  <span className="text-sm text-muted-foreground">/ month</span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  For high-velocity organizations requiring unlimited capacity, multi-member task assignment, and VIP support.
                </p>
              </div>

              <div className="mb-6 flex-1 border-t border-border pt-4">
                <div className="mb-3 text-xs font-medium text-muted-foreground">
                  Everything in Standard, plus:
                </div>
                <ul className="flex flex-col gap-2">
                  {[
                    'Unlimited Active Projects (No limits)',
                    'Unlimited Team Members & Collaborators',
                    'Multi-Member Task Assignment & Co-owners',
                    'Advanced Clock-In/Clock-Out & 14-Hour Cap Automation',
                    'Meeting Agendas & Custom Jitsi Room Links',
                    'Subtask Progress Tracking & Instant Analytics',
                    'CSV Data Export with Assignee Breakdown',
                    'Priority 24/7 VIP Customer Support',
                    'Early Access to Upcoming Features & API integrations',
                  ].map((feat, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-foreground">
                      <Check size={16} color="var(--color-success)" className="mt-0.5 shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Button
                type="button"
                size="lg"
                onClick={() => handleSubscribe('pro')}
                disabled={subscribingPlan !== null || isPaidPlanActive('pro')}
                className="w-full"
                variant={isPaidPlanActive('pro') ? 'secondary' : 'outline'}
              >
                {subscribingPlan === 'pro' ? (
                  <>
                    <RefreshCw className="size-4 animate-spin" /> Processing…
                  </>
                ) : isPaidPlanActive('pro') ? (
                  'Current Plan'
                ) : (
                  <>
                    Subscribe for ₹3,000/mo <ArrowRight className="size-4" />
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </div>

        {subscription && subscription.history && subscription.history.length > 0 && (
          <Card className="mb-8 border-border bg-surface shadow-[var(--shadow-card)]">
            <CardContent className="p-6">
              <h3 className="mb-4 flex items-center gap-2 text-base font-semibold text-foreground">
                <FileText size={16} color="var(--color-text-muted)" /> Payment History &amp; Receipts
              </h3>

              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="px-4 text-xs font-medium text-muted-foreground">Date</TableHead>
                    <TableHead className="px-4 text-xs font-medium text-muted-foreground">Plan</TableHead>
                    <TableHead className="px-4 text-xs font-medium text-muted-foreground">Amount</TableHead>
                    <TableHead className="px-4 text-xs font-medium text-muted-foreground">Payment Gateway</TableHead>
                    <TableHead className="px-4 text-xs font-medium text-muted-foreground">Payment Method</TableHead>
                    <TableHead className="px-4 text-xs font-medium text-muted-foreground">Transaction ID</TableHead>
                    <TableHead className="px-4 text-xs font-medium text-muted-foreground">Status</TableHead>
                    <TableHead className="px-4 text-right text-xs font-medium text-muted-foreground">Invoice</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...subscription.history]
                    .map((tx, originalIndex) => ({ tx, originalIndex }))
                    .sort((a, b) => new Date(b.tx.paidAt).getTime() - new Date(a.tx.paidAt).getTime())
                    .map(({ tx, originalIndex }) => {
                      const invoiceRef = tx.paymentId || tx.orderId || `idx-${originalIndex}`;
                      const isDownloading = downloadingInvoiceKey === invoiceRef;
                      return (
                        <TableRow key={`${invoiceRef}-${originalIndex}`}>
                          <TableCell className="px-4 text-sm text-foreground">
                            {new Date(tx.paidAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </TableCell>
                          <TableCell className="px-4 text-sm text-muted-foreground">{tx.plan}</TableCell>
                          <TableCell className="px-4 text-sm font-semibold text-foreground">
                            ₹{tx.amount.toLocaleString('en-IN')}
                          </TableCell>
                          <TableCell className="px-4">
                            <Badge
                              variant="outline"
                              className={
                                tx.gateway === 'Admin Panel'
                                  ? 'border-transparent bg-warning-soft text-warning-strong'
                                  : 'border-transparent bg-primary/8 text-primary'
                              }
                            >
                              {tx.gateway || 'Razorpay'}
                            </Badge>
                          </TableCell>
                          <TableCell className="px-4">
                            <Badge variant="neutral">
                              {tx.paymentMethod || tx.method || 'UPI'}
                            </Badge>
                          </TableCell>
                          <TableCell className="px-4 font-mono text-xs text-muted-foreground">
                            {tx.paymentId || '—'}
                          </TableCell>
                          <TableCell className="px-4">
                            {tx.gateway === 'Admin Panel' ? (
                              <Badge variant="default">
                                Admin Grant
                              </Badge>
                            ) : (
                              <Badge variant="success">
                                Paid
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="px-4 text-right">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isDownloading}
                              onClick={async () => {
                                setDownloadingInvoiceKey(invoiceRef);
                                try {
                                  const { blob, filename } = await subscriptionApi.downloadInvoice(invoiceRef);
                                  const objectUrl = URL.createObjectURL(blob);
                                  const link = document.createElement('a');
                                  link.href = objectUrl;
                                  link.download = filename;
                                  document.body.appendChild(link);
                                  link.click();
                                  link.remove();
                                  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
                                } catch (err) {
                                  toast(err instanceof Error ? err.message : 'Failed to download invoice', 'error');
                                } finally {
                                  setDownloadingInvoiceKey((prev) => (prev === invoiceRef ? null : prev));
                                }
                              }}
                              className="gap-1.5"
                            >
                              {isDownloading ? (
                                <>
                                  <RefreshCw className="size-3.5 animate-spin" /> Downloading…
                                </>
                              ) : (
                                <>
                                  <Download className="size-3.5" /> Invoice
                                </>
                              )}
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        <Card className="border-border bg-surface shadow-[var(--shadow-card)]">
          <CardContent className="grid grid-cols-1 gap-6 p-6 md:grid-cols-3">
            <div>
              <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
                <ShieldCheck size={16} color="var(--color-primary)" /> 100% Bank-Grade Security
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                All transactions are encrypted and processed by Razorpay, an RBI-regulated Payment Aggregator. Your card &amp; bank details are never stored on our servers.
              </p>
            </div>

            <div>
              <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
                <Zap size={16} color="var(--color-primary)" /> Instant Plan Activation
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Once your UPI, Card, or Netbanking payment completes, your account limits and features are instantly unlocked across all team workspaces.
              </p>
            </div>

            <div>
              <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
                <HelpCircle size={16} color="var(--color-primary)" /> Flexible Renewal &amp; Support
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Cancel renewal anytime with 1 click. You retain full access to all your projects and data until the end of your prepaid monthly cycle.
              </p>
            </div>
          </CardContent>
        </Card>
      </main>

      <ConfirmModal
        isOpen={showCancelConfirm}
        title="Cancel Automatic Renewal"
        confirmText="Cancel Renewal"
        variant="warning"
        iconType="alert"
        isLoading={canceling}
        onClose={() => setShowCancelConfirm(false)}
        onConfirm={confirmCancelSubscription}
        message={
          <>
            Are you sure you want to cancel automatic subscription renewal? You will retain complete access to all workspace features, task boards, and meetings until the end of your prepaid billing period.
          </>
        }
      />
    </div>
  );
}
