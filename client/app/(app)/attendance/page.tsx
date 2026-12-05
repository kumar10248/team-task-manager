import type { Metadata } from 'next';
import { Suspense } from 'react';
import AttendanceClient from '@/components/pages/AttendanceClient';
import { serverFetch } from '@/lib/serverApi';
import type { AttendanceLogsResponse } from '@/lib/api';

export const metadata: Metadata = { title: 'Attendance' };

export const dynamic = 'force-dynamic';

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{
    scope?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
    page?: string;
    limit?: string;
  }>;
}) {
  const sp = await searchParams;
  const scope: 'all' | 'mine' = sp.scope === 'mine' ? 'mine' : 'all';
  const startDate = sp.startDate || '';
  const endDate = sp.endDate || '';
  const search = sp.search || '';
  const page = Math.max(1, Number(sp.page || 1));
  const limit = Math.max(10, Number(sp.limit || 25));

  const qs = new URLSearchParams();
  qs.set('scope', scope);
  if (startDate) qs.set('startDate', startDate);
  if (endDate) qs.set('endDate', endDate);
  if (search) qs.set('search', search);
  qs.set('page', String(page));
  qs.set('limit', String(limit));

  const res = await serverFetch<AttendanceLogsResponse>(`/dashboard/attendance-logs?${qs.toString()}`);

  return (
    <Suspense fallback={<div style={{ padding: 40, color: 'var(--text-muted)' }}>Loading attendance…</div>}>
      <AttendanceClient
        initialLogs={res?.logs || null}
        initialTeamAttendance={res?.teamAttendance || null}
        initialPagination={res?.pagination || null}
        initialSummary={res?.summary || null}
        initialPolicy={res?.policy || null}
        initialScope={scope}
        initialStartDate={startDate}
        initialEndDate={endDate}
        initialSearch={search}
        initialPage={page}
        initialLimit={limit}
      />
    </Suspense>
  );
}
