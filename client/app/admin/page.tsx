import AdminOverviewClient from '@/components/pages/AdminOverviewClient';
import { serverFetch } from '@/lib/serverApi';
import type { AdminMetrics } from '@/lib/api';

export const dynamic = 'force-dynamic';

export default async function AdminOverviewPage() {
  const res = await serverFetch<{ success: boolean; metrics: AdminMetrics }>('/admin/metrics');
  return <AdminOverviewClient initialMetrics={res?.metrics || null} />;
}
