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
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          fontSize: 10,
          fontWeight: 600,
          padding: '1px 6px',
          borderRadius: 5,
          background: 'rgba(74, 222, 128, 0.12)',
          color: '#4ade80',
          border: '1px solid rgba(74, 222, 128, 0.28)',
        }}
      >
        <ShieldCheck size={10} /> Office
      </span>
    );
  }
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        fontSize: 10,
        fontWeight: 600,
        padding: '1px 6px',
        borderRadius: 5,
        background: 'rgba(251, 191, 36, 0.12)',
        color: '#fbbf24',
        border: '1px solid rgba(251, 191, 36, 0.28)',
      }}
    >
      <ShieldAlert size={10} /> Remote
    </span>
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
        escapeCSV(new Date(log.clockIn).toLocaleString()),
        escapeCSV(log.clockInIp || '—'),
        escapeCSV(policyLabel(log.clockInPolicyAllowed)),
        escapeCSV(log.clockInReportedIp || '—'),
        escapeCSV(new Date(log.clockOut).toLocaleString()),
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
      <div style={{ display: 'flex', minHeight: '100vh', width: '100%', flex: 1, background: 'var(--bg-base)' }}>
        <Sidebar />
        <DashboardSkeleton />
      </div>
    );
  }

  const isClockedIn = Boolean(user?.isClockedIn);

  return (
    <div style={{ display: 'flex', minHeight: '100vh', width: '100%', flex: 1, background: 'var(--bg-base)', position: 'relative' }}>
      <Sidebar />

      <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '40px 48px', overflowX: 'clip', position: 'relative', zIndex: 1 }}>
        <div style={{ position: 'absolute', top: '-10%', left: '50%', transform: 'translateX(-50%)', width: '60vw', height: '35vw', background: 'radial-gradient(circle, rgba(74, 222, 128, 0.06) 0%, transparent 65%)', filter: 'blur(80px)', zIndex: -1, pointerEvents: 'none' }} />

        <div className="animate-fade-in">
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 28 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: 13, fontWeight: 500, color: 'var(--accent-primary)', letterSpacing: '0.08em', textTransform: 'uppercase', margin: 0 }}>
                  Time & Shifts
                </p>
                <span
                  title={sseConnected ? 'Connected to live attendance updates' : 'Reconnecting live updates'}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 11,
                    padding: '2px 8px',
                    borderRadius: 12,
                    background: sseConnected ? 'rgba(74, 222, 128, 0.1)' : 'rgba(255, 255, 255, 0.05)',
                    color: sseConnected ? '#4ade80' : 'var(--text-muted)',
                    border: `1px solid ${sseConnected ? 'rgba(74, 222, 128, 0.25)' : 'rgba(255, 255, 255, 0.08)'}`,
                  }}
                >
                  <Radio size={11} /> {sseConnected ? 'Live' : 'Syncing'}
                </span>
              </div>
              <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 'clamp(26px, 4vw, 36px)', fontWeight: 400, color: 'var(--text-primary)', letterSpacing: '-0.01em', margin: 0 }}>
                Attendance
              </h1>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              {policy.canManage && (
                <button
                  type="button"
                  onClick={openPolicyModal}
                  className="btn-ghost"
                  style={{ padding: '9px 14px', display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 13 }}
                >
                  <SlidersHorizontal size={14} />
                  Office IP Rules
                  {policy.allowedOfficeIps.length > 0 && (
                    <span style={{ fontSize: 11, padding: '1px 6px', borderRadius: 10, background: 'rgba(129, 140, 248, 0.2)', color: 'var(--accent-primary)', fontWeight: 600 }}>
                      {policy.allowedOfficeIps.length}
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => loadAttendance(true)}
                disabled={loading}
                className="btn-ghost"
                style={{ padding: '9px 14px', display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 13 }}
              >
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                Refresh
              </button>
              <button
                type="button"
                onClick={exportAttendanceCSV}
                disabled={logs.length === 0}
                className="btn-secondary"
                style={{
                  padding: '9px 16px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13,
                  opacity: logs.length === 0 ? 0.5 : 1,
                }}
              >
                <Download size={14} />
                Export CSV
              </button>
            </div>
          </div>

          {/* Office Policy Summary Banner (when configured) */}
          {policy.allowedOfficeIps.length > 0 && (
            <div
              className="glass-panel"
              style={{
                padding: '12px 18px',
                marginBottom: 20,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10,
                borderColor: 'rgba(129, 140, 248, 0.25)',
                background: 'rgba(129, 140, 248, 0.06)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 12, color: 'var(--text-secondary)' }}>
                <ShieldCheck size={15} color="var(--accent-primary)" />
                <span>
                  <strong style={{ color: 'var(--text-primary)' }}>Office IP Policy:</strong>{' '}
                  {policy.allowedOfficeIps.join(', ')}
                </span>
                <span
                  style={{
                    fontSize: 11,
                    padding: '2px 7px',
                    borderRadius: 6,
                    background: policy.strictEnforcement ? 'rgba(239, 68, 68, 0.14)' : 'rgba(56, 189, 248, 0.12)',
                    color: policy.strictEnforcement ? '#f87171' : '#38bdf8',
                    border: `1px solid ${policy.strictEnforcement ? 'rgba(239, 68, 68, 0.28)' : 'rgba(56, 189, 248, 0.25)'}`,
                  }}
                >
                  {policy.strictEnforcement ? 'Strict Check-In Block' : 'Audit Mode (Tag Only)'}
                </span>
              </div>
              {policy.canManage && (
                <button
                  type="button"
                  onClick={openPolicyModal}
                  style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontSize: 12, fontWeight: 500, cursor: 'pointer' }}
                >
                  Edit Rules
                </button>
              )}
            </div>
          )}

          {/* My Current Shift Control Card */}
          <div
            className="glass-panel tf-card-pad"
            style={{
              marginBottom: 28,
              borderColor: isClockedIn ? 'rgba(74, 222, 128, 0.35)' : 'var(--bg-border)',
              background: isClockedIn
                ? 'radial-gradient(circle at top right, rgba(74, 222, 128, 0.08), rgba(15, 15, 20, 0.55))'
                : 'var(--bg-surface)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 20 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: '1 1 280px', minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '4px 12px',
                      borderRadius: 20,
                      fontSize: 12,
                      fontWeight: 600,
                      background: isClockedIn ? 'rgba(74, 222, 128, 0.14)' : 'rgba(255, 255, 255, 0.05)',
                      color: isClockedIn ? '#4ade80' : 'var(--text-secondary)',
                      border: isClockedIn ? '1px solid rgba(74, 222, 128, 0.35)' : '1px solid rgba(255, 255, 255, 0.1)',
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: isClockedIn ? '#4ade80' : 'var(--text-muted)',
                        boxShadow: isClockedIn ? '0 0 8px #4ade80' : 'none',
                      }}
                    />
                    {isClockedIn ? 'Currently Checked In' : 'Checked Out'}
                  </span>

                  {detectedIp && (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '4px 10px',
                        borderRadius: 8,
                        fontSize: 12,
                        fontFamily: 'DM Mono, monospace',
                        background: 'rgba(56, 189, 248, 0.1)',
                        color: '#38bdf8',
                        border: '1px solid rgba(56, 189, 248, 0.25)',
                      }}
                    >
                      <Globe size={12} />
                      Your IP: {detectedIp}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: 16 }}>
                  <div style={{ fontFamily: 'DM Mono, monospace', fontSize: 'clamp(28px, 4.5vw, 38px)', fontWeight: 500, color: 'var(--text-primary)', letterSpacing: '0.02em' }}>
                    {isClockedIn ? formatLiveElapsed(liveElapsedMs) : '00:00:00'}
                  </div>
                  <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                    Auto-cap safeguard applies at 14h
                  </span>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 12, color: 'var(--text-secondary)' }}>
                  {user?.lastClockIn && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <LogIn size={13} color="#4ade80" />
                      Last Check-In: <strong style={{ color: 'var(--text-primary)' }}>{new Date(user.lastClockIn).toLocaleString()}</strong>
                      {user.lastClockInIp && (
                        <code style={{ fontFamily: 'DM Mono, monospace', color: '#38bdf8', background: 'rgba(56,189,248,0.1)', padding: '1px 6px', borderRadius: 5 }}>
                          {user.lastClockInIp}
                        </code>
                      )}
                    </span>
                  )}
                  {user?.lastClockOut && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <LogOut size={13} color="var(--text-muted)" />
                      Last Check-Out: <strong style={{ color: 'var(--text-primary)' }}>{new Date(user.lastClockOut).toLocaleString()}</strong>
                      {user.lastClockOutIp && (
                        <code style={{ fontFamily: 'DM Mono, monospace', color: '#c084fc', background: 'rgba(192,132,252,0.1)', padding: '1px 6px', borderRadius: 5 }}>
                          {user.lastClockOutIp}
                        </code>
                      )}
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={handleClockToggle}
                disabled={clockBusy}
                className={isClockedIn ? 'btn-secondary' : 'btn-primary'}
                style={{
                  padding: '13px 26px',
                  fontSize: 14,
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 10,
                  borderRadius: 12,
                  cursor: clockBusy ? 'wait' : 'pointer',
                  background: isClockedIn
                    ? 'linear-gradient(135deg, rgba(239, 68, 68, 0.2), rgba(220, 38, 38, 0.12))'
                    : undefined,
                  borderColor: isClockedIn ? 'rgba(239, 68, 68, 0.45)' : undefined,
                  color: isClockedIn ? '#fca5a5' : undefined,
                }}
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
              </button>
            </div>
          </div>

          {/* Metrics Row */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 18, marginBottom: 28 }}>
            <div className="glass-panel" style={{ padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-secondary)' }}>My Time Today</span>
                <Timer size={16} color="#4ade80" />
              </div>
              <div style={{ fontFamily: 'Fraunces, serif', fontSize: 30, color: 'var(--text-primary)' }}>
                {formatDurationMinutes(stats.myTodayMins)}
              </div>
            </div>

            <div className="glass-panel" style={{ padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-secondary)' }}>Active Team Now</span>
                <Users size={16} color="var(--accent-primary)" />
              </div>
              <div style={{ fontFamily: 'Fraunces, serif', fontSize: 30, color: 'var(--text-primary)' }}>
                {stats.activeMembers}
                <span style={{ fontSize: 15, color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif' }}> / {stats.totalTeam}</span>
              </div>
            </div>

            <div className={`glass-panel tf-filter-stage ${filtering ? 'is-loading' : ''}`} style={{ padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-secondary)' }}>Matching Shifts</span>
                <Calendar size={16} color="#38bdf8" />
              </div>
              <div style={{ fontFamily: 'Fraunces, serif', fontSize: 30, color: 'var(--text-primary)' }}>
                {stats.totalShifts}
              </div>
            </div>

            <div className={`glass-panel tf-filter-stage ${filtering ? 'is-loading' : ''}`} style={{ padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-secondary)' }}>Filtered Hours</span>
                <ShieldCheck size={16} color="var(--accent-secondary)" />
              </div>
              <div style={{ fontFamily: 'Fraunces, serif', fontSize: 30, color: 'var(--text-primary)' }}>
                {formatDurationMinutes(stats.totalMinutes)}
              </div>
            </div>
          </div>

          {/* Live Team Presence Grid */}
          {teamAttendance.length > 0 && (
            <div className="glass-panel tf-card-pad" style={{ marginBottom: 28 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Users size={16} color="var(--accent-primary)" />
                </div>
                <div>
                  <h2 style={{ fontFamily: 'Fraunces, serif', fontSize: 20, fontWeight: 400, color: 'var(--text-primary)', margin: 0 }}>
                    Team Live Status
                  </h2>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
                    Real-time check-in state and latest network IP across your workspaces
                  </p>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))', gap: 14 }}>
                {teamAttendance.map((member) => {
                  const latestIp = member.isClockedIn ? member.lastClockInIp : (member.lastClockOutIp || member.lastClockInIp);
                  return (
                    <div
                      key={member._id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: 14,
                        background: 'rgba(255,255,255,0.02)',
                        borderRadius: 12,
                        border: member.isClockedIn ? '1px solid rgba(74, 222, 128, 0.25)' : '1px solid rgba(255,255,255,0.05)',
                      }}
                    >
                      <div style={{ position: 'relative', flexShrink: 0 }}>
                        <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, color: '#fff', fontWeight: 600, overflow: 'hidden' }}>
                          {member.avatar ? (
                            <img src={member.avatar} alt={member.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            member.name?.[0]?.toUpperCase() || 'U'
                          )}
                        </div>
                        <span
                          style={{
                            position: 'absolute',
                            bottom: -2,
                            right: -2,
                            width: 12,
                            height: 12,
                            borderRadius: '50%',
                            background: member.isClockedIn ? '#4ade80' : 'var(--text-muted)',
                            border: '2px solid #0a0a0f',
                            boxShadow: member.isClockedIn ? '0 0 8px #4ade80' : 'none',
                          }}
                        />
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14, color: 'var(--text-primary)', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {member.name}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {member.isClockedIn
                            ? `In at ${member.lastClockIn ? new Date(member.lastClockIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Unknown'}`
                            : member.lastClockOut
                            ? `Out at ${new Date(member.lastClockOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                            : 'Offline'}
                        </div>
                        {latestIp && (
                          <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 5 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontFamily: 'DM Mono, monospace', color: '#38bdf8', background: 'rgba(56, 189, 248, 0.08)', padding: '1px 6px', borderRadius: 5, border: '1px solid rgba(56, 189, 248, 0.2)' }}>
                              <Globe size={10} /> {latestIp}
                            </span>
                            {renderPolicyPill(member.policyAllowed)}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Attendance Logs History */}
          <div className="glass-panel tf-card-pad">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14, marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Clock size={16} color="var(--accent-primary)" />
                </div>
                <div>
                  <h2 style={{ fontFamily: 'Fraunces, serif', fontSize: 20, fontWeight: 400, color: 'var(--text-primary)', margin: 0 }}>
                    Shift History & IP Audit
                  </h2>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
                    Completed check-in and check-out logs with recorded IPs and policy compliance
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10, flex: '1 1 280px', justifyContent: 'flex-end' }}>
                <div style={{ display: 'flex', gap: 6, background: 'rgba(255,255,255,0.03)', padding: 4, borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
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
                        borderRadius: 7,
                        padding: '6px 12px',
                        fontSize: 12,
                        fontWeight: 500,
                        cursor: 'pointer',
                        background: scope === tab.id ? 'rgba(129, 140, 248, 0.2)' : 'transparent',
                        color: scope === tab.id ? 'var(--text-primary)' : 'var(--text-muted)',
                        display: 'inline-flex',
                        alignItems: 'center',
                      }}
                    >
                      {tab.label}
                    </Link>
                  ))}
                </div>

                <div style={{ position: 'relative', flex: '1 1 180px', minWidth: 160, maxWidth: 260 }}>
                  <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter by name or IP…"
                    aria-label="Filter attendance logs by name or IP"
                    style={{ paddingLeft: 32, paddingTop: 7, paddingBottom: 7, fontSize: 12 }}
                  />
                </div>
              </div>
            </div>

            {/* Date-Range Filter Bar */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, padding: '10px 12px', marginBottom: 18, borderRadius: 10, background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Range:</span>
                {([
                  { id: 'all', label: 'All' },
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: '7 Days' },
                  { id: '30d', label: '30 Days' },
                ] as const).map((preset) => (
                  <Link
                    key={preset.id}
                    href={getPresetHref(preset.id)}
                    style={{
                      textDecoration: 'none',
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontSize: 12,
                      cursor: 'pointer',
                      border: '1px solid rgba(255,255,255,0.08)',
                      background: 'rgba(255,255,255,0.03)',
                      color: 'var(--text-secondary)',
                      display: 'inline-flex',
                      alignItems: 'center',
                    }}
                  >
                    {preset.label}
                  </Link>
                ))}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary)' }}>
                  From
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => updateAttendanceUrl({ startDate: e.target.value || null, page: null })}
                    style={{ width: 'auto', padding: '5px 8px', fontSize: 12 }}
                  />
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary)' }}>
                  To
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => updateAttendanceUrl({ endDate: e.target.value || null, page: null })}
                    style={{ width: 'auto', padding: '5px 8px', fontSize: 12 }}
                  />
                </label>
                {(startDate || endDate) && (
                  <Link
                    href={getPresetHref('all')}
                    style={{ textDecoration: 'none', color: 'var(--accent-primary)', fontSize: 12, cursor: 'pointer', padding: '4px 6px' }}
                  >
                    Clear
                  </Link>
                )}
              </div>
            </div>

            <SmoothFilterContainer filterKey={filterKey} loading={filtering}>
              {logs.length === 0 ? (
                <div style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
                  <CheckCircle2 size={32} style={{ margin: '0 auto 10px', opacity: 0.35 }} />
                  <div>{filtering ? 'Loading matching shift records…' : 'No completed shift records match your current filters.'}</div>
                </div>
              ) : (
                <>
                  <div className="tf-scroll-x">
                  <table style={{ width: '100%', minWidth: 880, borderCollapse: 'collapse', fontSize: 13, fontFamily: 'Outfit, sans-serif' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', color: 'var(--text-secondary)', textAlign: 'left' }}>
                        <th style={{ padding: '12px 14px', fontWeight: 500 }}>Team Member</th>
                        <th style={{ padding: '12px 14px', fontWeight: 500 }}>Check In</th>
                        <th style={{ padding: '12px 14px', fontWeight: 500 }}>Check-In IP</th>
                        <th style={{ padding: '12px 14px', fontWeight: 500 }}>Check Out</th>
                        <th style={{ padding: '12px 14px', fontWeight: 500 }}>Check-Out IP</th>
                        <th style={{ padding: '12px 14px', fontWeight: 500 }}>Duration</th>
                        <th style={{ padding: '12px 14px', fontWeight: 500, textAlign: 'right' }}>Type</th>
                      </tr>
                    </thead>
                    <tbody>
                      {logs.map((log) => {
                        const userName = log.user?.name || 'Team Member';
                        const userInitial = userName[0]?.toUpperCase() || 'U';
                        return (
                          <tr key={log._id} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                            <td style={{ padding: '12px 14px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 600, flexShrink: 0, overflow: 'hidden' }}>
                                  {log.user?.avatar ? (
                                    <img src={log.user.avatar} alt={userName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                  ) : (
                                    userInitial
                                  )}
                                </div>
                                <div>
                                  <div style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{userName}</div>
                                  {log.user?.email && <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>{log.user.email}</div>}
                                </div>
                              </div>
                            </td>
                            <td style={{ padding: '12px 14px', color: 'var(--text-secondary)', fontSize: 12 }}>
                              {new Date(log.clockIn).toLocaleString()}
                            </td>
                            <td style={{ padding: '12px 14px' }}>
                              {log.clockInIp ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-start' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                                    <span style={{ fontFamily: 'DM Mono, monospace', fontSize: 12, color: '#38bdf8', background: 'rgba(56,189,248,0.08)', padding: '2px 8px', borderRadius: 6, border: '1px solid rgba(56,189,248,0.2)' }}>
                                      {log.clockInIp}
                                    </span>
                                    {renderPolicyPill(log.clockInPolicyAllowed)}
                                  </div>
                                  {log.clockInReportedIp && log.clockInReportedIp !== log.clockInIp && (
                                    <span style={{ fontFamily: 'DM Mono, monospace', fontSize: 10, color: 'var(--text-muted)' }}>
                                      Client: {log.clockInReportedIp}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span style={{ color: 'var(--text-muted)' }}>—</span>
                              )}
                            </td>
                            <td style={{ padding: '12px 14px', color: 'var(--text-secondary)', fontSize: 12 }}>
                              {new Date(log.clockOut).toLocaleString()}
                            </td>
                            <td style={{ padding: '12px 14px' }}>
                              {log.clockOutIp ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-start' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                                    <span style={{ fontFamily: 'DM Mono, monospace', fontSize: 12, color: '#c084fc', background: 'rgba(192,132,252,0.08)', padding: '2px 8px', borderRadius: 6, border: '1px solid rgba(192,132,252,0.2)' }}>
                                      {log.clockOutIp}
                                    </span>
                                    {renderPolicyPill(log.clockOutPolicyAllowed)}
                                  </div>
                                  {log.clockOutReportedIp && log.clockOutReportedIp !== log.clockOutIp && (
                                    <span style={{ fontFamily: 'DM Mono, monospace', fontSize: 10, color: 'var(--text-muted)' }}>
                                      Client: {log.clockOutReportedIp}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span style={{ color: 'var(--text-muted)' }}>—</span>
                              )}
                            </td>
                            <td style={{ padding: '12px 14px', color: 'var(--text-primary)', fontWeight: 600 }}>
                              {formatDurationMinutes(log.durationMinutes ?? 0)}
                            </td>
                            <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                              {log.autoClockedOut ? (
                                <span style={{ display: 'inline-flex', alignItems: 'center', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 500, background: 'rgba(251, 191, 36, 0.1)', color: '#fbbf24', border: '1px solid rgba(251, 191, 36, 0.2)' }}>
                                  Auto (14h cap)
                                </span>
                              ) : (
                                <span style={{ display: 'inline-flex', alignItems: 'center', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 500, background: 'rgba(74, 222, 128, 0.1)', color: '#4ade80', border: '1px solid rgba(74, 222, 128, 0.2)' }}>
                                  Standard
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Bar */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginTop: 18, paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: 'var(--text-muted)' }}>
                    <span>
                      Page <strong style={{ color: 'var(--text-primary)' }}>{pagination.page}</strong> of{' '}
                      <strong style={{ color: 'var(--text-primary)' }}>{pagination.totalPages}</strong> ({pagination.total} shifts)
                    </span>
                    <select
                      aria-label="Rows per page"
                      value={limit}
                      onChange={(e) => updateAttendanceUrl({ limit: Number(e.target.value), page: null })}
                      style={{ width: 'auto', padding: '4px 8px', fontSize: 12 }}
                    >
                      <option value={10}>10 / page</option>
                      <option value={25}>25 / page</option>
                      <option value={50}>50 / page</option>
                    </select>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {pagination.page <= 1 ? (
                      <span
                        className="btn-ghost"
                        style={{ padding: '6px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4, opacity: 0.4, pointerEvents: 'none' }}
                      >
                        <ChevronLeft size={14} /> Previous
                      </span>
                    ) : (
                      <Link
                        href={buildUrlWithParams('/attendance', searchParams?.toString() || '', { page: pagination.page - 1 })}
                        className="btn-ghost"
                        style={{ textDecoration: 'none', padding: '6px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        <ChevronLeft size={14} /> Previous
                      </Link>
                    )}
                    {pagination.page >= pagination.totalPages ? (
                      <span
                        className="btn-ghost"
                        style={{ padding: '6px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4, opacity: 0.4, pointerEvents: 'none' }}
                      >
                        Next <ChevronRight size={14} />
                      </span>
                    ) : (
                      <Link
                        href={buildUrlWithParams('/attendance', searchParams?.toString() || '', { page: pagination.page + 1 })}
                        className="btn-ghost"
                        style={{ textDecoration: 'none', padding: '6px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        Next <ChevronRight size={14} />
                      </Link>
                    )}
                  </div>
                </div>
                </>
              )}
            </SmoothFilterContainer>
          </div>
        </div>
      </main>

      {/* Office IP / Subnet Policy Modal */}
      {policyModalOpen && (
        <Modal title="Workspace Office IP & Subnet Rules" onClose={() => setPolicyModalOpen(false)} width={520}>
          <form onSubmit={savePolicy} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0 }}>
              Add allowed office IPv4/IPv6 addresses or CIDR subnets (e.g.{' '}
              <code style={{ fontFamily: 'DM Mono, monospace', color: '#38bdf8' }}>103.211.17.206</code>,{' '}
              <code style={{ fontFamily: 'DM Mono, monospace', color: '#38bdf8' }}>192.168.1.0/24</code>, or{' '}
              <code style={{ fontFamily: 'DM Mono, monospace', color: '#38bdf8' }}>2409:40e3::/32</code>).
            </p>

            <div style={{ display: 'flex', gap: 8 }}>
              <input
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
                style={{ flex: 1, fontSize: 13, fontFamily: 'DM Mono, monospace' }}
              />
              <button
                type="button"
                className="btn-secondary"
                onClick={() => addRule()}
                style={{ padding: '8px 14px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <Plus size={14} /> Add
              </button>
            </div>

            {detectedIp && !draftRules.includes(detectedIp) && (
              <div>
                <button
                  type="button"
                  onClick={() => addRule(detectedIp)}
                  className="btn-ghost"
                  style={{ fontSize: 12, padding: '5px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <Globe size={12} color="#38bdf8" />
                  Add my current IP ({detectedIp})
                </button>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 180, overflowY: 'auto' }}>
              {draftRules.length === 0 ? (
                <div style={{ padding: 14, borderRadius: 8, background: 'rgba(255,255,255,0.02)', border: '1px dashed rgba(255,255,255,0.1)', fontSize: 12, color: 'var(--text-muted)', textAlign: 'center' }}>
                  No office IP rules configured — all locations allowed without tagging.
                </div>
              ) : (
                draftRules.map((rule) => (
                  <div
                    key={rule}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 12px',
                      borderRadius: 8,
                      background: 'rgba(255,255,255,0.03)',
                      border: '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    <span style={{ fontFamily: 'DM Mono, monospace', fontSize: 13, color: '#38bdf8' }}>{rule}</span>
                    <button
                      type="button"
                      onClick={() => setDraftRules((prev) => prev.filter((r) => r !== rule))}
                      aria-label={`Remove IP rule ${rule}`}
                      style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', display: 'inline-flex', padding: 4 }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 10,
                background: 'rgba(255,255,255,0.02)',
                border: '1px solid rgba(255,255,255,0.06)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={draftStrict}
                onChange={(e) => setDraftStrict(e.target.checked)}
                style={{ width: 'auto', marginTop: 2 }}
              />
              <div>
                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>
                  Strict Check-In Enforcement
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                  Block check-ins from non-office IPs when rules are configured (Super Admins remain exempt). Leave unchecked to tag Remote vs Office only.
                </div>
              </div>
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
              <button type="button" className="btn-ghost" onClick={() => setPolicyModalOpen(false)} style={{ padding: '8px 16px', fontSize: 13 }}>
                Cancel
              </button>
              <button type="submit" disabled={savingPolicy} className="btn-primary" style={{ padding: '8px 18px', fontSize: 13 }}>
                {savingPolicy ? 'Saving…' : 'Save Rules'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
