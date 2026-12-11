import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import AdminPaymentsClient from '@/components/pages/AdminPaymentsClient';
import { serverFetch } from '@/lib/serverApi';
import type { AdminMetrics, AdminPaymentGatewayFilter, AdminPaymentsResponse } from '@/lib/api';

export const metadata: Metadata = { title: 'Admin payments' };

export const dynamic = 'force-dynamic';

const PAYMENTS_PAGE_SIZE = 50; // keep in sync with AdminPaymentsClient

export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; gateway?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const search = sp.search || '';
  const gateway: AdminPaymentGatewayFilter =
    sp.gateway === 'razorpay' || sp.gateway === 'admin' ? sp.gateway : 'all';
  const page = Math.max(1, Number(sp.page || 1));

  const qs = new URLSearchParams();
  if (search) qs.set('search', search);
  if (gateway !== 'all') qs.set('gateway', gateway);
  qs.set('page', String(page));
  qs.set('limit', String(PAYMENTS_PAGE_SIZE));

  const [metricsRes, paymentsRes] = await Promise.all([
    serverFetch<{ success: boolean; metrics: AdminMetrics }>('/admin/metrics'),
    serverFetch<AdminPaymentsResponse>(`/admin/payments?${qs.toString()}`),
  ]);

  return (
    <Suspense fallback={<Skeleton className="h-[20rem] w-full rounded-2xl" />}>
      <AdminPaymentsClient
        initialMetrics={metricsRes?.metrics || null}
        initialPayments={paymentsRes?.success ? paymentsRes : null}
        initialSearch={search}
        initialGateway={gateway}
        initialPage={page}
      />
    </Suspense>
  );
}
