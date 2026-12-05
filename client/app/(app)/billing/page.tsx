import type { Metadata } from 'next';
import BillingClient from '@/components/pages/BillingClient';
import { serverFetch } from '@/lib/serverApi';
import type { Subscription } from '@/lib/api';

export const metadata: Metadata = { title: 'Billing' };

export const dynamic = 'force-dynamic';

export default async function BillingPage() {
  const res = await serverFetch<{
    success: boolean;
    subscription: Subscription;
    isConfigured: boolean;
    razorpayKeyId: string;
  }>('/subscriptions');

  return (
    <BillingClient
      initialSubscription={res?.subscription || null}
      initialIsConfigured={res ? Boolean(res.isConfigured) : null}
      initialRazorpayKeyId={res?.razorpayKeyId || ''}
    />
  );
}
