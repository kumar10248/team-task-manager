'use client';
import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { adminApi, ApiActivityItem, AdminActivityResponse } from '@/lib/api';
import { buildUrlWithParams, pushWithLoader } from '@/lib/urlNav';
import { useToast } from '@/components/Toast';
import AdminPageHeader from '@/components/super-admin/AdminPageHeader';
import ApiActivityTab from '@/components/super-admin/ApiActivityTab';

export default function AdminActivityClient({
  initialData = null,
  initialUserId = '',
  initialUserLabel = '',
  initialSearch = '',
  initialMethod = 'ALL',
  initialStatus = 'all',
  initialRange = 'all',
  initialPage = 1,
}: {
  initialData?: AdminActivityResponse | null;
  initialUserId?: string;
  initialUserLabel?: string;
  initialSearch?: string;
  initialMethod?: string;
  initialStatus?: string;
  initialRange?: '24h' | '7d' | 'all';
  initialPage?: number;
} = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const urlUserId = searchParams?.get('userId') ?? initialUserId;
  const urlUserLabel = searchParams?.get('userLabel') ?? initialUserLabel;
  const urlSearch = searchParams?.get('search') ?? initialSearch;
  const activityMethod = searchParams?.get('method') ?? initialMethod;
  const activityStatus = searchParams?.get('status') ?? initialStatus;
  const rawRange = searchParams?.get('range') as '24h' | '7d' | 'all' | null;
  const activityRange: '24h' | '7d' | 'all' =
    rawRange && ['24h', '7d', 'all'].includes(rawRange) ? rawRange : initialRange;
  const activityPage = Math.max(1, Number(searchParams?.get('page') || initialPage || 1));

  const activityUserFilter = urlUserId ? { id: urlUserId, label: urlUserLabel || urlUserId } : null;
  const filterKey = `${urlUserId}|${urlSearch}|${activityMethod}|${activityStatus}|${activityRange}|${activityPage}`;

  const [activityLogs, setActivityLogs] = useState<ApiActivityItem[]>(initialData?.logs || []);
  const [activityStats, setActivityStats] = useState<AdminActivityResponse['stats'] | null>(initialData?.stats || null);
  const [activityTotalPages, setActivityTotalPages] = useState<number>(initialData?.totalPages || 1);
  const [activityTotalCount, setActivityTotalCount] = useState<number>(initialData?.totalCount || 0);
  const [loadingActivity, setLoadingActivity] = useState(!initialData);
  const [activitySearch, setActivitySearch] = useState(urlSearch);
  const initialHydratedKeyRef = useRef<string | null>(initialData ? filterKey : null);

  const updateActivityUrl = useCallback(
    (updates: Record<string, string | number | null | undefined>) => {
      const href = buildUrlWithParams('/admin/activity', searchParams?.toString() || '', updates);
      pushWithLoader(router, href);
    },
    [router, searchParams]
  );

  useEffect(() => {
    const trimmed = activitySearch.trim();
    if (trimmed === urlSearch.trim()) return;
    const timer = setTimeout(() => {
      updateActivityUrl({ search: trimmed || null, page: null });
    }, 350);
    return () => clearTimeout(timer);
  }, [activitySearch, urlSearch, updateActivityUrl]);

  const loadActivity = useCallback(
    async (targetPage = activityPage) => {
      setLoadingActivity(true);
      try {
        const res = await adminApi.getActivity({
          search: urlSearch,
          method: activityMethod,
          status: activityStatus,
          range: activityRange,
          userId: urlUserId,
          page: targetPage,
          limit: 50,
        });
        if (res.success) {
          setActivityLogs(res.logs || []);
          setActivityStats(res.stats || null);
          setActivityTotalPages(res.totalPages || 1);
          setActivityTotalCount(res.totalCount || 0);
        }
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Failed to load API activity logs', 'error');
      } finally {
        setLoadingActivity(false);
      }
    },
    [activityPage, urlSearch, activityMethod, activityStatus, activityRange, urlUserId, toast]
  );

  useEffect(() => {
    if (initialHydratedKeyRef.current === filterKey) {
      return;
    }
    initialHydratedKeyRef.current = null;
    const timer = setTimeout(() => {
      void loadActivity(activityPage);
    }, 0);
    return () => clearTimeout(timer);
  }, [filterKey, activityPage, loadActivity]);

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
        filterKey={filterKey}
        activitySearch={activitySearch}
        activityMethod={activityMethod}
        activityStatus={activityStatus}
        activityRange={activityRange}
        activityUserFilter={activityUserFilter}
        onRefresh={() => void loadActivity(activityPage)}
        onExportCSV={exportActivityCSV}
        onSearchChange={(val) => {
          setActivitySearch(val);
        }}
        onMethodChange={(val) => {
          updateActivityUrl({ method: val === 'ALL' ? null : val, page: null });
        }}
        onStatusChange={(val) => {
          updateActivityUrl({ status: val === 'all' ? null : val, page: null });
        }}
        onRangeChange={(val) => {
          updateActivityUrl({ range: val === 'all' ? null : val, page: null });
        }}
        onClearUserFilter={() => {
          updateActivityUrl({ userId: null, userLabel: null, page: null });
        }}
        onPageChange={(nextPage) => updateActivityUrl({ page: nextPage <= 1 ? null : nextPage })}
      />
    </div>
  );
}
