'use client';
import { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { buildUrlWithParams, pushWithLoader } from '@/lib/urlNav';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import {
  adminApi,
  AdminAttendanceResponse,
  AttendanceLog,
  AttendancePolicy,
  TeamAttendanceMember,
} from '@/lib/api';
import { useToast } from '@/components/Toast';
import Modal from '@/components/Model';
import ConfirmModal from '@/components/ConfirmModal';
import AdminPageHeader from '@/components/super-admin/AdminPageHeader';
import {
  Clock,
  Users,
  Search,
  Download,
  Shield,
  Globe,
  LogOut,
  Plus,
  X,
  RotateCcw,
} from 'lucide-react';

function formatHoursMinutes(totalMins?: number): string {
  const m = Math.max(0, totalMins || 0);
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return h > 0 ? `${h}h ${rem}m` : `${rem}m`;
}

export default function AdminAttendanceClient({
  initialData = null,
  initialUserId = '',
  initialSearch = '',
  initialStartDate = '',
  initialEndDate = '',
  initialType = 'all',
  initialPage = 1,
}: {
  initialData?: AdminAttendanceResponse | null;
  initialUserId?: string;
  initialSearch?: string;
  initialStartDate?: string;
  initialEndDate?: string;
  initialType?: 'all' | 'standard' | 'auto';
  initialPage?: number;
} = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const selectedUserId = searchParams?.get('userId') ?? initialUserId;
  const urlSearch = searchParams?.get('search') ?? initialSearch;
  const startDate = searchParams?.get('startDate') ?? initialStartDate;
  const endDate = searchParams?.get('endDate') ?? initialEndDate;
  const rawType = searchParams?.get('type') as 'all' | 'standard' | 'auto' | null;
  const shiftType: 'all' | 'standard' | 'auto' =
    rawType && ['all', 'standard', 'auto'].includes(rawType) ? rawType : initialType;
  const page = Math.max(1, Number(searchParams?.get('page') || initialPage || 1));
  const filterKey = `${selectedUserId}|${urlSearch}|${startDate}|${endDate}|${shiftType}|${page}`;

  const [data, setData] = useState<AdminAttendanceResponse | null>(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [search, setSearch] = useState(urlSearch);
  const initialHydratedKeyRef = useRef<string | null>(initialData ? filterKey : null);

  // Force clock-out confirm state
  const [clockOutTarget, setClockOutTarget] = useState<TeamAttendanceMember | null>(null);
  const [forcingClockOut, setForcingClockOut] = useState(false);

  // Office IP Policy modal state
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [policyIps, setPolicyIps] = useState<string[]>([]);
  const [policyInput, setPolicyInput] = useState('');
  const [policyStrict, setPolicyStrict] = useState(false);
  const [savingPolicy, setSavingPolicy] = useState(false);

  const updateAttendanceUrl = useCallback(
    (updates: Record<string, string | number | null | undefined>) => {
      const href = buildUrlWithParams('/admin/attendance', searchParams?.toString() || '', updates);
      pushWithLoader(router, href);
    },
    [router, searchParams]
  );

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === urlSearch.trim()) return;
    const timer = setTimeout(() => {
      updateAttendanceUrl({ search: trimmed || null, page: null });
    }, 350);
    return () => clearTimeout(timer);
  }, [search, urlSearch, updateAttendanceUrl]);

  const loadAttendance = useCallback(
    async (targetPage = page) => {
      setLoading(true);
      try {
        const res = await adminApi.getAttendance({
          userId: selectedUserId,
          search: urlSearch,
          startDate,
          endDate,
          type: shiftType,
          page: targetPage,
          limit: 25,
        });
        if (res.success) {
          setData(res);
        }
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Failed to load platform attendance', 'error');
      } finally {
        setLoading(false);
      }
    },
    [page, selectedUserId, urlSearch, startDate, endDate, shiftType, toast]
  );

  useEffect(() => {
    if (initialHydratedKeyRef.current === filterKey) {
      return;
    }
    initialHydratedKeyRef.current = null;
    const timer = setTimeout(() => {
      void loadAttendance(page);
    }, 0);
    return () => clearTimeout(timer);
  }, [filterKey, page, loadAttendance]);

  const openPolicyModal = () => {
    const pol: AttendancePolicy | undefined = data?.policy;
    setPolicyIps(pol?.allowedOfficeIps ? [...pol.allowedOfficeIps] : []);
    setPolicyStrict(Boolean(pol?.strictEnforcement));
    setPolicyInput('');
    setPolicyModalOpen(true);
  };

  const addPolicyIp = () => {
    const trimmed = policyInput.trim();
    if (!trimmed) return;
    if (!policyIps.includes(trimmed)) {
      setPolicyIps((prev) => [...prev, trimmed]);
    }
    setPolicyInput('');
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPolicy(true);
    try {
      const finalList = policyInput.trim() && !policyIps.includes(policyInput.trim())
        ? [...policyIps, policyInput.trim()]
        : policyIps;
      const res = await adminApi.updateAttendancePolicy({
        allowedOfficeIps: finalList,
        strictEnforcement: policyStrict,
      });
      if (res.success) {
        toast('Global office IP rules saved', 'success');
        setPolicyModalOpen(false);
        await loadAttendance(page);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save IP policy', 'error');
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleForceClockOut = async () => {
    if (!clockOutTarget) return;
    setForcingClockOut(true);
    try {
      const res = await adminApi.forceClockOutUser(clockOutTarget._id);
      if (res.success) {
        toast(res.message || `Clocked out ${clockOutTarget.name}`, 'success');
        setClockOutTarget(null);
        await loadAttendance(page);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to clock out user', 'error');
    } finally {
      setForcingClockOut(false);
    }
  };

  const exportAttendanceCSV = () => {
    const logs = data?.logs || [];
    if (logs.length === 0) return;
    const headers = [
      'User Name',
      'User Email',
      'Check In',
      'Check-In Server IP',
      'Check-In Reported IP',
      'Check Out',
      'Check-Out Server IP',
      'Check-Out Reported IP',
      'Duration (min)',
      'Shift Type',
    ];
    const esc = (v: string | number | null | undefined) => {
      const s = String(v ?? '');
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = logs.map((l: AttendanceLog) =>
      [
        esc(l.user?.name || ''),
        esc(l.user?.email || ''),
        esc(new Date(l.clockIn).toLocaleString('en-IN')),
        esc(l.clockInIp || '—'),
        esc(l.clockInReportedIp || '—'),
        esc(new Date(l.clockOut).toLocaleString('en-IN')),
        esc(l.clockOutIp || '—'),
        esc(l.clockOutReportedIp || '—'),
        esc(l.durationMinutes ?? 0),
        esc(l.autoClockedOut ? 'Auto 14h' : 'Standard'),
      ].join(',')
    );
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.setAttribute('download', `platform_attendance_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const resetFilters = () => {
    setSearch('');
    pushWithLoader(router, '/admin/attendance');
  };

  const logs = data?.logs || [];
  const liveUsers = data?.liveUsers || [];
  const usersDirectory = data?.usersDirectory || [];
  const summary = data?.summary;
  const pagination = data?.pagination;
  const policy = data?.policy;

  return (
    <div style={{ maxWidth: 1360, margin: '0 auto' }}>
      <AdminPageHeader
        section="User Attendance"
        title="Platform Attendance & Shift Audit"
        description="Inspect every user's live clock-in status, full shift logs, authoritative IP checks, and office CIDR enforcement."
        onRefresh={() => void loadAttendance(page)}
        refreshing={loading}
        actions={
          <>
            <button
              type="button"
              onClick={openPolicyModal}
              className="btn-ghost"
              style={{
                padding: '9px 14px',
                fontSize: 13,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                borderColor: policy?.strictEnforcement ? 'rgba(74, 222, 128, 0.35)' : undefined,
                color: policy?.strictEnforcement ? '#4ade80' : undefined,
              }}
            >
              <Shield size={14} />
              Office IP Policy ({policy?.allowedOfficeIps?.length || 0})
            </button>
            <button
              type="button"
              onClick={exportAttendanceCSV}
              disabled={logs.length === 0}
              className="btn-secondary"
              style={{
                padding: '9px 14px',
                fontSize: 13,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                opacity: logs.length === 0 ? 0.5 : 1,
              }}
            >
              <Download size={14} /> Export CSV
            </button>
          </>
        }
      />

      {/* Summary KPIs */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))',
          gap: 16,
          marginBottom: 24,
        }}
      >
        <div className="glass-panel" style={{ padding: '18px 20px', borderRadius: 16 }}>
          <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>
            Currently Clocked In
          </div>
          <div style={{ fontSize: 26, fontWeight: 700, color: '#4ade80', marginTop: 6 }}>
            {summary?.currentlyClockedInCount ?? 0}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
            Active shifts across {usersDirectory.length} users
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '18px 20px', borderRadius: 16 }}>
          <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>
            Filtered Shifts
          </div>
          <div style={{ fontSize: 26, fontWeight: 700, color: 'var(--text-primary)', marginTop: 6 }}>
            {(summary?.totalLogs ?? 0).toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
            Matching completed records
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '18px 20px', borderRadius: 16 }}>
          <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>
            Total Logged Hours
          </div>
          <div style={{ fontSize: 26, fontWeight: 700, color: '#38bdf8', marginTop: 6 }}>
            {formatHoursMinutes(summary?.totalMinutes)}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
            Cumulative filtered duration
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '18px 20px', borderRadius: 16 }}>
          <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>
            Auto 14h Clock-Outs
          </div>
          <div style={{ fontSize: 26, fontWeight: 700, color: '#fbbf24', marginTop: 6 }}>
            {summary?.autoClockOutCount ?? 0}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
            Shifts capped automatically at 14h
          </div>
        </div>
      </div>

      {/* Live User Shift Status Board */}
      <div className="glass-panel tf-card-pad" style={{ borderRadius: 18, marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
          <h2 style={{ fontFamily: 'Fraunces, serif', fontSize: 18, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Users size={18} color="#2dd4bf" /> Live User Status ({liveUsers.length})
          </h2>
          {selectedUserId && (
            <button type="button" onClick={resetFilters} className="btn-ghost" style={{ padding: '5px 10px', fontSize: 11.5 }}>
              Show All Users
            </button>
          )}
        </div>

        {liveUsers.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
            No user accounts match the current filter.
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))',
              gap: 12,
              maxHeight: 340,
              overflowY: 'auto',
              paddingRight: 4,
            }}
          >
            {liveUsers.map((u) => {
              const activeIp = u.isClockedIn ? u.lastClockInIp : u.lastClockOutIp;
              const isSelected = selectedUserId === u._id;
              return (
                <div
                  key={u._id}
                  style={{
                    padding: 14,
                    borderRadius: 12,
                    background: isSelected ? 'rgba(45, 212, 191, 0.08)' : 'rgba(255,255,255,0.025)',
                    border: isSelected
                      ? '1px solid rgba(45, 212, 191, 0.4)'
                      : u.isClockedIn
                      ? '1px solid rgba(74, 222, 128, 0.25)'
                      : '1px solid rgba(255,255,255,0.06)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <div
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: '50%',
                          background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 13,
                          fontWeight: 600,
                          color: '#fff',
                          overflow: 'hidden',
                          flexShrink: 0,
                        }}
                      >
                        {u.avatar ? (
                          <img src={u.avatar} alt={u.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          u.name?.[0]?.toUpperCase() || 'U'
                        )}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {u.name}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {u.email}
                        </div>
                      </div>
                    </div>

                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 600,
                        padding: '3px 8px',
                        borderRadius: 999,
                        flexShrink: 0,
                        background: u.isClockedIn ? 'rgba(74, 222, 128, 0.14)' : 'rgba(148, 163, 184, 0.1)',
                        color: u.isClockedIn ? '#4ade80' : 'var(--text-muted)',
                        border: u.isClockedIn ? '1px solid rgba(74, 222, 128, 0.3)' : '1px solid rgba(255,255,255,0.08)',
                      }}
                    >
                      {u.isClockedIn ? '● Clocked In' : 'Clocked Out'}
                    </span>
                  </div>

                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div>
                      {u.isClockedIn && u.lastClockIn
                        ? `Since ${new Date(u.lastClockIn).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`
                        : u.lastClockOut
                        ? `Last out ${new Date(u.lastClockOut).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`
                        : 'No clock-in recorded'}
                    </div>
                    {activeIp && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontFamily: 'DM Mono, monospace', fontSize: 11, color: '#38bdf8' }}>
                          {activeIp}
                        </span>
                        {u.policyAllowed === true && (
                          <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 5, background: 'rgba(74, 222, 128, 0.12)', color: '#4ade80' }}>
                            In Office
                          </span>
                        )}
                        {u.policyAllowed === false && (
                          <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 5, background: 'rgba(248, 113, 113, 0.12)', color: '#f87171' }}>
                            Outside IP
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 'auto', paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                    <Link
                      href={buildUrlWithParams('/admin/attendance', searchParams?.toString() || '', {
                        userId: isSelected ? null : u._id,
                        page: null,
                      })}
                      className="btn-ghost"
                      style={{ textDecoration: 'none', padding: '4px 10px', fontSize: 11, display: 'inline-flex', alignItems: 'center' }}
                    >
                      {isSelected ? 'Clear Filter' : 'Filter User Logs'}
                    </Link>

                    {u.isClockedIn && (
                      <button
                        type="button"
                        onClick={() => setClockOutTarget(u)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: 7,
                          fontSize: 11,
                          fontWeight: 600,
                          border: '1px solid rgba(248, 113, 113, 0.35)',
                          background: 'rgba(239, 68, 68, 0.12)',
                          color: '#fca5a5',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <LogOut size={11} /> Force Clock Out
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Attendance Shift Logs Table */}
      <div className="glass-panel tf-card-pad" style={{ borderRadius: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
          <h2 style={{ fontFamily: 'Fraunces, serif', fontSize: 18, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Clock size={18} color="#38bdf8" /> Completed Shift Logs
          </h2>

          {/* Filter controls */}
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ position: 'relative', minWidth: 200 }}>
              <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                placeholder="Search user or IP…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ paddingLeft: 30, paddingTop: 7, paddingBottom: 7, fontSize: 12.5, width: 210 }}
              />
            </div>

            <select
              value={selectedUserId}
              onChange={(e) => updateAttendanceUrl({ userId: e.target.value || null, page: null })}
              aria-label="Filter by user"
              style={{ width: 'auto', padding: '7px 10px', fontSize: 12.5 }}
            >
              <option value="">All Users</option>
              {usersDirectory.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </select>

            <input
              type="date"
              value={startDate}
              onChange={(e) => updateAttendanceUrl({ startDate: e.target.value || null, page: null })}
              aria-label="Start date"
              style={{ width: 'auto', padding: '6px 10px', fontSize: 12 }}
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => updateAttendanceUrl({ endDate: e.target.value || null, page: null })}
              aria-label="End date"
              style={{ width: 'auto', padding: '6px 10px', fontSize: 12 }}
            />

            <select
              value={shiftType}
              onChange={(e) =>
                updateAttendanceUrl({ type: e.target.value === 'all' ? null : e.target.value, page: null })
              }
              aria-label="Filter by shift type"
              style={{ width: 'auto', padding: '7px 10px', fontSize: 12.5 }}
            >
              <option value="all">All Types</option>
              <option value="standard">Standard</option>
              <option value="auto">Auto Clock-Out (14h)</option>
            </select>

            {(selectedUserId || search || startDate || endDate || shiftType !== 'all') && (
              <button
                type="button"
                onClick={resetFilters}
                className="btn-ghost"
                style={{ padding: '7px 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <RotateCcw size={12} /> Reset
              </button>
            )}
          </div>
        </div>

        <SmoothFilterContainer filterKey={filterKey} loading={loading}>
          {logs.length === 0 ? (
            <div style={{ padding: '44px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
              <Clock size={30} style={{ margin: '0 auto 10px', opacity: 0.35 }} />
              <div>{loading ? 'Loading attendance logs…' : 'No attendance records match your filters.'}</div>
            </div>
          ) : (
            <>
              <div className="tf-scroll-x">
              <table style={{ width: '100%', minWidth: 960, borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '11px 12px' }}>User</th>
                    <th style={{ padding: '11px 12px' }}>Check In</th>
                    <th style={{ padding: '11px 12px' }}>Check-In IP</th>
                    <th style={{ padding: '11px 12px' }}>Check Out</th>
                    <th style={{ padding: '11px 12px' }}>Check-Out IP</th>
                    <th style={{ padding: '11px 12px' }}>Duration</th>
                    <th style={{ padding: '11px 12px' }}>Type</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log._id} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                      <td style={{ padding: '12px' }}>
                        {log.user?._id ? (
                          <Link
                            href={buildUrlWithParams('/admin/attendance', searchParams?.toString() || '', {
                              userId: log.user._id,
                              page: null,
                            })}
                            style={{ textDecoration: 'none', textAlign: 'left', display: 'block' }}
                          >
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: 13 }}>
                              {log.user?.name || 'User'}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{log.user?.email}</div>
                          </Link>
                        ) : (
                          <div>
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: 13 }}>
                              {log.user?.name || 'User'}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{log.user?.email}</div>
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '12px', color: 'var(--text-secondary)', fontSize: 12, whiteSpace: 'nowrap' }}>
                        {new Date(log.clockIn).toLocaleString('en-IN')}
                      </td>
                      <td style={{ padding: '12px' }}>
                        {log.clockInIp ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-start' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: 'DM Mono, monospace', fontSize: 11.5, color: '#38bdf8' }}>
                              <Globe size={11} /> {log.clockInIp}
                            </span>
                            {log.clockInPolicyAllowed === false && (
                              <span style={{ fontSize: 10, color: '#f87171', background: 'rgba(248,113,113,0.1)', padding: '1px 5px', borderRadius: 4 }}>
                                Outside IP
                              </span>
                            )}
                            {log.clockInReportedIp && log.clockInReportedIp !== log.clockInIp && (
                              <span style={{ fontSize: 10, color: '#fbbf24' }}>Reported: {log.clockInReportedIp}</span>
                            )}
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                      <td style={{ padding: '12px', color: 'var(--text-secondary)', fontSize: 12, whiteSpace: 'nowrap' }}>
                        {new Date(log.clockOut).toLocaleString('en-IN')}
                      </td>
                      <td style={{ padding: '12px' }}>
                        {log.clockOutIp ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-start' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: 'DM Mono, monospace', fontSize: 11.5, color: '#38bdf8' }}>
                              <Globe size={11} /> {log.clockOutIp}
                            </span>
                            {log.clockOutPolicyAllowed === false && (
                              <span style={{ fontSize: 10, color: '#f87171', background: 'rgba(248,113,113,0.1)', padding: '1px 5px', borderRadius: 4 }}>
                                Outside IP
                              </span>
                            )}
                            {log.clockOutReportedIp && log.clockOutReportedIp !== log.clockOutIp && (
                              <span style={{ fontSize: 10, color: '#fbbf24' }}>Reported: {log.clockOutReportedIp}</span>
                            )}
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                      <td style={{ padding: '12px', fontWeight: 600, color: '#4ade80', whiteSpace: 'nowrap' }}>
                        {formatHoursMinutes(log.durationMinutes)}
                      </td>
                      <td style={{ padding: '12px' }}>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: '2px 8px',
                            borderRadius: 6,
                            background: log.autoClockedOut ? 'rgba(251, 191, 36, 0.14)' : 'rgba(56, 189, 248, 0.12)',
                            color: log.autoClockedOut ? '#fbbf24' : '#7dd3fc',
                          }}
                        >
                          {log.autoClockedOut ? 'Auto 14h' : 'Standard'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {pagination && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginTop: 18, paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Page {pagination.page} of {pagination.totalPages} • {pagination.total.toLocaleString('en-IN')} shifts
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  {pagination.page <= 1 ? (
                    <span
                      className="btn-ghost"
                      style={{ padding: '6px 12px', fontSize: 12, opacity: 0.45, pointerEvents: 'none' }}
                    >
                      Previous
                    </span>
                  ) : (
                    <Link
                      href={buildUrlWithParams('/admin/attendance', searchParams?.toString() || '', {
                        page: pagination.page - 1 <= 1 ? null : pagination.page - 1,
                      })}
                      className="btn-ghost"
                      style={{ textDecoration: 'none', padding: '6px 12px', fontSize: 12 }}
                    >
                      Previous
                    </Link>
                  )}
                  {pagination.page >= pagination.totalPages ? (
                    <span
                      className="btn-ghost"
                      style={{ padding: '6px 12px', fontSize: 12, opacity: 0.45, pointerEvents: 'none' }}
                    >
                      Next
                    </span>
                  ) : (
                    <Link
                      href={buildUrlWithParams('/admin/attendance', searchParams?.toString() || '', {
                        page: pagination.page + 1,
                      })}
                      className="btn-ghost"
                      style={{ textDecoration: 'none', padding: '6px 12px', fontSize: 12 }}
                    >
                      Next
                    </Link>
                  )}
                </div>
              </div>
            )}
            </>
          )}
        </SmoothFilterContainer>
      </div>

      {/* Global Office IP & Subnet Policy Modal */}
      {policyModalOpen && (
        <Modal title="Global Office IP & CIDR Policy" onClose={() => setPolicyModalOpen(false)} width={520}>
          <form onSubmit={handleSavePolicy}>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5, margin: '0 0 16px' }}>
              Configure allowed office IPv4/IPv6 addresses or CIDR subnets (e.g. <code>203.0.113.0/24</code>). Enable strict enforcement to block employee clock-ins from outside networks.
            </p>

            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <input
                type="text"
                placeholder="Enter IP or CIDR (e.g. 103.211.17.206)"
                value={policyInput}
                onChange={(e) => setPolicyInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addPolicyIp();
                  }
                }}
              />
              <button
                type="button"
                onClick={addPolicyIp}
                className="btn-secondary"
                style={{ padding: '0 14px', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <Plus size={14} /> Add
              </button>
            </div>

            {policyIps.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 16 }}>
                {policyIps.map((rule) => (
                  <span
                    key={rule}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '4px 10px',
                      borderRadius: 8,
                      fontSize: 12,
                      fontFamily: 'DM Mono, monospace',
                      background: 'rgba(56, 189, 248, 0.12)',
                      color: '#7dd3fc',
                      border: '1px solid rgba(56, 189, 248, 0.25)',
                    }}
                  >
                    {rule}
                    <button
                      type="button"
                      onClick={() => setPolicyIps((prev) => prev.filter((r) => r !== rule))}
                      style={{ background: 'none', border: 'none', color: '#7dd3fc', cursor: 'pointer', padding: 0, display: 'flex' }}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 13, color: 'var(--text-primary)', marginBottom: 24 }}>
              <input
                type="checkbox"
                checked={policyStrict}
                onChange={(e) => setPolicyStrict(e.target.checked)}
                style={{ width: 16, height: 16, margin: 0, accentColor: '#4ade80' }}
              />
              <span>Enforce strict check-in restriction (block outside-office IPs)</span>
            </label>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-ghost" onClick={() => setPolicyModalOpen(false)} style={{ padding: '10px 18px' }}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={savingPolicy} style={{ padding: '10px 22px' }}>
                {savingPolicy ? 'Saving…' : 'Save Policy'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Confirm Force Clock Out */}
      <ConfirmModal
        isOpen={Boolean(clockOutTarget)}
        title="Force Clock Out User"
        confirmText="Clock Out User"
        variant="warning"
        iconType="alert"
        hideDeletePolicyHint
        isLoading={forcingClockOut}
        onClose={() => setClockOutTarget(null)}
        onConfirm={handleForceClockOut}
        message={
          <>
            End the active shift for <strong style={{ color: 'var(--text-primary)' }}>{clockOutTarget?.name}</strong> ({clockOutTarget?.email})?
            Their logged shift duration will be recorded cleanly in Attendance History.
          </>
        }
      />
    </div>
  );
}
