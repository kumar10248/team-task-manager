'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { subscriptionApi, RazorpayOptions, RazorpayResponse } from '@/lib/api';
import { useToast } from '@/components/Toast';
import Sidebar from '@/components/Sidebar';
import { triggerConfetti } from '@/lib/confetti';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Lock, ShieldCheck, Check, ArrowRight, RefreshCw, CreditCard
} from 'lucide-react';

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

export default function TrialExpiredPaywall() {
  const { user, refreshSubscription, refreshUser } = useAuth();
  const toast = useToast();
  const [subscribingPlan, setSubscribingPlan] = useState<'standard' | 'pro' | null>(null);

  const handleSubscribe = async (planKey: 'standard' | 'pro') => {
    setSubscribingPlan(planKey);
    try {
      const scriptReady = await loadRazorpayScript();
      if (!scriptReady || !window.Razorpay) {
        toast('Razorpay checkout SDK failed to load. Please check your internet connection.', 'error');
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
              toast(verifyRes.message || '🎉 Subscription activated! Welcome back.', 'success');
              triggerConfetti();
              await Promise.all([refreshSubscription(), refreshUser()]);
            } else {
              toast('Payment signature verification failed.', 'error');
            }
          } catch (vErr) {
            console.error('Verification error:', vErr);
            toast('Payment verification failed on server.', 'error');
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

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--color-bg)' }}>
      <Sidebar />

      <main style={{
        flex: 1,
        padding: '48px 32px',
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
      }}>
        <div style={{ maxWidth: 840, width: '100%', position: 'relative', textAlign: 'center' }}>
          {/* Lock Icon */}
          <div style={{
            width: 48,
            height: 48,
            borderRadius: 12,
            background: 'var(--color-danger-bg)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
          }}>
            <Lock size={24} color="var(--color-danger)" />
          </div>

          {/* Heading */}
          <h1 style={{
            fontSize: 24,
            fontWeight: 600,
            color: 'var(--color-heading)',
            margin: '0 0 8px',
          }}>
            Your Free Trial Has Ended
          </h1>

          <p style={{
            color: 'var(--color-text-muted)',
            fontSize: 14,
            maxWidth: 600,
            margin: '0 auto 16px',
            lineHeight: 1.5,
          }}>
            Your 14-day free trial has expired. To unlock your workspace, task boards, meetings, and team collaboration, select a subscription plan below.
          </p>

          {/* Data Protection Safe Badge */}
          <Badge variant="success" className="mb-8 h-auto gap-2 whitespace-normal px-3 py-1">
            <ShieldCheck size={16} />
            <span>All your existing projects, tasks, and data are safely saved</span>
          </Badge>

          {/* Pricing Cards Grid */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
            gap: 24,
            marginBottom: 32,
            textAlign: 'left',
          }}>
            {/* Standard Tier (recommended) */}
            <Card className="gap-0" style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-primary)',
              borderRadius: 12,
              padding: 24,
              display: 'flex',
              flexDirection: 'column',
              boxShadow: 'var(--shadow-card)',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <span style={{ fontSize: 16, color: 'var(--color-text)', fontWeight: 600 }}>
                  Standard Tier
                </span>
                <Badge variant="default">
                  Most Popular
                </Badge>
              </div>

              <div style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                  <span style={{ fontSize: 24, fontWeight: 600, color: 'var(--color-text)' }}>
                    ₹2,000
                  </span>
                  <span style={{ color: 'var(--color-text-muted)', fontSize: 14 }}>
                    / month
                  </span>
                </div>
                <p style={{ color: 'var(--color-text-muted)', fontSize: 14, marginTop: 4 }}>
                  Full workspace access for growing teams with project taglines and meetings.
                </p>
              </div>

              <Separator />
              <div style={{ paddingTop: 16, marginBottom: 24, flex: 1 }}>
                <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {[
                    'Up to 15 Active Projects',
                    'Up to 25 Team Members',
                    'Kanban Boards & Subtasks',
                    'Custom Taglines (with DB Delete)',
                    'Schedule Video Meetings',
                    'CSV Data Export',
                  ].map((feat, i) => (
                    <li key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: 'var(--color-text)' }}>
                      <Check size={16} color="var(--color-success)" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Button
                type="button"
                size="lg"
                onClick={() => handleSubscribe('standard')}
                disabled={subscribingPlan !== null}
                className="w-full gap-2"
              >
                {subscribingPlan === 'standard' ? (
                  <>
                    <RefreshCw size={16} className="animate-spin" /> Processing…
                  </>
                ) : (
                  <>
                    Subscribe for ₹2,000/mo <ArrowRight size={16} />
                  </>
                )}
              </Button>
            </Card>

            {/* Pro Tier */}
            <Card className="gap-0" style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              borderRadius: 12,
              padding: 24,
              display: 'flex',
              flexDirection: 'column',
              boxShadow: 'var(--shadow-card)',
              position: 'relative',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <span style={{ fontSize: 16, color: 'var(--color-text)', fontWeight: 600 }}>
                  Pro / Enterprise
                </span>
                <Badge variant="neutral">
                  ★ Best Value
                </Badge>
              </div>

              <div style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                  <span style={{ fontSize: 24, fontWeight: 600, color: 'var(--color-text)' }}>
                    ₹3,000
                  </span>
                  <span style={{ color: 'var(--color-text-muted)', fontSize: 14 }}>
                    / month
                  </span>
                </div>
                <p style={{ color: 'var(--color-text-muted)', fontSize: 14, marginTop: 4 }}>
                  Unlimited power, multi-member task assignment & priority support.
                </p>
              </div>

              <Separator />
              <div style={{ paddingTop: 16, marginBottom: 24, flex: 1 }}>
                <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {[
                    'Unlimited Active Projects',
                    'Unlimited Team Members',
                    'Multi-Member Task Assignment',
                    '14-Hour Cap Attendance Logs',
                    'Meeting Agendas & Custom Rooms',
                    'Priority 24/7 VIP Support',
                  ].map((feat, i) => (
                    <li key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: 'var(--color-text)' }}>
                      <Check size={16} color="var(--color-success)" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Button
                type="button"
                size="lg"
                variant="outline"
                onClick={() => handleSubscribe('pro')}
                disabled={subscribingPlan !== null}
                className="w-full gap-2"
              >
                {subscribingPlan === 'pro' ? (
                  <>
                    <RefreshCw size={16} className="animate-spin" /> Processing…
                  </>
                ) : (
                  <>
                    Subscribe for ₹3,000/mo <ArrowRight size={16} />
                  </>
                )}
              </Button>
            </Card>
          </div>

          {/* Footer Navigation */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 24, marginTop: 8 }}>
            <Link
              href="/billing"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                color: 'var(--color-primary)',
                fontSize: 14,
                textDecoration: 'none',
                fontWeight: 500,
              }}
            >
              <CreditCard size={16} /> View Full Billing & Payment Details →
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
