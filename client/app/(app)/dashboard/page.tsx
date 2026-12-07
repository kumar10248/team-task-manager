import type { Metadata } from 'next';
import DashboardClient from '@/components/pages/DashboardClient';
import { serverFetch } from '@/lib/serverApi';
import type { AttendanceLog } from '@/lib/api';

export const metadata: Metadata = { 
  title: 'Dashboard' ,
  robots: {
    index: false,
    follow: false,
  },
};

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const [dashRes, logsRes] = await Promise.all([
    serverFetch<{ success: boolean; dashboard: Parameters<typeof DashboardClient>[0]['initialData'] }>('/dashboard'),
    serverFetch<{ success: boolean; logs: AttendanceLog[] }>('/dashboard/attendance-logs?limit=50'),
  ]);

  return (
    <DashboardClient
      initialData={dashRes?.dashboard || null}
      initialAttendanceLogs={logsRes?.logs || null}
    />
  );
}
