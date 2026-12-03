'use client';
import { Suspense, useEffect, useState, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { adminApi, ApiActivityItem, AdminActivityResponse } from '@/lib/api';
import { useToast } from '@/components/Toast';
import AdminPageHeader from '@/components/super-admin/AdminPageHeader';
import ApiActivityTab from '@/components/super-admin/ApiActivityTab';

function AdminActivityContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const initialUserId = searchParams.get('userId') || '';
  const initialUserLabel = searchParams.get('userLabel') || '';

  const [activityLogs, setActivityLogs] = useState<ApiActivityItem[]>([]);
  const [activityStats, setActivityStats] = useState<AdminActivityResponse['stats'] | null>(null);
  const [activityPage, setActivityPage] = useState<number>(1);
  const [activityTotalPages, setActivityTotalPages] = useState<number>(1);
  const [activityTotalCount, setActivityTotalCount] = useState<number>(0);
  const [loadingActivity, setLoadingActivity] = useState(true);
  const [activitySearch, setActivitySearch] = useState('');
  const [activityMethod, setActivityMethod] = useState<string>('ALL');
  const [activityStatus, setActivityStatus] = useState<string>('all');
  const [activityRange, setActivityRange] = useState<'24h' | '7d' | 'all'>('all');
  const [activityUserFilter, setActivityUserFilter] = useState<{ id: string; label: string } | null>(
    initialUserId ? { id: initialUserId, label: initialUserLabel || initialUserId } : null
  );

  const loadActivity = useCallback(
    async (targetPage = activityPage) => {
      setLoadingActivity(true);
      try {
        const res = await adminApi.getActivity({
          search: activitySearch,
          method: activityMethod,
          status: activityStatus,
          range: activityRange,
          userId: activityUserFilter?.id || '',
          page: targetPage,
          limit: 50,
        });
        if (res.success) {
          setActivityLogs(res.logs || []);
          setActivityStats(res.stats || null);
          setActivityPage(res.page || 1);
          setActivityTotalPages(res.totalPages || 1);
          setActivityTotalCount(res.totalCount || 0);
        }
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Failed to load API activity logs', 'error');
      } finally {
        setLoadingActivity(false);
      }
    },
    [activityPage, activitySearch, activityMethod, activityStatus, activityRange, activityUserFilter, toast]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadActivity(activityPage);
    }, 0);
    return () => clearTimeout(timer);
  }, [activityPage, loadActivity]);

  const exportActivityCSV = () => {
    if (activityLogs.length === 0) return;
    const headers = ['Timestamp', 'Method', 'Path', 'Status', 'Outcome', 'Server IP', 'Client Reported IP', 'User', 'Email', 'Duration (ms)'];
    const escapeCSV = (val: string | number | null | undefined) => {
      const s = String(val ?? '');
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = activityLogs.map((log) =>
      [
        escapeCSV(new Date(log.createdAt).toLocaleString()),
        escapeCSV(log.method),
        escapeCSV(log.path),
        escapeCSV(log.statusCode),
        escapeCSV(log.outcomeMessage || ''),
        escapeCSV(log.serverIp || log.ip || '—'),
        escapeCSV(log.clientReportedIp || '—'),
        escapeCSV(log.user?.name || log.userName || 'Guest / Public'),
        escapeCSV(log.user?.email || log.userEmail || '—'),
        escapeCSV(log.durationMs ?? 0),
      ].join(',')
    );
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `api_activity_logs_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ maxWidth: 1360, margin: '0 auto' }}>
      <AdminPageHeader
        section="API Activity & IPs"
        title="API Activity & Client IP Trail"
        description="Audit platform API traffic with server-observed vs client-reported IPs, latency, and filterable status metrics."
      />

      <ApiActivityTab
        activityLogs={activityLogs}
        activityStats={activityStats}
        activityPage={activityPage}
        activityTotalPages={activityTotalPages}
        activityTotalCount={activityTotalCount}
        loadingActivity={loadingActivity}
        activitySearch={activitySearch}
        activityMethod={activityMethod}
        activityStatus={activityStatus}
        activityRange={activityRange}
        activityUserFilter={activityUserFilter}
        onRefresh={() => void loadActivity(activityPage)}
        onExportCSV={exportActivityCSV}
        onSearchChange={(val) => {
          setActivitySearch(val);
          setActivityPage(1);
        }}
        onMethodChange={(val) => {
          setActivityMethod(val);
          setActivityPage(1);
        }}
        onStatusChange={(val) => {
          setActivityStatus(val);
          setActivityPage(1);
        }}
        onRangeChange={(val) => {
          setActivityRange(val);
          setActivityPage(1);
        }}
        onClearUserFilter={() => {
          setActivityUserFilter(null);
          setActivityPage(1);
          if (initialUserId) {
            router.replace('/admin/activity');
          }
        }}
        onPageChange={(nextPage) => setActivityPage(nextPage)}
      />
    </div>
  );
}

export default function AdminActivityPage() {
  return (
    <Suspense
      fallback={
        <div className="glass-panel" style={{ height: 280, animation: 'pulse 1.5s infinite', opacity: 0.5 }} />
      }
    >
      <AdminActivityContent />
    </Suspense>
  );
}
