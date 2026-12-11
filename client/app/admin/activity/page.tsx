import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import AdminActivityClient from '@/components/pages/AdminActivityClient';
import { serverFetch } from '@/lib/serverApi';
import type { AdminActivityResponse } from '@/lib/api';

export const metadata: Metadata = { title: 'Admin activity' };

export const dynamic = 'force-dynamic';

export default async function AdminActivityPage({
  searchParams,
}: {
  searchParams: Promise<{
    userId?: string;
    userLabel?: string;
    search?: string;
    method?: string;
    category?: string;
    status?: string;
    range?: string;
    page?: string;
  }>;
}) {
  const sp = await searchParams;
  const userId = sp.userId || '';
  const userLabel = sp.userLabel || '';
  const search = sp.search || '';
  const method = sp.method || 'ALL';
  const category = sp.category || 'ALL';
  const status = sp.status || 'all';
  const range: '24h' | '7d' | 'all' =
    sp.range === '24h' || sp.range === '7d' ? sp.range : 'all';
  const page = Math.max(1, Number(sp.page || 1));

  const qs = new URLSearchParams();
  if (userId) qs.set('userId', userId);
  if (search) qs.set('search', search);
  if (method) qs.set('method', method);
  if (category && category !== 'ALL') qs.set('category', category);
  if (status) qs.set('status', status);
  qs.set('range', range);
  qs.set('page', String(page));
  qs.set('limit', '50');

  const res = await serverFetch<AdminActivityResponse>(`/admin/activity?${qs.toString()}`);

  return (
    <Suspense fallback={<Skeleton className="h-[20rem] w-full rounded-2xl" />}>
      <AdminActivityClient
        initialData={res || null}
        initialUserId={userId}
        initialUserLabel={userLabel}
        initialSearch={search}
        initialMethod={method}
        initialCategory={category}
        initialStatus={status}
        initialRange={range}
        initialPage={page}
      />
    </Suspense>
  );
}
