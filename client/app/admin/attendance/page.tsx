import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import AdminAttendanceClient from '@/components/pages/AdminAttendanceClient';
import { serverFetch } from '@/lib/serverApi';
import type { AdminAttendanceResponse } from '@/lib/api';

export const metadata: Metadata = { title: 'Admin attendance' };

export const dynamic = 'force-dynamic';

export default async function AdminAttendancePage({
  searchParams,
}: {
  searchParams: Promise<{
    userId?: string;
    search?: string;
    startDate?: string;
    endDate?: string;
    type?: string;
    page?: string;
  }>;
}) {
  const sp = await searchParams;
  const userId = sp.userId || '';
  const search = sp.search || '';
  const startDate = sp.startDate || '';
  const endDate = sp.endDate || '';
  const type: 'all' | 'standard' | 'auto' =
    sp.type === 'standard' || sp.type === 'auto' ? sp.type : 'all';
  const page = Math.max(1, Number(sp.page || 1));

  const qs = new URLSearchParams();
  if (userId) qs.set('userId', userId);
  if (search) qs.set('search', search);
  if (startDate) qs.set('startDate', startDate);
  if (endDate) qs.set('endDate', endDate);
  qs.set('type', type);
  qs.set('page', String(page));
  qs.set('limit', '25');

  const res = await serverFetch<AdminAttendanceResponse>(`/admin/attendance?${qs.toString()}`);

  return (
    <Suspense fallback={<Skeleton className="h-[280px] w-full rounded-2xl" />}>
      <AdminAttendanceClient
        initialData={res || null}
        initialUserId={userId}
        initialSearch={search}
        initialStartDate={startDate}
        initialEndDate={endDate}
        initialType={type}
        initialPage={page}
      />
    </Suspense>
  );
}
