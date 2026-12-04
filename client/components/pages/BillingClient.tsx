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
  CreditCard, Check, Sparkles, Zap, ShieldCheck,
  Calendar, ArrowRight, RefreshCw, HelpCircle, FileText, Lock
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
  initialIsConfigured = false,
  initialRazorpayKeyId = '',
}: {
  initialSubscription?: Subscription | null;
  initialIsConfigured?: boolean;
  initialRazorpayKeyId?: string;
} = {}) {
  const { user, loading: authLoading, setSubscription: setGlobalSubscription, refreshSubscription, isCoveredByAdmin, coveringAdminName } = useAuth();
  const router = useRouter();
  const toast = useToast();

  const [loading, setLoading] = useState(!initialSubscription);
  const skipInitialFetchRef = useRef(Boolean(initialSubscription));
  const [subscribingPlan, setSubscribingPlan] = useState<'standard' | 'pro' | null>(null);
  const [subscription, setSubscription] = useState<Subscription | null>(initialSubscription);
  const [isConfigured, setIsConfigured] = useState(initialIsConfigured);
  const [razorpayKeyId, setRazorpayKeyId] = useState(initialRazorpayKeyId);
  const [canceling, setCanceling] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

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
        name: 'TaskForge CRM',
        description: `${orderRes.plan.name} - ₹${orderRes.amount.toLocaleString('en-IN')}/month`,
        order_id: orderRes.order_id || orderRes.orderId,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
        },
        theme: {
          color: '#818cf8',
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
              await refreshSubscription();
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
        return <Badge variant="outline" className="border-emerald-400/30 bg-emerald-400/15 text-emerald-400">Active</Badge>;
      case 'trialing':
        return <Badge variant="outline" className="border-amber-400/30 bg-amber-400/15 text-amber-400">Free Trial</Badge>;
      case 'expired':
        return <Badge variant="destructive">Expired</Badge>;
      default:
        return <Badge variant="secondary">Inactive</Badge>;
    }
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', width: '100%', flex: 1, background: 'var(--bg-base)' }}>
      <Sidebar />

      <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '40px 48px', overflowY: 'auto' }}>
        <div className="mb-8">
          <div className="mb-2 flex items-center gap-2.5">
            <div
              className="flex size-9 items-center justify-center rounded-xl shadow-[0_0_15px_var(--accent-glow)]"
              style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
            >
              <CreditCard size={18} color="#fff" />
            </div>
            <h1 className="font-display text-[28px] font-medium text-foreground">
              Subscription &amp; Plans
            </h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Manage your TaskForge CRM subscription, automated monthly payments via Razorpay (UPI, Cards, Netbanking), and billing history.
          </p>
        </div>

        {!isConfigured && !loading && (
          <Alert variant="destructive" className="mb-7 border-red-500/25 bg-red-500/10">
            <Sparkles className="size-4 text-red-400" />
            <AlertDescription className="text-[13px] text-muted-foreground">
              <strong className="text-red-400">Razorpay API Keys Needed:</strong> Set your{' '}
              <code className="rounded bg-white/5 px-1.5 py-0.5 text-purple-300">RAZORPAY_KEY_ID</code> and{' '}
              <code className="rounded bg-white/5 px-1.5 py-0.5 text-purple-300">RAZORPAY_KEY_SECRET</code> in{' '}
              <code className="rounded bg-white/5 px-1.5 py-0.5 text-purple-300">server/.env</code> to enable live Razorpay Checkout modal with UPI, Cards, and Netbanking.
            </AlertDescription>
          </Alert>
        )}

        {isConfigured && razorpayKeyId?.startsWith('rzp_test_') && (
          <Card className="mb-7 border-indigo-400/30 bg-indigo-500/10">
            <CardContent className="p-5">
              <div className="mb-2 flex flex-wrap items-center gap-2.5">
                <Badge variant="outline" className="border-indigo-400/35 bg-indigo-400/25 text-[11px] font-bold uppercase tracking-wider text-indigo-200">
                  🧪 Razorpay Test Mode Sandbox Active
                </Badge>
                <span className="text-xs text-muted-foreground">
                  Test Key: <code className="rounded bg-white/5 px-1.5 py-0.5 text-indigo-300">{razorpayKeyId}</code>
                </span>
              </div>
              <div className="space-y-1.5 text-[13px] leading-relaxed text-muted-foreground">
                <p>
                  <strong className="text-indigo-100">Why scanning the QR code says &quot;Receiver UPI is invalid or inactive&quot;:</strong> Because this is Razorpay Test Mode. Real banking apps (PhonePe, Google Pay, Paytm) verify accounts against NPCI; since test accounts do not hold real bank funds, NPCI automatically marks the sandbox QR code as inactive.
                </p>
                <p className="font-semibold text-foreground">How to test simulated payments in Test Mode:</p>
                <ul className="list-disc space-y-1 pl-5">
                  <li><strong>Cards (Fastest &amp; Recommended):</strong> Click <em>Cards</em> in the checkout modal &rarr; Enter card <code className="rounded bg-white/10 px-1.5 py-0.5 text-white">4012 0000 0000 0002</code>, any future expiry (e.g., 12/28), CVV <code className="rounded bg-white/10 px-1.5 py-0.5 text-white">123</code> &rarr; Click <em>Success</em> on Razorpay&apos;s simulation screen.</li>
                  <li><strong>Netbanking:</strong> Click <em>Netbanking</em> &rarr; Select any bank &rarr; Click <em>Success</em>.</li>
                  <li><strong>UPI Simulation:</strong> Under UPI, enter test VPA <code className="rounded bg-white/10 px-1.5 py-0.5 text-white">success@razorpay</code> to test an instant success response.</li>
                </ul>
                <div className="border-t border-white/5 pt-2 text-xs text-emerald-400">
                  ✨ <strong>Want real PhonePe/GPay QR code scanning?</strong> Switch to <strong>Live Mode keys</strong> (<code className="text-emerald-300">rzp_live_...</code>) from your Razorpay Dashboard. Live QR codes work with all real banking apps.
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {isCoveredByAdmin && (
          <Alert className="mb-7 border-emerald-400/25 bg-emerald-400/10">
            <ShieldCheck className="size-6 text-emerald-400" />
            <AlertTitle className="text-[15px] font-semibold text-emerald-400">
              Team Member Access — Covered by {coveringAdminName || 'Workspace Admin'}
            </AlertTitle>
            <AlertDescription className="text-[13px] text-muted-foreground">
              You are an invited team member. Your workspace access, task management, checklists, and video meeting privileges are fully covered by your workspace admin. You do not need to purchase a personal subscription.
            </AlertDescription>
          </Alert>
        )}

        {subscription?.status === 'expired' && (
          <Alert
            className={`mb-7 ${
              subMeta.isPageWiseOnly
                ? 'border-sky-400/30 bg-sky-400/10'
                : 'border-red-500/30 bg-red-500/10'
            }`}
          >
            <Lock className={`size-5 ${subMeta.isPageWiseOnly ? 'text-sky-400' : 'text-red-400'}`} />
            <AlertDescription className="text-[13px] text-muted-foreground">
              {subMeta.isPageWiseOnly ? (
                <>
                  <strong className="text-sky-400">Page-Wise Access Enabled ({allowedPagesCount}/{ALL_PAGE_KEYS.length} Pages):</strong> Selected pages are unlocked without an active subscription. Select a plan below (Standard ₹2,000/mo or Pro ₹3,000/mo) anytime to unlock all workspace pages.
                </>
              ) : (
                <>
                  <strong className="text-red-400">Free Trial Has Ended:</strong> Workspace access is currently locked. Select a plan below (Standard ₹2,000/mo or Pro ₹3,000/mo) to unlock your workspace.
                </>
              )}
            </AlertDescription>
          </Alert>
        )}

        {subscription && (
          <Card className="mb-9 border-border/80 bg-card/60 shadow-xl backdrop-blur-xl">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-6 sm:px-7">
              <div>
                <div className="mb-1.5 flex flex-wrap items-center gap-2.5">
                  {user?.avatar && (
                    <Avatar size="sm" className="size-5.5">
                      <AvatarImage src={user.avatar} alt={user.name} />
                      <AvatarFallback>{user.name[0]?.toUpperCase()}</AvatarFallback>
                    </Avatar>
                  )}
                  <span className="text-xs uppercase tracking-wider text-muted-foreground">
                    Current Subscription {user?.name ? `(${user.name})` : ''}
                  </span>
                  {subMeta.isPageWiseOnly ? (
                    <Badge variant="outline" className="border-sky-400/30 bg-sky-400/15 text-sky-400">
                      Page-Wise Access ({allowedPagesCount}/{ALL_PAGE_KEYS.length} Pages)
                    </Badge>
                  ) : subMeta.isCustomGrant || subMeta.isLifetime ? (
                    <Badge variant="outline" className="border-indigo-400/35 bg-indigo-400/15 text-indigo-200">
                      {subMeta.isLifetime ? 'Lifetime VIP (Admin)' : `Custom Subscription (${subMeta.customDays || subscription.daysRemaining}d)`}
                    </Badge>
                  ) : (
                    getStatusBadge(subscription.status)
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2.5 text-2xl font-semibold text-foreground">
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

              <div className="flex items-center gap-5">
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
                      <Calendar size={13} color="var(--accent-primary)" />
                      {new Date(subscription.currentPeriodEnd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      <span className="text-xs font-semibold text-primary">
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
                      className="text-muted-foreground hover:border-red-400/40 hover:text-red-400"
                    >
                      {canceling ? 'Cancelling…' : 'Cancel Renewal'}
                    </Button>
                  )}
              </div>
            </CardContent>
          </Card>
        )}

        <h2 className="mb-5 font-display text-[22px] font-medium text-foreground">
          Select Your Monthly Plan
        </h2>

        <div className="mb-12 grid grid-cols-1 gap-6 md:grid-cols-2">
          <Card
            className={`rounded-2xl bg-card/60 backdrop-blur-xl transition-all ${
              isPaidPlanActive('standard')
                ? 'border-2 border-primary shadow-[0_0_30px_var(--accent-glow)]'
                : 'border border-border/80 shadow-lg'
            }`}
          >
            <CardContent className="flex h-full flex-col p-7">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[13px] font-semibold uppercase tracking-wider text-primary">
                  Standard Tier
                </span>
                <Badge variant="outline" className="border-indigo-400/25 bg-indigo-400/15 text-primary">
                  Most Popular
                </Badge>
              </div>

              <div className="mb-4">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-4xl font-bold text-foreground">₹2,000</span>
                  <span className="text-sm text-muted-foreground">/ month</span>
                </div>
                <p className="mt-1.5 text-[13px] text-muted-foreground">
                  Ideal for growing teams needing full project tracking, subtasks, custom taglines &amp; video meetings.
                </p>
              </div>

              <div className="mb-7 flex-1 border-t border-white/5 pt-5">
                <div className="mb-3.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Everything included:
                </div>
                <ul className="flex flex-col gap-3">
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
                    <li key={i} className="flex items-start gap-2.5 text-[13px] text-muted-foreground">
                      <div className="mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-full bg-indigo-400/15">
                        <Check size={11} color="var(--accent-primary)" />
                      </div>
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
                className="h-11 w-full font-semibold"
                style={
                  isPaidPlanActive('standard')
                    ? undefined
                    : {
                        background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                        boxShadow: '0 4px 20px rgba(129, 140, 248, 0.35)',
                      }
                }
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
            className={`rounded-2xl bg-card/60 backdrop-blur-xl transition-all ${
              isPaidPlanActive('pro')
                ? 'border-2 border-purple-400 shadow-[0_0_35px_rgba(192,132,252,0.4)]'
                : 'border border-purple-400/30 shadow-lg'
            }`}
          >
            <CardContent className="flex h-full flex-col p-7">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[13px] font-semibold uppercase tracking-wider text-purple-400">
                  Pro / Enterprise
                </span>
                <Badge variant="outline" className="border-purple-400/40 bg-purple-400/20 font-semibold text-fuchsia-300">
                  ★ Best Value
                </Badge>
              </div>

              <div className="mb-4">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-4xl font-bold text-foreground">₹3,000</span>
                  <span className="text-sm text-muted-foreground">/ month</span>
                </div>
                <p className="mt-1.5 text-[13px] text-muted-foreground">
                  For high-velocity organizations requiring unlimited capacity, multi-member task assignment, and VIP support.
                </p>
              </div>

              <div className="mb-7 flex-1 border-t border-white/5 pt-5">
                <div className="mb-3.5 text-xs font-medium uppercase tracking-wider text-purple-400">
                  Everything in Standard, plus:
                </div>
                <ul className="flex flex-col gap-3">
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
                    <li key={i} className="flex items-start gap-2.5 text-[13px] text-foreground">
                      <div className="mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-full bg-purple-400/20">
                        <Check size={11} color="#c084fc" />
                      </div>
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
                className="h-11 w-full font-semibold"
                style={
                  isPaidPlanActive('pro')
                    ? undefined
                    : {
                        background: 'linear-gradient(135deg, #818cf8, #c084fc)',
                        boxShadow: '0 4px 25px rgba(192, 132, 252, 0.35)',
                      }
                }
                variant={isPaidPlanActive('pro') ? 'secondary' : 'default'}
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
          <Card className="mb-10 border-border/80 bg-card/60 backdrop-blur-xl">
            <CardContent className="p-6 sm:p-7">
              <h3 className="mb-4 flex items-center gap-2 font-display text-lg font-medium text-foreground">
                <FileText size={16} color="var(--accent-primary)" /> Payment History &amp; Receipts
              </h3>

              <Table>
                <TableHeader>
                  <TableRow className="border-white/10 text-muted-foreground hover:bg-transparent">
                    <TableHead className="px-3.5 text-muted-foreground">Date</TableHead>
                    <TableHead className="px-3.5 text-muted-foreground">Plan</TableHead>
                    <TableHead className="px-3.5 text-muted-foreground">Amount</TableHead>
                    <TableHead className="px-3.5 text-muted-foreground">Payment Gateway</TableHead>
                    <TableHead className="px-3.5 text-muted-foreground">Payment Method</TableHead>
                    <TableHead className="px-3.5 text-muted-foreground">Transaction ID</TableHead>
                    <TableHead className="px-3.5 text-muted-foreground">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {subscription.history.map((tx, idx) => (
                    <TableRow key={idx} className="border-white/5">
                      <TableCell className="px-3.5 text-[13px] text-foreground">
                        {new Date(tx.paidAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </TableCell>
                      <TableCell className="px-3.5 text-[13px] text-muted-foreground">{tx.plan}</TableCell>
                      <TableCell className="px-3.5 text-[13px] font-semibold text-foreground">
                        ₹{tx.amount.toLocaleString('en-IN')}
                      </TableCell>
                      <TableCell className="px-3.5">
                        <Badge
                          variant="outline"
                          className={
                            tx.gateway === 'Admin Panel'
                              ? 'border-amber-400/30 bg-amber-400/15 text-amber-300'
                              : 'border-blue-400/30 bg-blue-400/15 text-blue-300'
                          }
                        >
                          {tx.gateway || 'Razorpay'}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-3.5">
                        <Badge variant="outline" className="border-purple-400/25 bg-purple-400/15 uppercase text-purple-300">
                          {tx.paymentMethod || tx.method || 'UPI'}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-3.5 font-mono text-xs text-muted-foreground">
                        {tx.paymentId || '—'}
                      </TableCell>
                      <TableCell className="px-3.5">
                        {tx.gateway === 'Admin Panel' ? (
                          <Badge variant="outline" className="border-indigo-400/35 bg-indigo-400/15 text-indigo-200">
                            Admin Grant
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="border-emerald-400/30 bg-emerald-400/15 text-emerald-400">
                            Paid
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        <Card className="border-white/5 bg-white/[0.02]">
          <CardContent className="grid grid-cols-1 gap-6 p-7 md:grid-cols-3">
            <div>
              <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
                <ShieldCheck size={16} color="#4ade80" /> 100% Bank-Grade Security
              </div>
              <p className="text-[13px] leading-relaxed text-muted-foreground">
                All transactions are encrypted and processed by Razorpay, an RBI-regulated Payment Aggregator. Your card &amp; bank details are never stored on our servers.
              </p>
            </div>

            <div>
              <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
                <Zap size={16} color="var(--accent-primary)" /> Instant Plan Activation
              </div>
              <p className="text-[13px] leading-relaxed text-muted-foreground">
                Once your UPI, Card, or Netbanking payment completes, your account limits and features are instantly unlocked across all team workspaces.
              </p>
            </div>

            <div>
              <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
                <HelpCircle size={16} color="var(--accent-secondary)" /> Flexible Renewal &amp; Support
              </div>
              <p className="text-[13px] leading-relaxed text-muted-foreground">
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
