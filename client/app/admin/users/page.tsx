import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import AdminUsersClient from '@/components/pages/AdminUsersClient';
import { serverFetch } from '@/lib/serverApi';
import type { AdminUser } from '@/lib/api';

export const metadata: Metadata = { title: 'Admin users' };

export const dynamic = 'force-dynamic';

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; status?: string }>;
}) {
  const sp = await searchParams;
  const search = sp.search || '';
  const status = sp.status || 'all';

  const qs = new URLSearchParams();
  if (search) qs.set('search', search);
  if (status) qs.set('status', status);

  const res = await serverFetch<{ success: boolean; users: AdminUser[] }>(
    `/admin/users${qs.toString() ? `?${qs.toString()}` : ''}`
  );

  return (
    <Suspense fallback={<Skeleton className="h-[280px] w-full rounded-2xl" />}>
      <AdminUsersClient
        initialUsers={res?.users || null}
        initialSearch={search}
        initialStatus={status}
      />
    </Suspense>
  );
}
