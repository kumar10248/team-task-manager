import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import AdminTrashClient from '@/components/pages/AdminTrashClient';
import { serverFetch } from '@/lib/serverApi';
import type { TrashItem, TrashSummary } from '@/lib/api';

export const metadata: Metadata = { title: 'Admin trash' };

export const dynamic = 'force-dynamic';

export default async function AdminTrashPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const sp = await searchParams;
  const type = sp.type || 'all';
  const res = await serverFetch<{ success: boolean; items: TrashItem[]; summary: TrashSummary }>('/admin/trash?type=all');

  return (
    <Suspense fallback={<Skeleton className="h-[280px] w-full rounded-2xl" />}>
      <AdminTrashClient
        initialItems={res?.items || null}
        initialSummary={res?.summary || null}
        initialTypeFilter={type}
      />
    </Suspense>
  );
}
