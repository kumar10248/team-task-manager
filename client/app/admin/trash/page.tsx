import { Suspense } from 'react';
import AdminTrashClient from '@/components/pages/AdminTrashClient';
import { serverFetch } from '@/lib/serverApi';
import type { TrashItem, TrashSummary } from '@/lib/api';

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
    <Suspense fallback={<div className="glass-panel" style={{ height: 280, opacity: 0.5 }} />}>
      <AdminTrashClient
        initialItems={res?.items || null}
        initialSummary={res?.summary || null}
        initialTypeFilter={type}
      />
    </Suspense>
  );
}
