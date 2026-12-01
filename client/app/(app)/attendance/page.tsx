'use client';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import {
  authApi,
  dashboardApi,
  fetchClientIp,
  AttendanceLog,
  TeamAttendanceMember,
} from '@/lib/api';
import Sidebar from '@/components/Sidebar';
import { DashboardSkeleton } from '@/components/Skeletons';
import { useToast } from '@/components/Toast';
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

export default function AttendancePage() {
  const { user, setUser, loading: authLoading } = useAuth();
  const router = useRouter();
  const toast = useToast();

  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [teamAttendance, setTeamAttendance] = useState<TeamAttendanceMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [clockBusy, setClockBusy] = useState(false);
  const [detectedIp, setDetectedIp] = useState<string | null>(null);
  const [scope, setScope] = useState<'all' | 'mine'>('all');
  const [search, setSearch] = useState('');
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login');
    }
  }, [authLoading, user, router]);

  const loadAttendance = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await dashboardApi.getAttendanceLogs();
      setLogs(res.logs || []);
      setTeamAttendance(res.teamAttendance || []);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load attendance data', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    dashboardApi
      .getAttendanceLogs()
      .then((res) => {
        if (!active) return;
        setLogs(res.logs || []);
        setTeamAttendance(res.teamAttendance || []);
      })
      .catch((err) => {
        if (active) {
          toast(err instanceof Error ? err.message : 'Failed to load attendance data', 'error');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    fetchClientIp().then((ip) => {
      if (active && ip) setDetectedIp(ip);
    });

    return () => {
      active = false;
    };
  }, [user, toast]);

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
        await loadAttendance();
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update check-in status', 'error');
    } finally {
      setClockBusy(false);
    }
  };

  const liveElapsedMs =
    user?.isClockedIn && user?.lastClockIn
      ? Math.max(0, now - new Date(user.lastClockIn).getTime())
      : 0;

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (scope === 'mine' && user && log.user?._id !== user._id) return false;
      if (!q) return true;
      const nameMatch = log.user?.name?.toLowerCase().includes(q);
      const emailMatch = log.user?.email?.toLowerCase().includes(q);
      const inIpMatch = log.clockInIp?.toLowerCase().includes(q);
      const outIpMatch = log.clockOutIp?.toLowerCase().includes(q);
      return Boolean(nameMatch || emailMatch || inIpMatch || outIpMatch);
    });
  }, [logs, scope, user, search]);

  const stats = useMemo(() => {
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const todayTs = startOfToday.getTime();

    let myTodayMins = 0;
    let totalMinutes = 0;

    for (const log of logs) {
      totalMinutes += log.durationMinutes || 0;
      if (user && log.user?._id === user._id && new Date(log.clockIn).getTime() >= todayTs) {
        myTodayMins += log.durationMinutes || 0;
      }
    }

    if (user?.isClockedIn && user?.lastClockIn && new Date(user.lastClockIn).getTime() >= todayTs) {
      myTodayMins += Math.floor(liveElapsedMs / 60000);
    }

    const activeMembers = teamAttendance.filter((m) => m.isClockedIn).length;

    return {
      myTodayMins,
      totalMinutes,
      activeMembers,
      totalTeam: teamAttendance.length,
      totalShifts: logs.length,
    };
  }, [logs, teamAttendance, user, now, liveElapsedMs]);

  const exportAttendanceCSV = () => {
    if (filteredLogs.length === 0) return;

    const headers = [
      'User Name',
      'User Email',
      'Check In',
      'Check-In Server IP',
      'Check-In Client IP',
      'Check Out',
      'Check-Out Server IP',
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

    const rows = filteredLogs.map((log) => {
      const mins = log.durationMinutes ?? 0;
      return [
        escapeCSV(log.user?.name || 'Team Member'),
        escapeCSV(log.user?.email || 'N/A'),
        escapeCSV(new Date(log.clockIn).toLocaleString()),
        escapeCSV(log.clockInIp || '—'),
        escapeCSV(log.clockInReportedIp || '—'),
        escapeCSV(new Date(log.clockOut).toLocaleString()),
        escapeCSV(log.clockOutIp || (log.autoClockedOut ? 'Auto' : '—')),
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
              <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: 13, fontWeight: 500, color: 'var(--accent-primary)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 6 }}>
                Time & Shifts
              </p>
              <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 'clamp(26px, 4vw, 36px)', fontWeight: 400, color: 'var(--text-primary)', letterSpacing: '-0.01em', margin: 0 }}>
                Attendance
              </h1>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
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
                disabled={filteredLogs.length === 0}
                className="btn-secondary"
                style={{
                  padding: '9px 16px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13,
                  opacity: filteredLogs.length === 0 ? 0.5 : 1,
                }}
              >
                <Download size={14} />
                Export CSV
              </button>
            </div>
          </div>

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

            <div className="glass-panel" style={{ padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-secondary)' }}>Total Logged Shifts</span>
                <Calendar size={16} color="#38bdf8" />
              </div>
              <div style={{ fontFamily: 'Fraunces, serif', fontSize: 30, color: 'var(--text-primary)' }}>
                {stats.totalShifts}
              </div>
            </div>

            <div className="glass-panel" style={{ padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-secondary)' }}>Team Logged Hours</span>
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
                          <div style={{ marginTop: 4 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontFamily: 'DM Mono, monospace', color: '#38bdf8', background: 'rgba(56, 189, 248, 0.08)', padding: '1px 6px', borderRadius: 5, border: '1px solid rgba(56, 189, 248, 0.2)' }}>
                              <Globe size={10} /> {latestIp}
                            </span>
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
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14, marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Clock size={16} color="var(--accent-primary)" />
                </div>
                <div>
                  <h2 style={{ fontFamily: 'Fraunces, serif', fontSize: 20, fontWeight: 400, color: 'var(--text-primary)', margin: 0 }}>
                    Shift History & IP Audit
                  </h2>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
                    Completed check-in and check-out logs with recorded client IP addresses
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10, flex: '1 1 280px', justifyContent: 'flex-end' }}>
                <div style={{ display: 'flex', gap: 6, background: 'rgba(255,255,255,0.03)', padding: 4, borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
                  {([
                    { id: 'all', label: 'All Team' },
                    { id: 'mine', label: 'My Shifts' },
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setScope(tab.id)}
                      style={{
                        border: 'none',
                        borderRadius: 7,
                        padding: '6px 12px',
                        fontSize: 12,
                        fontWeight: 500,
                        cursor: 'pointer',
                        background: scope === tab.id ? 'rgba(129, 140, 248, 0.2)' : 'transparent',
                        color: scope === tab.id ? 'var(--text-primary)' : 'var(--text-muted)',
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div style={{ position: 'relative', flex: '1 1 180px', minWidth: 160, maxWidth: 260 }}>
                  <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter by name or IP…"
                    style={{ paddingLeft: 32, paddingTop: 7, paddingBottom: 7, fontSize: 12 }}
                  />
                </div>
              </div>
            </div>

            {filteredLogs.length === 0 ? (
              <div style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
                <CheckCircle2 size={32} style={{ margin: '0 auto 10px', opacity: 0.35 }} />
                <div>No completed shift records found yet.</div>
              </div>
            ) : (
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
                    {filteredLogs.map((log) => {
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
                                <span style={{ fontFamily: 'DM Mono, monospace', fontSize: 12, color: '#38bdf8', background: 'rgba(56,189,248,0.08)', padding: '2px 8px', borderRadius: 6, border: '1px solid rgba(56,189,248,0.2)' }}>
                                  {log.clockInIp}
                                </span>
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
                                <span style={{ fontFamily: 'DM Mono, monospace', fontSize: 12, color: '#c084fc', background: 'rgba(192,132,252,0.08)', padding: '2px 8px', borderRadius: 6, border: '1px solid rgba(192,132,252,0.2)' }}>
                                  {log.clockOutIp}
                                </span>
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
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
