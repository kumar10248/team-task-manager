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
import { useAdminCan } from '@/lib/useAdminCan';
import Modal from '@/components/Model';
import ConfirmModal from '@/components/ConfirmModal';
import AdminPageHeader from '@/components/super-admin/AdminPageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from '@/components/ui/empty';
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
  const can = useAdminCan();
  const canManage = can('attendance', 'update');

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
    <div className="mx-auto max-w-[97.1429rem]">
      <AdminPageHeader
        section="User Attendance"
        title="Platform Attendance & Shift Audit"
        description="Inspect every user's live clock-in status, full shift logs, authoritative IP checks, and office CIDR enforcement."
        onRefresh={() => void loadAttendance(page)}
        refreshing={loading}
        actions={
          <>
            {canManage && (
              <Button
                type="button"
                variant="outline"
                onClick={openPolicyModal}
                className={
                  policy?.strictEnforcement
                    ? 'text-success-strong'
                    : undefined
                }
              >
                <Shield className="size-3.5" />
                Office IP Policy ({policy?.allowedOfficeIps?.length || 0})
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={exportAttendanceCSV}
              disabled={logs.length === 0}
            >
              <Download className="size-3.5" /> Export CSV
            </Button>
          </>
        }
      />

      {/* Summary KPIs */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-medium text-muted-foreground">Currently Clocked In</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
              {summary?.currentlyClockedInCount ?? 0}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">Active shifts across {usersDirectory.length} users</div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-medium text-muted-foreground">Filtered Shifts</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
              {(summary?.totalLogs ?? 0).toLocaleString('en-IN')}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">Matching completed records</div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-medium text-muted-foreground">Total Logged Hours</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
              {formatHoursMinutes(summary?.totalMinutes)}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">Cumulative filtered duration</div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-medium text-muted-foreground">Auto 14h Clock-Outs</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
              {summary?.autoClockOutCount ?? 0}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">Shifts capped automatically at 14h</div>
          </CardContent>
        </Card>
      </div>

      {/* Live User Shift Status Board */}
      <Card className="mb-6">
        <CardContent className="tf-card-pad">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
              <Users size={18} className="text-muted-foreground" /> Live User Status ({liveUsers.length})
            </h2>
            {selectedUserId && (
              <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                Show All Users
              </Button>
            )}
          </div>

          {liveUsers.length === 0 ? (
            <Empty className="py-6">
              <EmptyHeader>
                <EmptyTitle>No Matching Accounts</EmptyTitle>
                <EmptyDescription>No user accounts match the current filter.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="grid max-h-[24.2857rem] grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
              {liveUsers.map((u) => {
                const activeIp = u.isClockedIn ? u.lastClockInIp : u.lastClockOutIp;
                const isSelected = selectedUserId === u._id;
                return (
                  <Card
                    key={u._id}
                    className={`rounded-xl transition-colors ${
                      isSelected
                        ? 'border-primary/40 bg-primary/8'
                        : u.isClockedIn
                        ? 'border-border'
                        : 'border-border'
                    }`}
                  >
                    <CardContent className="flex h-full flex-col gap-3 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar className="size-8">
                            {u.avatar && <AvatarImage src={u.avatar} alt={u.name} />}
                            <AvatarFallback
                              className="bg-primary text-xs font-medium text-white"
                              
                            >
                              {u.name?.[0]?.toUpperCase() || 'U'}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-foreground">{u.name}</div>
                            <div className="truncate text-xs text-muted-foreground">{u.email}</div>
                          </div>
                        </div>

                        <Badge
                          variant={u.isClockedIn ? 'success' : 'neutral'}
                          className="shrink-0"
                        >
                          {u.isClockedIn ? '● Clocked In' : 'Clocked Out'}
                        </Badge>
                      </div>

                      <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                        <div>
                          {u.isClockedIn && u.lastClockIn
                            ? `Since ${new Date(u.lastClockIn).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`
                            : u.lastClockOut
                            ? `Last out ${new Date(u.lastClockOut).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`
                            : 'No clock-in recorded'}
                        </div>
                        {activeIp && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs text-foreground">{activeIp}</span>
                            {u.policyAllowed === true && (
                              <Badge variant="success">
                                In Office
                              </Badge>
                            )}
                            {u.policyAllowed === false && (
                              <Badge variant="danger">Outside IP</Badge>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-3">
                        <Button
                          render={
                            <Link
                              href={buildUrlWithParams('/admin/attendance', searchParams?.toString() || '', {
                                userId: isSelected ? null : u._id,
                                page: null,
                              })}
                            />
                          }
                          variant="outline"
                          size="sm"
                        >
                          {isSelected ? 'Clear Filter' : 'Filter User Logs'}
                        </Button>

                        {canManage && u.isClockedIn && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="text-danger hover:bg-danger-soft hover:text-danger-strong"
                            onClick={() => setClockOutTarget(u)}
                          >
                            <LogOut className="size-3" /> Force Clock Out
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Attendance Shift Logs Table */}
      <Card>
        <CardContent className="tf-card-pad">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
              <Clock size={18} className="text-muted-foreground" /> Completed Shift Logs
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[14.2857rem]">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="Search user or IP…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-8 w-[15rem] pl-8 text-xs"
                />
              </div>

              <NativeSelect
                value={selectedUserId}
                onChange={(e) => updateAttendanceUrl({ userId: e.target.value || null, page: null })}
                aria-label="Filter by user"
                size="sm"
                className="w-auto text-xs"
              >
                <NativeSelectOption value="">All Users</NativeSelectOption>
                {usersDirectory.map((u) => (
                  <NativeSelectOption key={u._id} value={u._id}>
                    {u.name} ({u.email})
                  </NativeSelectOption>
                ))}
              </NativeSelect>

              <Input
                type="date"
                value={startDate}
                onChange={(e) => updateAttendanceUrl({ startDate: e.target.value || null, page: null })}
                aria-label="Start date"
                className="h-8 w-auto px-2.5 text-xs"
              />
              <Input
                type="date"
                value={endDate}
                onChange={(e) => updateAttendanceUrl({ endDate: e.target.value || null, page: null })}
                aria-label="End date"
                className="h-8 w-auto px-2.5 text-xs"
              />

              <NativeSelect
                value={shiftType}
                onChange={(e) =>
                  updateAttendanceUrl({ type: e.target.value === 'all' ? null : e.target.value, page: null })
                }
                aria-label="Filter by shift type"
                size="sm"
                className="w-auto text-xs"
              >
                <NativeSelectOption value="all">All Types</NativeSelectOption>
                <NativeSelectOption value="standard">Standard</NativeSelectOption>
                <NativeSelectOption value="auto">Auto Clock-Out (14h)</NativeSelectOption>
              </NativeSelect>

              {(selectedUserId || search || startDate || endDate || shiftType !== 'all') && (
                <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                  <RotateCcw className="size-3" /> Reset
                </Button>
              )}
            </div>
          </div>

          <SmoothFilterContainer filterKey={filterKey} loading={loading}>
            {logs.length === 0 ? (
              <Empty className="py-12">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Clock className="size-6 text-muted-foreground" />
                  </EmptyMedia>
                  <EmptyTitle>{loading ? 'Loading attendance logs…' : 'No Attendance Logs'}</EmptyTitle>
                  <EmptyDescription>
                    {loading ? 'Fetching shift history…' : 'No attendance records match your filters.'}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <>
                <Table className="min-w-[68.5714rem]">
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="px-4 text-xs font-medium text-muted-foreground">User</TableHead>
                      <TableHead className="px-4 text-xs font-medium text-muted-foreground">Check In</TableHead>
                      <TableHead className="px-4 text-xs font-medium text-muted-foreground">Check-In IP</TableHead>
                      <TableHead className="px-4 text-xs font-medium text-muted-foreground">Check Out</TableHead>
                      <TableHead className="px-4 text-xs font-medium text-muted-foreground">Check-Out IP</TableHead>
                      <TableHead className="px-4 text-xs font-medium text-muted-foreground">Duration</TableHead>
                      <TableHead className="px-4 text-xs font-medium text-muted-foreground">Type</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logs.map((log) => (
                      <TableRow key={log._id}>
                        <TableCell className="px-4 py-3">
                          {log.user?._id ? (
                            <Link
                              href={buildUrlWithParams('/admin/attendance', searchParams?.toString() || '', {
                                userId: log.user._id,
                                page: null,
                              })}
                              className="block no-underline"
                            >
                              <div className="text-sm font-medium text-foreground">{log.user?.name || 'User'}</div>
                              <div className="text-xs text-muted-foreground">{log.user?.email}</div>
                            </Link>
                          ) : (
                            <div>
                              <div className="text-sm font-medium text-foreground">{log.user?.name || 'User'}</div>
                              <div className="text-xs text-muted-foreground">{log.user?.email}</div>
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                          {new Date(log.clockIn).toLocaleString('en-IN')}
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          {log.clockInIp ? (
                            <div className="flex flex-col items-start gap-1">
                              <span className="inline-flex items-center gap-1 font-mono text-xs text-foreground">
                                <Globe size={11} /> {log.clockInIp}
                              </span>
                              {log.clockInPolicyAllowed === false && (
                                <Badge variant="danger">Outside IP</Badge>
                              )}
                              {log.clockInReportedIp && log.clockInReportedIp !== log.clockInIp && (
                                <span className="text-xs text-warning-strong">Reported: {log.clockInReportedIp}</span>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                          {new Date(log.clockOut).toLocaleString('en-IN')}
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          {log.clockOutIp ? (
                            <div className="flex flex-col items-start gap-1">
                              <span className="inline-flex items-center gap-1 font-mono text-xs text-foreground">
                                <Globe size={11} /> {log.clockOutIp}
                              </span>
                              {log.clockOutPolicyAllowed === false && (
                                <Badge variant="danger">Outside IP</Badge>
                              )}
                              {log.clockOutReportedIp && log.clockOutReportedIp !== log.clockOutIp && (
                                <span className="text-xs text-warning-strong">Reported: {log.clockOutReportedIp}</span>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                          {formatHoursMinutes(log.durationMinutes)}
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          <Badge
                            variant={log.autoClockedOut ? 'warning' : 'neutral'}
                          >
                            {log.autoClockedOut ? 'Auto 14h' : 'Standard'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                {pagination && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                    <span className="text-xs text-muted-foreground">
                      Page {pagination.page} of {pagination.totalPages} • {pagination.total.toLocaleString('en-IN')} shifts
                    </span>
                    <div className="flex gap-2">
                      {pagination.page <= 1 ? (
                        <Button type="button" variant="outline" size="sm" disabled>
                          Previous
                        </Button>
                      ) : (
                        <Button
                          render={
                            <Link
                              href={buildUrlWithParams('/admin/attendance', searchParams?.toString() || '', {
                                page: pagination.page - 1 <= 1 ? null : pagination.page - 1,
                              })}
                            />
                          }
                          variant="outline"
                          size="sm"
                        >
                          Previous
                        </Button>
                      )}
                      {pagination.page >= pagination.totalPages ? (
                        <Button type="button" variant="outline" size="sm" disabled>
                          Next
                        </Button>
                      ) : (
                        <Button
                          render={
                            <Link
                              href={buildUrlWithParams('/admin/attendance', searchParams?.toString() || '', {
                                page: pagination.page + 1,
                              })}
                            />
                          }
                          variant="outline"
                          size="sm"
                        >
                          Next
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </SmoothFilterContainer>
        </CardContent>
      </Card>

      {policyModalOpen && (
        <Modal title="Global Office IP & CIDR Policy" onClose={() => setPolicyModalOpen(false)} width={520}>
          <form onSubmit={handleSavePolicy} className="space-y-4">
            <p className="text-sm leading-relaxed text-muted-foreground">
              Configure allowed office IPv4/IPv6 addresses or CIDR subnets (e.g. <code>203.0.113.0/24</code>). Enable strict enforcement to block employee clock-ins from outside networks.
            </p>

            <div className="flex gap-2">
              <Input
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
              <Button type="button" variant="secondary" onClick={addPolicyIp} className="shrink-0">
                <Plus className="size-3.5" /> Add
              </Button>
            </div>

            {policyIps.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {policyIps.map((rule) => (
                  <Badge
                    key={rule}
                    variant="default"
                    className="h-auto gap-1 py-1 pr-1.5 font-mono"
                  >
                    {rule}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => setPolicyIps((prev) => prev.filter((r) => r !== rule))}
                      aria-label={`Remove IP rule ${rule}`}
                      className="size-4 text-primary hover:bg-transparent hover:text-primary"
                    >
                      <X className="size-3" />
                    </Button>
                  </Badge>
                ))}
              </div>
            )}

            <Label className="cursor-pointer gap-2 text-sm font-normal leading-normal text-foreground">
              <Checkbox
                checked={policyStrict}
                onCheckedChange={(checked) => setPolicyStrict(Boolean(checked))}
              />
              <span>Enforce strict check-in restriction (block outside-office IPs)</span>
            </Label>

            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => setPolicyModalOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingPolicy}
                
              >
                {savingPolicy ? 'Saving…' : 'Save Policy'}
              </Button>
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
            End the active shift for <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>{clockOutTarget?.name}</strong> ({clockOutTarget?.email})?
            Their logged shift duration will be recorded cleanly in Attendance History.
          </>
        }
      />
    </div>
  );
}
