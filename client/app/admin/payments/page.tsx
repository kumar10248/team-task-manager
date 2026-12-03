import AdminPaymentsClient from '@/components/pages/AdminPaymentsClient';
import { serverFetch } from '@/lib/serverApi';
import type { AdminMetrics } from '@/lib/api';

export const dynamic = 'force-dynamic';

export default async function AdminPaymentsPage() {
  const res = await serverFetch<{ success: boolean; metrics: AdminMetrics }>('/admin/metrics');
  return <AdminPaymentsClient initialMetrics={res?.metrics || null} />;
}
