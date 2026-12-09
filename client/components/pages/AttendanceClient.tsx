'use client';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { buildUrlWithParams, pushWithLoader } from '@/lib/urlNav';
import {
  authApi,
  dashboardApi,
  fetchClientIp,
  AttendanceLog,
  AttendancePagination,
  AttendancePolicy,
  TeamAttendanceMember,
} from '@/lib/api';
import { useRealtimeEvent, useRealtimeStatus } from '@/lib/realtime-context';
import Sidebar from '@/components/Sidebar';
import { DashboardSkeleton } from '@/components/Skeletons';
import Modal from '@/components/Model';
import { useToast } from '@/components/Toast';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import {
  Clock,
  LogIn,
  LogOut,
  Globe,
  Users,
  Download,
  Search,
  RefreshCw,
  CheckCircle2,
  Calendar,
  Timer,
  ShieldCheck,
  ShieldAlert,
  Radio,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  SlidersHorizontal,
} from 'lucide-react';

function formatDurationMinutes(totalMins: number): string {
  const safe = Math.max(0, Math.floor(totalMins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${m}m`;
}

function formatLiveElapsed(ms: number): string {
  const safeSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(safeSec / 3600);
  const m = Math.floor((safeSec % 3600) / 60);
  const s = safeSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

function toDateInputValue(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function renderPolicyPill(allowed?: boolean | null) {
  if (allowed === null || allowed === undefined) return null;
  if (allowed) {
    return (
      <Badge variant="success" className="gap-1">
        <ShieldCheck size={10} /> Office
      </Badge>
    );
  }
  return (
    <Badge variant="warning" className="gap-1">
      <ShieldAlert size={10} /> Remote
    </Badge>
  );
}

export default function AttendanceClient({
  initialLogs,
  initialTeamAttendance,
  initialPagination,
  initialSummary,
  initialPolicy,
  initialScope = 'all',
  initialStartDate = '',
  initialEndDate = '',
  initialSearch = '',
  initialPage = 1,
  initialLimit = 25,
}: {
  initialLogs?: AttendanceLog[] | null;
  initialTeamAttendance?: TeamAttendanceMember[] | null;
  initialPagination?: AttendancePagination | null;
  initialSummary?: { filteredTotalMinutes: number; myTodayLoggedMinutes: number } | null;
  initialPolicy?: AttendancePolicy | null;
  initialScope?: 'all' | 'mine';
  initialStartDate?: string;
  initialEndDate?: string;
  initialSearch?: string;
  initialPage?: number;
  initialLimit?: number;
} = {}) {
  const { user, setUser, loading: authLoading } = useAuth();
  const { connected: sseConnected } = useRealtimeStatus();
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const [logs, setLogs] = useState<AttendanceLog[]>(initialLogs || []);
  const [teamAttendance, setTeamAttendance] = useState<TeamAttendanceMember[]>(initialTeamAttendance || []);
  const [pagination, setPagination] = useState<AttendancePagination>(initialPagination || { page: 1, limit: 25, total: 0, totalPages: 1 });
  const [summary, setSummary] = useState<{ filteredTotalMinutes: number; myTodayLoggedMinutes: number }>(initialSummary || {
    filteredTotalMinutes: 0,
    myTodayLoggedMinutes: 0,
  });
  const [policy, setPolicy] = useState<AttendancePolicy>(initialPolicy || {
    allowedOfficeIps: [],
    strictEnforcement: false,
    canManage: false,
  });

  const [loading, setLoading] = useState(!initialLogs);
  const [filtering, setFiltering] = useState(false);
  const [clockBusy, setClockBusy] = useState(false);
  const [detectedIp, setDetectedIp] = useState<string | null>(null);
  const scope: 'all' | 'mine' = (searchParams?.get('scope') === 'mine' ? 'mine' : initialScope === 'mine' && !searchParams?.get('scope') ? 'mine' : 'all');
  const startDate = searchParams?.get('startDate') ?? initialStartDate;
  const endDate = searchParams?.get('endDate') ?? initialEndDate;
  const debouncedSearch = (searchParams?.get('search') ?? initialSearch).trim();
  const [search, setSearch] = useState(debouncedSearch);
  const page = Math.max(1, Number(searchParams?.get('page') || initialPage || 1));
  const limit = Math.max(10, Number(searchParams?.get('limit') || initialLimit || 25));
  const filterKey = `${scope}|${startDate}|${endDate}|${debouncedSearch}|${page}|${limit}`;
  const initialHydratedKeyRef = useRef<string | null>(initialLogs ? filterKey : null);
  const [now, setNow] = useState<number>(() => Date.now());

  // Office IP Policy modal state
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [draftRules, setDraftRules] = useState<string[]>([]);
  const [newRuleInput, setNewRuleInput] = useState('');
  const [draftStrict, setDraftStrict] = useState(false);
  const [savingPolicy, setSavingPolicy] = useState(false);

  const sseRefreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login');
    }
  }, [authLoading, user, router]);

  const updateAttendanceUrl = useCallback(
    (updates: Record<string, string | number | null | undefined>) => {
      const href = buildUrlWithParams('/attendance', searchParams?.toString() || '', updates);
      pushWithLoader(router, href);
    },
    [router, searchParams]
  );

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === debouncedSearch) return;
    const t = setTimeout(() => {
      updateAttendanceUrl({ search: trimmed || null, page: null });
    }, 350);
    return () => clearTimeout(t);
  }, [search, debouncedSearch, updateAttendanceUrl]);

  const loadAttendance = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await dashboardApi.getAttendanceLogs({
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        scope,
        search: debouncedSearch || undefined,
        page,
        limit,
      });
      setLogs(res.logs || []);
      setTeamAttendance(res.teamAttendance || []);
      if (res.pagination) setPagination(res.pagination);
      if (res.summary) setSummary(res.summary);
      if (res.policy) setPolicy(res.policy);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load attendance data', 'error');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, scope, debouncedSearch, page, limit, toast]);

  useEffect(() => {
    if (!user) return;
    if (initialHydratedKeyRef.current === filterKey) {
      return;
    }
    initialHydratedKeyRef.current = null;
    let active = true;
    const timer = setTimeout(() => {
      if (!active) return;
      setFiltering(true);
      dashboardApi
        .getAttendanceLogs({
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          scope,
          search: debouncedSearch || undefined,
          page,
          limit,
        })
        .then((res) => {
          if (!active) return;
          setLogs(res.logs || []);
          setTeamAttendance(res.teamAttendance || []);
          if (res.pagination) setPagination(res.pagination);
          if (res.summary) setSummary(res.summary);
          if (res.policy) setPolicy(res.policy);
        })
        .catch((err) => {
          if (active) {
            toast(err instanceof Error ? err.message : 'Failed to load attendance data', 'error');
          }
        })
        .finally(() => {
          if (active) {
            setLoading(false);
            setFiltering(false);
          }
        });
    }, 0);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [user, filterKey, startDate, endDate, scope, debouncedSearch, page, limit, toast]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchClientIp().then((ip) => {
      if (active && ip) setDetectedIp(ip);
    });
    return () => {
      active = false;
    };
  }, [user]);

  useRealtimeEvent('attendance:updated', () => {
    if (sseRefreshTimer.current) clearTimeout(sseRefreshTimer.current);
    sseRefreshTimer.current = setTimeout(() => {
      void loadAttendance(false);
    }, 180);
  });

  useEffect(() => {
    return () => {
      if (sseRefreshTimer.current) clearTimeout(sseRefreshTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!user?.isClockedIn || !user?.lastClockIn) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [user?.isClockedIn, user?.lastClockIn]);

  const handleClockToggle = async () => {
    if (clockBusy || !user) return;
    setClockBusy(true);
    try {
      const currentIp = await fetchClientIp(true);
      if (currentIp) setDetectedIp(currentIp);

      const res = user.isClockedIn
        ? await authApi.clockOut(currentIp)
        : await authApi.clockIn(currentIp);

      if (res.success && setUser) {
        setUser(res.user);
        const recordedIp = res.ip || currentIp;
        toast(
          user.isClockedIn
            ? `Checked out successfully${recordedIp ? ` (IP: ${recordedIp})` : ''}`
            : `Checked in successfully${recordedIp ? ` (IP: ${recordedIp})` : ''}`
        );
        await loadAttendance(false);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update check-in status', 'error');
    } finally {
      setClockBusy(false);
    }
  };

  const getPresetHref = (preset: 'all' | 'today' | '7d' | '30d') => {
    if (preset === 'all') {
      return buildUrlWithParams('/attendance', searchParams?.toString() || '', {
        startDate: null,
        endDate: null,
        page: null,
      });
    }
    const end = new Date();
    const start = new Date();
    if (preset === '7d') start.setDate(end.getDate() - 6);
    if (preset === '30d') start.setDate(end.getDate() - 29);
    return buildUrlWithParams('/attendance', searchParams?.toString() || '', {
      startDate: toDateInputValue(start),
      endDate: toDateInputValue(end),
      page: null,
    });
  };

  const openPolicyModal = () => {
    setDraftRules([...(policy.allowedOfficeIps || [])]);
    setDraftStrict(Boolean(policy.strictEnforcement));
    setNewRuleInput('');
    setPolicyModalOpen(true);
  };

  const addRule = (candidate?: string) => {
    const val = (candidate ?? newRuleInput).trim();
    if (!val) return;
    if (!draftRules.includes(val)) {
      setDraftRules((prev) => [...prev, val]);
    }
    if (!candidate) setNewRuleInput('');
  };

  const savePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPolicy(true);
    try {
      const res = await dashboardApi.updateAttendancePolicy({
        allowedOfficeIps: draftRules,
        strictEnforcement: draftStrict,
      });
      if (res.success) {
        setPolicy(res.policy);
        setPolicyModalOpen(false);
        toast('Office IP / subnet policy updated', 'success');
        await loadAttendance(false);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save IP policy', 'error');
    } finally {
      setSavingPolicy(false);
    }
  };

  const liveElapsedMs =
    user?.isClockedIn && user?.lastClockIn
      ? Math.max(0, now - new Date(user.lastClockIn).getTime())
      : 0;

  const stats = useMemo(() => {
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const todayTs = startOfToday.getTime();

    let myTodayMins = summary.myTodayLoggedMinutes || 0;
    if (user?.isClockedIn && user?.lastClockIn && new Date(user.lastClockIn).getTime() >= todayTs) {
      myTodayMins += Math.floor(liveElapsedMs / 60000);
    }

    const activeMembers = teamAttendance.filter((m) => m.isClockedIn).length;

    return {
      myTodayMins,
      totalMinutes: summary.filteredTotalMinutes || logs.reduce((acc, l) => acc + (l.durationMinutes || 0), 0),
      activeMembers,
      totalTeam: teamAttendance.length,
      totalShifts: pagination.total || logs.length,
    };
  }, [logs, teamAttendance, user, now, liveElapsedMs, summary, pagination.total]);

  const exportAttendanceCSV = () => {
    if (logs.length === 0) return;

    const headers = [
      'User Name',
      'User Email',
      'Check In',
      'Check-In Server IP',
      'Check-In Policy',
      'Check-In Client IP',
      'Check Out',
      'Check-Out Server IP',
      'Check-Out Policy',
      'Check-Out Client IP',
      'Duration (Minutes)',
      'Duration (Formatted)',
      'Session Type',
    ];

    const escapeCSV = (val: string | number | boolean | null | undefined): string => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const policyLabel = (flag?: boolean | null) =>
      flag === null || flag === undefined ? 'Unconfigured' : flag ? 'Office' : 'Remote';

    const rows = logs.map((log) => {
      const mins = log.durationMinutes ?? 0;
      return [
        escapeCSV(log.user?.name || 'Team Member'),
        escapeCSV(log.user?.email || 'N/A'),
        escapeCSV(new Date(log.clockIn).toLocaleString('en-IN')),
        escapeCSV(log.clockInIp || '—'),
        escapeCSV(policyLabel(log.clockInPolicyAllowed)),
        escapeCSV(log.clockInReportedIp || '—'),
        escapeCSV(new Date(log.clockOut).toLocaleString('en-IN')),
        escapeCSV(log.clockOutIp || (log.autoClockedOut ? 'Auto' : '—')),
        escapeCSV(policyLabel(log.clockOutPolicyAllowed)),
        escapeCSV(log.clockOutReportedIp || '—'),
        escapeCSV(mins),
        escapeCSV(formatDurationMinutes(mins)),
        escapeCSV(log.autoClockedOut ? 'Auto (14h cap)' : 'Standard'),
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `attendance_logs_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (authLoading || (loading && logs.length === 0 && teamAttendance.length === 0)) {
    return (
      <div style={{ display: 'flex', minHeight: '100vh', width: '100%', flex: 1, background: 'var(--color-bg)' }}>
        <Sidebar />
        <DashboardSkeleton />
      </div>
    );
  }

  const isClockedIn = Boolean(user?.isClockedIn);

  return (
    <div style={{ display: 'flex', minHeight: '100vh', width: '100%', flex: 1, background: 'var(--color-bg)', position: 'relative' }}>
      <Sidebar />

      <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '32px 48px', overflowX: 'clip', position: 'relative', zIndex: 1 }}>
        <div className="animate-fade-in">
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 24 }}>
            <div>
              <h1 className="tf-page-title" style={{ margin: 0 }}>
                Attendance
              </h1>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                <p style={{ fontSize: 14, color: 'var(--color-text-muted)', margin: 0 }}>
                  Time & Shifts
                </p>
                <span
                  title={sseConnected ? 'Connected to live attendance updates' : 'Reconnecting live updates'}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 12,
                    fontWeight: 500,
                    padding: '2px 10px',
                    borderRadius: 999,
                    background: sseConnected ? 'var(--color-success-bg)' : 'var(--color-neutral-soft)',
                    color: sseConnected ? 'var(--color-success-text)' : 'var(--color-neutral-text)',
                  }}
                >
                  <Radio size={12} /> {sseConnected ? 'Live' : 'Syncing'}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              {policy.canManage && (
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={openPolicyModal}
                  className="gap-2"
                >
                  <SlidersHorizontal size={14} />
                  Office IP Rules
                  {policy.allowedOfficeIps.length > 0 && (
                    <span style={{ fontSize: 12, padding: '0 8px', borderRadius: 999, background: 'var(--color-primary-soft)', color: 'var(--color-primary)', fontWeight: 500 }}>
                      {policy.allowedOfficeIps.length}
                    </span>
                  )}
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => loadAttendance(true)}
                disabled={loading}
                className="gap-2"
              >
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                Refresh
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={exportAttendanceCSV}
                disabled={logs.length === 0}
                className="gap-2"
              >
                <Download size={14} />
                Export CSV
              </Button>
            </div>
          </div>

          {/* Office Policy Summary Banner (when configured) */}
          {policy.allowedOfficeIps.length > 0 && (
            <Card
              className="glass-panel gap-0"
              style={{
                padding: '12px 16px',
                marginBottom: 24,
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
                background: 'var(--color-primary-soft)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 14, color: 'var(--color-text-muted)' }}>
                <ShieldCheck size={16} color="var(--color-primary)" />
                <span>
                  <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>Office IP Policy:</strong>{' '}
                  {policy.allowedOfficeIps.join(', ')}
                </span>
                <Badge variant={policy.strictEnforcement ? 'danger' : 'default'}>
                  {policy.strictEnforcement ? 'Strict Check-In Block' : 'Audit Mode (Tag Only)'}
                </Badge>
              </div>
              {policy.canManage && (
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  onClick={openPolicyModal}
                  className="text-primary"
                >
                  Edit Rules
                </Button>
              )}
            </Card>
          )}

          {/* My Current Shift Control Card */}
          <Card
            className="glass-panel tf-card-pad gap-0"
            style={{
              marginBottom: 24,
              borderColor: isClockedIn ? 'var(--color-success)' : 'var(--color-border)',
              background: 'var(--color-surface)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 24 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: '1 1 280px', minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <Badge variant={isClockedIn ? 'success' : 'neutral'} className="gap-1.5">
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: isClockedIn ? 'var(--color-success)' : '#94A3B8',
                      }}
                    />
                    {isClockedIn ? 'Currently Checked In' : 'Checked Out'}
                  </Badge>

                  {detectedIp && (
                    <Badge variant="neutral" className="gap-1">
                      <Globe size={12} />
                      Your IP: {detectedIp}
                    </Badge>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: 16 }}>
                  <div style={{ fontSize: 24, fontWeight: 600, color: 'var(--color-text)', fontVariantNumeric: 'tabular-nums' }}>
                    {isClockedIn ? formatLiveElapsed(liveElapsedMs) : '00:00:00'}
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                    Auto-cap safeguard applies at 14h
                  </span>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 12, color: 'var(--color-text-muted)' }}>
                  {user?.lastClockIn && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <LogIn size={14} color="var(--color-success)" />
                      Last Check-In: <strong style={{ color: 'var(--color-text)', fontWeight: 500 }}>{new Date(user.lastClockIn).toLocaleString('en-IN')}</strong>
                      {user.lastClockInIp && (
                        <code style={{ color: 'var(--color-neutral-text)', background: 'var(--color-neutral-soft)', padding: '1px 8px', borderRadius: 999 }}>
                          {user.lastClockInIp}
                        </code>
                      )}
                    </span>
                  )}
                  {user?.lastClockOut && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <LogOut size={14} color="var(--color-text-muted)" />
                      Last Check-Out: <strong style={{ color: 'var(--color-text)', fontWeight: 500 }}>{new Date(user.lastClockOut).toLocaleString('en-IN')}</strong>
                      {user.lastClockOutIp && (
                        <code style={{ color: 'var(--color-neutral-text)', background: 'var(--color-neutral-soft)', padding: '1px 8px', borderRadius: 999 }}>
                          {user.lastClockOutIp}
                        </code>
                      )}
                    </span>
                  )}
                </div>
              </div>

              <Button
                type="button"
                variant={isClockedIn ? 'destructive' : 'default'}
                onClick={handleClockToggle}
                disabled={clockBusy}
                size="lg"
                className="gap-2 px-6"
              >
                {clockBusy ? (
                  <RefreshCw size={16} className="animate-spin" />
                ) : isClockedIn ? (
                  <LogOut size={16} />
                ) : (
                  <LogIn size={16} />
                )}
                <span>
                  {clockBusy
                    ? 'Recording IP & Shift…'
                    : isClockedIn
                    ? 'Check Out Now'
                    : 'Check In Now'}
                </span>
              </Button>
            </div>
          </Card>

          {/* Metrics Row */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 16, marginBottom: 24 }}>
            <Card className="glass-panel gap-0" style={{ padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span className="tf-stat-label">My Time Today</span>
                <Timer size={16} color="var(--color-primary)" />
              </div>
              <div className="tf-stat-value">
                {formatDurationMinutes(stats.myTodayMins)}
              </div>
            </Card>

            <Card className="glass-panel gap-0" style={{ padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span className="tf-stat-label">Active Team Now</span>
                <Users size={16} color="var(--color-primary)" />
              </div>
              <div className="tf-stat-value">
                {stats.activeMembers}
                <span style={{ fontSize: 14, fontWeight: 400, color: 'var(--color-text-muted)' }}> / {stats.totalTeam}</span>
              </div>
            </Card>

            <Card className={`glass-panel tf-filter-stage gap-0 ${filtering ? 'is-loading' : ''}`} style={{ padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span className="tf-stat-label">Matching Shifts</span>
                <Calendar size={16} color="var(--color-primary)" />
              </div>
              <div className="tf-stat-value">
                {stats.totalShifts}
              </div>
            </Card>

            <Card className={`glass-panel tf-filter-stage gap-0 ${filtering ? 'is-loading' : ''}`} style={{ padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span className="tf-stat-label">Filtered Hours</span>
                <ShieldCheck size={16} color="var(--color-primary)" />
              </div>
              <div className="tf-stat-value">
                {formatDurationMinutes(stats.totalMinutes)}
              </div>
            </Card>
          </div>

          {/* Live Team Presence Grid */}
          {teamAttendance.length > 0 && (
            <Card className="glass-panel tf-card-pad gap-0" style={{ marginBottom: 24 }}>
              <CardHeader className="flex items-center gap-3 px-0" style={{ marginBottom: 16 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--color-primary-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Users size={16} color="var(--color-primary)" />
                </div>
                <div>
                  <h2 className="tf-section-title" style={{ margin: 0 }}>
                    Team Live Status
                  </h2>
                  <p style={{ fontSize: 12, color: 'var(--color-text-muted)', margin: 0 }}>
                    Real-time check-in state and latest network IP across your workspaces
                  </p>
                </div>
              </CardHeader>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))', gap: 12 }}>
                {teamAttendance.map((member) => {
                  const latestIp = member.isClockedIn ? member.lastClockInIp : (member.lastClockOutIp || member.lastClockInIp);
                  return (
                    <Card
                      key={member._id}
                      className="flex-row items-center ring-0"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: 16,
                        background: 'var(--color-surface)',
                        borderRadius: 12,
                        border: '1px solid var(--color-border)',
                      }}
                    >
                      <div style={{ position: 'relative', flexShrink: 0 }}>
                        <Avatar className="size-10">
                          {member.avatar && <AvatarImage src={member.avatar} alt={member.name} />}
                          <AvatarFallback
                            className="bg-brand text-sm font-semibold text-white"
                          >
                            {member.name?.[0]?.toUpperCase() || 'U'}
                          </AvatarFallback>
                        </Avatar>
                        <span
                          style={{
                            position: 'absolute',
                            bottom: -2,
                            right: -2,
                            width: 12,
                            height: 12,
                            borderRadius: '50%',
                            background: member.isClockedIn ? 'var(--color-success)' : '#94A3B8',
                            border: '2px solid #fff',
                          }}
                        />
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14, color: 'var(--color-text)', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {member.name}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                          {member.isClockedIn
                            ? `In at ${member.lastClockIn ? new Date(member.lastClockIn).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : 'Unknown'}`
                            : member.lastClockOut
                            ? `Out at ${new Date(member.lastClockOut).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
                            : 'Offline'}
                        </div>
                        {latestIp && (
                          <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4 }}>
                            <Badge variant="neutral" className="gap-1">
                              <Globe size={10} /> {latestIp}
                            </Badge>
                            {renderPolicyPill(member.policyAllowed)}
                          </div>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            </Card>
          )}

          {/* Attendance Logs History */}
          <Card className="glass-panel tf-card-pad gap-0">
            <CardHeader className="flex flex-wrap items-center justify-between px-0" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--color-primary-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Clock size={16} color="var(--color-primary)" />
                </div>
                <div>
                  <h2 className="tf-section-title" style={{ margin: 0 }}>
                    Shift History & IP Audit
                  </h2>
                  <p style={{ fontSize: 12, color: 'var(--color-text-muted)', margin: 0 }}>
                    Completed check-in and check-out logs with recorded IPs and policy compliance
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, flex: '1 1 280px', justifyContent: 'flex-end' }}>
                <div style={{ display: 'flex', gap: 4, background: 'var(--color-bg)', padding: 4, borderRadius: 8, border: '1px solid var(--color-border)' }}>
                  {([
                    { id: 'all', label: 'All Team' },
                    { id: 'mine', label: 'My Shifts' },
                  ] as const).map((tab) => (
                    <Link
                      key={tab.id}
                      href={buildUrlWithParams('/attendance', searchParams?.toString() || '', {
                        scope: tab.id === 'all' ? null : tab.id,
                        page: null,
                      })}
                      style={{
                        textDecoration: 'none',
                        border: 'none',
                        borderRadius: 6,
                        padding: '4px 12px',
                        fontSize: 14,
                        fontWeight: 500,
                        cursor: 'pointer',
                        background: scope === tab.id ? 'var(--color-surface)' : 'transparent',
                        color: scope === tab.id ? 'var(--color-primary)' : 'var(--color-text-muted)',
                        boxShadow: scope === tab.id ? 'var(--shadow-card)' : 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                      }}
                    >
                      {tab.label}
                    </Link>
                  ))}
                </div>

                <div style={{ position: 'relative', flex: '1 1 180px', minWidth: 160, maxWidth: 260 }}>
                  <Search size={14} color="var(--color-text-muted)" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  <Input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter by name or IP…"
                    aria-label="Filter attendance logs by name or IP"
                    className="pl-8 text-xs md:text-xs"
                  />
                </div>
              </div>
            </CardHeader>

            {/* Date-Range Filter Bar */}
            <Card className="flex-row ring-0" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, padding: '8px 12px', marginBottom: 16, borderRadius: 8, background: 'var(--color-bg)', border: '1px solid var(--color-border)', boxShadow: 'none' }}>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--color-text-muted)' }}>Range:</span>
                {([
                  { id: 'all', label: 'All' },
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: '7 Days' },
                  { id: '30d', label: '30 Days' },
                ] as const).map((preset) => (
                  <Button
                    key={preset.id}
                    variant="outline"
                    size="xs"
                    render={<Link href={getPresetHref(preset.id)} />}
                    className="text-ink"
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <Label className="gap-2 text-xs font-medium text-muted-foreground">
                  From
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => updateAttendanceUrl({ startDate: e.target.value || null, page: null })}
                    className="h-7 w-auto px-2 text-xs md:text-xs"
                  />
                </Label>
                <Label className="gap-2 text-xs font-medium text-muted-foreground">
                  To
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => updateAttendanceUrl({ endDate: e.target.value || null, page: null })}
                    className="h-7 w-auto px-2 text-xs md:text-xs"
                  />
                </Label>
                {(startDate || endDate) && (
                  <Button
                    variant="link"
                    size="xs"
                    render={<Link href={getPresetHref('all')} />}
                    className="text-primary"
                  >
                    Clear
                  </Button>
                )}
              </div>
            </Card>

            <CardContent className="px-0">
            <SmoothFilterContainer filterKey={filterKey} loading={filtering}>
              {logs.length === 0 ? (
                <div className="tf-empty">
                  <CheckCircle2 size={40} color="#94A3B8" />
                  <div>{filtering ? 'Loading matching shift records…' : 'No completed shift records match your current filters.'}</div>
                </div>
              ) : (
                <>
                  <div className="tf-scroll-x">
                  <Table className="min-w-[880px] text-sm">
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="h-auto px-4 py-3 text-xs font-medium text-muted-foreground">Team Member</TableHead>
                        <TableHead className="h-auto px-4 py-3 text-xs font-medium text-muted-foreground">Check In</TableHead>
                        <TableHead className="h-auto px-4 py-3 text-xs font-medium text-muted-foreground">Check-In IP</TableHead>
                        <TableHead className="h-auto px-4 py-3 text-xs font-medium text-muted-foreground">Check Out</TableHead>
                        <TableHead className="h-auto px-4 py-3 text-xs font-medium text-muted-foreground">Check-Out IP</TableHead>
                        <TableHead className="h-auto px-4 py-3 text-xs font-medium text-muted-foreground">Duration</TableHead>
                        <TableHead className="h-auto px-4 py-3 text-xs font-medium text-muted-foreground" style={{ textAlign: 'right' }}>Type</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {logs.map((log) => {
                        const userName = log.user?.name || 'Team Member';
                        const userInitial = userName[0]?.toUpperCase() || 'U';
                        return (
                          <TableRow key={log._id}>
                            <TableCell className="px-4 py-3">
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <Avatar className="size-8">
                                  {log.user?.avatar && <AvatarImage src={log.user.avatar} alt={userName} />}
                                  <AvatarFallback
                                    className="bg-brand text-xs font-semibold text-white"
                                  >
                                    {userInitial}
                                  </AvatarFallback>
                                </Avatar>
                                <div>
                                  <div style={{ color: 'var(--color-text)', fontWeight: 500 }}>{userName}</div>
                                  {log.user?.email && <div style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>{log.user.email}</div>}
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="px-4 py-3" style={{ color: 'var(--color-text-muted)', fontSize: 14 }}>
                              {new Date(log.clockIn).toLocaleString('en-IN')}
                            </TableCell>
                            <TableCell className="px-4 py-3">
                              {log.clockInIp ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                                    <Badge variant="neutral" className="font-mono">
                                      {log.clockInIp}
                                    </Badge>
                                    {renderPolicyPill(log.clockInPolicyAllowed)}
                                  </div>
                                  {log.clockInReportedIp && log.clockInReportedIp !== log.clockInIp && (
                                    <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                                      Client: {log.clockInReportedIp}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span style={{ color: 'var(--color-text-muted)' }}>—</span>
                              )}
                            </TableCell>
                            <TableCell className="px-4 py-3" style={{ color: 'var(--color-text-muted)', fontSize: 14 }}>
                              {new Date(log.clockOut).toLocaleString('en-IN')}
                            </TableCell>
                            <TableCell className="px-4 py-3">
                              {log.clockOutIp ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                                    <Badge variant="neutral" className="font-mono">
                                      {log.clockOutIp}
                                    </Badge>
                                    {renderPolicyPill(log.clockOutPolicyAllowed)}
                                  </div>
                                  {log.clockOutReportedIp && log.clockOutReportedIp !== log.clockOutIp && (
                                    <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                                      Client: {log.clockOutReportedIp}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span style={{ color: 'var(--color-text-muted)' }}>—</span>
                              )}
                            </TableCell>
                            <TableCell className="px-4 py-3" style={{ color: 'var(--color-text)', fontWeight: 600 }}>
                              {formatDurationMinutes(log.durationMinutes ?? 0)}
                            </TableCell>
                            <TableCell className="px-4 py-3" style={{ textAlign: 'right' }}>
                              {log.autoClockedOut ? (
                                <Badge variant="warning">
                                  Auto (14h cap)
                                </Badge>
                              ) : (
                                <Badge variant="neutral">
                                  Standard
                                </Badge>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Pagination Bar */}
                <Separator style={{ marginTop: 16 }} />
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, paddingTop: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--color-text-muted)' }}>
                    <span>
                      Page <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>{pagination.page}</strong> of{' '}
                      <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>{pagination.totalPages}</strong> ({pagination.total} shifts)
                    </span>
                    <NativeSelect
                      size="sm"
                      aria-label="Rows per page"
                      value={limit}
                      onChange={(e) => updateAttendanceUrl({ limit: Number(e.target.value), page: null })}
                    >
                      <NativeSelectOption value={10}>10 / page</NativeSelectOption>
                      <NativeSelectOption value={25}>25 / page</NativeSelectOption>
                      <NativeSelectOption value={50}>50 / page</NativeSelectOption>
                    </NativeSelect>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {pagination.page <= 1 ? (
                      <Button variant="outline" size="sm" disabled>
                        <ChevronLeft size={14} /> Previous
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        render={<Link href={buildUrlWithParams('/attendance', searchParams?.toString() || '', { page: pagination.page - 1 })} />}
                      >
                        <ChevronLeft size={14} /> Previous
                      </Button>
                    )}
                    {pagination.page >= pagination.totalPages ? (
                      <Button variant="outline" size="sm" disabled>
                        Next <ChevronRight size={14} />
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        render={<Link href={buildUrlWithParams('/attendance', searchParams?.toString() || '', { page: pagination.page + 1 })} />}
                      >
                        Next <ChevronRight size={14} />
                      </Button>
                    )}
                  </div>
                </div>
                </>
              )}
            </SmoothFilterContainer>
            </CardContent>
          </Card>
        </div>
      </main>

      {/* Office IP / Subnet Policy Modal */}
      {policyModalOpen && (
        <Modal title="Workspace Office IP & Subnet Rules" onClose={() => setPolicyModalOpen(false)} width={520}>
          <form onSubmit={savePolicy} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <p style={{ fontSize: 14, color: 'var(--color-text-muted)', lineHeight: 1.5, margin: 0 }}>
              Add allowed office IPv4/IPv6 addresses or CIDR subnets (e.g.{' '}
              <code className="font-mono" style={{ color: 'var(--color-text)' }}>103.211.17.206</code>,{' '}
              <code className="font-mono" style={{ color: 'var(--color-text)' }}>192.168.1.0/24</code>, or{' '}
              <code className="font-mono" style={{ color: 'var(--color-text)' }}>2409:40e3::/32</code>).
            </p>

            <div style={{ display: 'flex', gap: 8 }}>
              <Input
                type="text"
                data-autofocus
                value={newRuleInput}
                onChange={(e) => setNewRuleInput(e.target.value)}
                placeholder="Enter IP or CIDR (e.g. 203.0.113.0/24)"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addRule();
                  }
                }}
                className="flex-1"
              />
              <Button type="button" variant="outline" onClick={() => addRule()}>
                <Plus size={14} /> Add
              </Button>
            </div>

            {detectedIp && !draftRules.includes(detectedIp) && (
              <div>
                <Button type="button" variant="outline" size="sm" onClick={() => addRule(detectedIp)}>
                  <Globe size={14} color="var(--color-text-muted)" />
                  Add my current IP ({detectedIp})
                </Button>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 180, overflowY: 'auto' }}>
              {draftRules.length === 0 ? (
                <div style={{ padding: 16, borderRadius: 8, background: 'var(--color-bg)', border: '1px dashed var(--color-border)', fontSize: 12, color: 'var(--color-text-muted)', textAlign: 'center' }}>
                  No office IP rules configured — all locations allowed without tagging.
                </div>
              ) : (
                draftRules.map((rule) => (
                  <Card
                    key={rule}
                    className="flex-row ring-0"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 12px',
                      borderRadius: 8,
                      background: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      boxShadow: 'none',
                    }}
                  >
                    <span className="font-mono" style={{ fontSize: 14, color: 'var(--color-text)' }}>{rule}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => setDraftRules((prev) => prev.filter((r) => r !== rule))}
                      aria-label={`Remove IP rule ${rule}`}
                      className="text-danger hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 size={14} />
                    </Button>
                  </Card>
                ))
              )}
            </div>

            <Label
              className="cursor-pointer items-start gap-2 rounded-lg border border-border bg-page px-3 py-3 font-normal leading-normal"
            >
              <Checkbox
                checked={draftStrict}
                onCheckedChange={(checked) => setDraftStrict(checked)}
                className="mt-0.5"
              />
              <div>
                <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--color-text)' }}>
                  Strict Check-In Enforcement
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 2 }}>
                  Block check-ins from non-office IPs when rules are configured (Super Admins remain exempt). Leave unchecked to tag Remote vs Office only.
                </div>
              </div>
            </Label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
              <Button type="button" variant="outline" onClick={() => setPolicyModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingPolicy}>
                {savingPolicy ? 'Saving…' : 'Save Rules'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
