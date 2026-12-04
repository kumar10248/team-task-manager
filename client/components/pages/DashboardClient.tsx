'use client';
import { useEffect, useState, useCallback, useRef, ReactElement } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { dashboardApi, AttendanceLog } from '@/lib/api';
import { useRealtimeEvent } from '@/lib/realtime-context';
import Sidebar from '@/components/Sidebar';
import { DashboardSkeleton } from '@/components/Skeletons';
import { CheckCircle2, Clock, AlertTriangle, Layers, TrendingUp, Users, LucideIcon, ArrowRight, Download } from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Progress } from '@/components/ui/progress';
import { Empty, EmptyHeader, EmptyTitle } from '@/components/ui/empty';

/* ================= TYPES ================= */

type TaskStatus   = 'backlog' | 'todo' | 'in_progress' | 'in_review' | 'done' | 'canceled';
type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
type Role         = 'admin' | 'member' | string;

interface TaskStats {
  total: number;
  done: number;
}

interface ProjectSummary {
  _id: string;
  name: string;
  color?: string;
  myRole: Role;
  taskStats: TaskStats;
}

interface RecentTask {
  _id: string;
  title: string;
  status: TaskStatus;
  project?: { name: string } | string;
}

interface OverdueTask {
  _id: string;
  title: string;
  priority: TaskPriority;
  dueDate: string | null;
}

interface TasksPerUser {
  userId: string;
  name: string;
  count: number;
  avatar?: string | null;
}

interface TasksByStatus {
  backlog?: number;
  todo?: number;
  in_progress?: number;
  in_review?: number;
  done?: number;
  canceled?: number;
}

interface DashboardData {
  totalTasks: number;
  tasksByStatus: TasksByStatus;
  overdueCount: number;
  tasksPerUser: TasksPerUser[];
  projectSummaries: ProjectSummary[];
  recentTasks: RecentTask[];
  overdueTasks: OverdueTask[];
  teamAttendance?: {
    _id: string;
    name: string;
    email: string;
    avatar?: string | null;
    isClockedIn?: boolean;
    lastClockIn?: string | null;
    lastClockOut?: string | null;
  }[];
}

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: number;
  sub?: string;
  color?: string;
}

/* ================= CONSTANTS ================= */

const STATUS_LABEL: Record<TaskStatus, string> = {
  backlog:     'Backlog',
  todo:        'To Do',
  in_progress: 'In Progress',
  in_review:   'In Review',
  done:        'Done',
  canceled:    'Canceled',
};

/* ================= STAT CARD ================= */

function StatCard({ icon: Icon, label, value, sub, color = 'var(--accent-primary)' }: StatCardProps): ReactElement {
  return (
    <Card className="relative overflow-hidden border-border/80 bg-card/60 backdrop-blur-xl">
      <div
        className="pointer-events-none absolute -right-5 -top-5 size-20 rounded-full opacity-15 blur-2xl"
        style={{ background: color }}
      />
      <CardContent className="relative z-10 flex flex-col gap-4 p-6">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {label}
          </span>
          <div className="flex size-9 items-center justify-center rounded-xl border border-white/5 bg-white/[0.03]">
            <Icon size={18} color={color} />
          </div>
        </div>
        <div className="font-display text-[42px] font-light leading-none text-foreground">
          {value}
        </div>
        {sub && <div className="text-[13px] text-muted-foreground">{sub}</div>}
      </CardContent>
    </Card>
  );
}

/* ================= PAGE ================= */

export default function DashboardClient({
  initialData = null,
  initialAttendanceLogs,
}: {
  initialData?: DashboardData | null;
  initialAttendanceLogs?: AttendanceLog[] | null;
}): ReactElement {
  const { user, loading: authLoading } = useAuth() as {
    user: { _id: string; name: string; email: string } | null;
    loading: boolean;
  };
  const router = useRouter();

  const [data, setData]     = useState<DashboardData | null>(initialData);
  const [attendanceLogs, setAttendanceLogs] = useState<AttendanceLog[]>(initialAttendanceLogs || []);
  const [loading, setLoading] = useState<boolean>(!initialData);
  const skipInitialFetchRef = useRef<boolean>(Boolean(initialData));

  useEffect(() => {
    if (!authLoading && !user) router.push('/login');
  }, [user, authLoading, router]);

  const refreshDashboard = useCallback(() => {
    if (!user) return;
    dashboardApi
      .get()
      .then((d) => setData(d.dashboard))
      .catch(console.error);
    dashboardApi
      .getAttendanceLogs({ limit: 50 })
      .then((res) => setAttendanceLogs(res.logs))
      .catch(console.error);
  }, [user]);

  useRealtimeEvent('attendance:updated', refreshDashboard);
  useRealtimeEvent('task:updated', refreshDashboard);

  useEffect(() => {
    let active = true;
    if (!user) return;
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }
    dashboardApi
      .get()
      .then((d) => {
        if (active) setData(d.dashboard);
      })
      .catch(console.error)
      .finally(() => {
        if (active) setLoading(false);
      });

    dashboardApi
      .getAttendanceLogs({ limit: 50 })
      .then((res) => {
        if (active) setAttendanceLogs(res.logs);
      })
      .catch(console.error);

    return () => {
      active = false;
    };
  }, [user]);

  const exportAttendanceCSV = () => {
    if (!attendanceLogs || attendanceLogs.length === 0) return;

    const headers = [
      'User Name',
      'User Email',
      'Clock In',
      'Check-In IP',
      'Clock Out',
      'Check-Out IP',
      'Duration (Minutes)',
      'Duration (Formatted)',
      'Auto Clocked Out',
    ];

    const escapeCSV = (val: string | number | boolean | null | undefined): string => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = attendanceLogs.map((log) => {
      const name = log.user?.name || 'Team Member';
      const email = log.user?.email || 'N/A';
      const clockIn = new Date(log.clockIn).toLocaleString('en-IN');
      const clockOut = new Date(log.clockOut).toLocaleString('en-IN');
      const durationMins = log.durationMinutes ?? 0;
      const formattedDuration = `${Math.floor(durationMins / 60)}h ${durationMins % 60}m`;
      const autoClocked = log.autoClockedOut ? 'Yes (14h cap)' : 'No';

      return [
        escapeCSV(name),
        escapeCSV(email),
        escapeCSV(clockIn),
        escapeCSV(log.clockInIp || '—'),
        escapeCSV(clockOut),
        escapeCSV(log.clockOutIp || '—'),
        escapeCSV(durationMins),
        escapeCSV(formattedDuration),
        escapeCSV(autoClocked),
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `attendance_report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (authLoading || loading) {
    return (
      <div style={{ display: 'flex', minHeight: '100vh', width: '100%', flex: 1, background: 'var(--bg-base)' }}>
        <Sidebar />
        <DashboardSkeleton />
      </div>
    );
  }

  const {
    totalTasks       = 0,
    tasksByStatus    = {},
    overdueCount     = 0,
    tasksPerUser     = [],
    projectSummaries = [],
    recentTasks      = [],
    overdueTasks     = [],
    teamAttendance   = [],
  } = data ?? {};

  const doneCount  = tasksByStatus.done ?? 0;
  const completion = totalTasks ? Math.round((doneCount / totalTasks) * 100) : 0;

  return (
    <div style={{ display: 'flex', minHeight: '100vh', width: '100%', flex: 1, background: 'var(--bg-base)', position:'relative' }}>
      <Sidebar />
      <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '40px 48px', overflow: 'auto', position:'relative', zIndex:1 }}>
        
        {/* Subtle background glow for the main area */}
        <div style={{ position:'absolute', top:'-10%', left:'50%', transform:'translateX(-50%)', width:'60vw', height:'40vw', background:'radial-gradient(circle, rgba(129, 140, 248, 0.05) 0%, transparent 60%)', filter:'blur(80px)', zIndex:-1, pointerEvents:'none' }} />

        <div className="animate-fade-in">

          {/* Header */}
          <div style={{ marginBottom: 40, display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap: 'wrap', gap: 16 }}>
            <div>
              <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: 13, fontWeight:500, color: 'var(--accent-primary)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 8 }}>
                Overview
              </p>
              <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 36, fontWeight: 400, color: 'var(--text-primary)', letterSpacing:'-0.01em' }}>
                Good day, {user?.name?.split(' ')[0]}
              </h1>
            </div>
            <Button
              render={<Link href="/tasks" />}
              size="lg"
              className="px-6 shadow-[0_0_20px_rgba(129,140,248,0.3)]"
              style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
            >
              New Task <ArrowRight className="size-3.5" />
            </Button>
          </div>

          <div className="mb-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard icon={Layers} label="Total Tasks" value={totalTasks} sub={`${completion}% complete`} color="var(--accent-secondary)" />
            <StatCard icon={CheckCircle2} label="Done" value={doneCount} color="#4ade80" />
            <StatCard icon={Clock} label="In Progress" value={tasksByStatus.in_progress ?? 0} color="#60a5fa" />
            <StatCard icon={AlertTriangle} label="Overdue" value={overdueCount} color="#f87171" />
          </div>

          <div className="tf-grid-2-1 mb-6">
            <Card className="border-border/80 bg-card/60 backdrop-blur-xl">
              <CardContent className="p-8">
                <div className="mb-6 flex items-center justify-between">
                  <h2 className="font-display text-[22px] font-normal text-foreground">Projects</h2>
                  <Link href="/projects" className="text-[13px] font-medium text-primary hover:text-purple-400">
                    View all →
                  </Link>
                </div>

                {projectSummaries.length === 0 ? (
                  <Empty className="border border-dashed border-border bg-white/[0.02] py-10">
                    <EmptyHeader>
                      <EmptyTitle className="text-sm font-normal text-muted-foreground">No projects yet.</EmptyTitle>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <div className="flex flex-col gap-4">
                    {projectSummaries.slice(0, 5).map((p) => {
                      const total = p.taskStats.total || 1;
                      const pct = Math.round(((p.taskStats.done ?? 0) / total) * 100);
                      return (
                        <Link key={p._id} href={`/projects/${p._id}`} className="block no-underline">
                          <div className="cursor-pointer rounded-xl border border-white/5 bg-white/[0.02] p-4 transition-colors hover:border-white/10 hover:bg-white/[0.04]">
                            <div className="mb-3 flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <div
                                  className="size-2.5 shrink-0 rounded-full"
                                  style={{ background: p.color ?? 'var(--accent-primary)', boxShadow: `0 0 8px ${p.color ?? 'var(--accent-primary)'}` }}
                                />
                                <span className="text-[15px] font-medium text-foreground">{p.name}</span>
                              </div>
                              <span className="text-[13px] font-medium text-muted-foreground">{pct}%</span>
                            </div>

                            <Progress
                              value={pct}
                              className="mb-2"
                              trackClassName="h-1.5"
                              indicatorStyle={{ background: p.color ?? 'var(--accent-primary)' }}
                            />

                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                              <span>{p.taskStats.done ?? 0} of {p.taskStats.total ?? 0} tasks completed</span>
                              <Badge variant="secondary" className={`badge-${p.myRole}`}>{p.myRole}</Badge>
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-border/80 bg-card/60 backdrop-blur-xl">
              <CardContent className="p-8">
                <div className="mb-6 flex items-center gap-2.5">
                  <div className="flex size-8 items-center justify-center rounded-lg bg-white/5">
                    <Users size={16} color="var(--accent-secondary)" />
                  </div>
                  <h2 className="font-display text-xl font-normal text-foreground">By Member</h2>
                </div>

                {tasksPerUser.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No data.</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {tasksPerUser.slice(0, 6).map((u) => (
                      <div key={u.userId} className="flex items-center gap-3 rounded-xl border border-transparent bg-white/[0.02] p-3 transition-colors hover:border-white/5">
                        <Avatar className="size-8">
                          {u.avatar && <AvatarImage src={u.avatar} alt={u.name} />}
                          <AvatarFallback
                            className="text-[13px] font-semibold text-white"
                            style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
                          >
                            {u.name?.[0]?.toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm text-foreground">{u.name}</div>
                        </div>
                        <div className="text-[15px] font-medium text-foreground">{u.count}</div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="tf-grid-2">
            <Card className="border-border/80 bg-card/60 backdrop-blur-xl">
              <CardContent className="p-8">
                <div className="mb-6 flex items-center gap-2.5">
                  <div className="flex size-8 items-center justify-center rounded-lg bg-white/5">
                    <TrendingUp size={16} color="var(--accent-primary)" />
                  </div>
                  <h2 className="font-display text-xl font-normal text-foreground">Recent Activity</h2>
                </div>

                {recentTasks.length === 0 ? (
                  <Empty className="border border-dashed border-border bg-white/[0.02] py-8">
                    <EmptyHeader>
                      <EmptyTitle className="text-sm font-normal text-muted-foreground">No recent tasks.</EmptyTitle>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <div className="flex flex-col gap-2">
                    {recentTasks.slice(0, 5).map((t) => (
                      <div key={t._id} className="flex items-center gap-3 rounded-xl bg-white/[0.02] px-4 py-3.5">
                        <div className="min-w-0 flex-1">
                          <div className="mb-1 text-sm font-medium text-foreground">{t.title}</div>
                          <div className="text-xs text-muted-foreground">
                            {typeof t.project === 'string' ? t.project : t.project?.name}
                          </div>
                        </div>
                        <Badge variant="outline" className={`badge-${t.status === 'in_progress' ? 'progress' : t.status}`}>
                          {STATUS_LABEL[t.status] ?? t.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-border/80 bg-card/60 backdrop-blur-xl">
              <CardContent className="p-8">
                <div className="mb-6 flex items-center gap-2.5">
                  <div className="flex size-8 items-center justify-center rounded-lg bg-red-400/10">
                    <AlertTriangle size={16} color="#f87171" />
                  </div>
                  <h2 className="font-display text-xl font-normal text-foreground">Overdue</h2>
                </div>

                {overdueTasks.length === 0 ? (
                  <Empty className="border border-dashed border-border bg-white/[0.02] py-8">
                    <EmptyHeader>
                      <EmptyTitle className="text-sm font-normal text-muted-foreground">No overdue tasks 🎉</EmptyTitle>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <div className="flex flex-col gap-2">
                    {overdueTasks.slice(0, 5).map((t) => (
                      <div key={t._id} className="flex items-center gap-3 rounded-xl border border-red-400/10 bg-red-400/5 px-4 py-3.5">
                        <div className="min-w-0 flex-1">
                          <div className="mb-1 text-sm font-medium text-foreground">{t.title}</div>
                          {t.dueDate && (
                            <div className="text-xs text-muted-foreground">
                              Due {new Date(t.dueDate).toLocaleDateString('en-IN')}
                            </div>
                          )}
                        </div>
                        <Badge variant="outline" className={`badge-${t.priority}`}>{t.priority}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {teamAttendance.length > 0 && (
          <Card className="mt-6 border-border/80 bg-card/60 backdrop-blur-xl">
            <CardContent className="p-8">
              <div className="mb-6 flex items-center gap-2.5">
                <div className="flex size-8 items-center justify-center rounded-lg bg-white/5">
                  <Users size={16} color="var(--accent-primary)" />
                </div>
                <h2 className="font-display text-xl font-normal text-foreground">Team Attendance</h2>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {teamAttendance.map((member) => (
                  <div key={member._id} className="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] p-4">
                    <div className="relative">
                      <Avatar className="size-10">
                        {member.avatar && <AvatarImage src={member.avatar} alt={member.name} />}
                        <AvatarFallback
                          className="text-base font-semibold text-white"
                          style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
                        >
                          {member.name?.[0]?.toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span
                        className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-[#0a0a0f]"
                        style={{
                          background: member.isClockedIn ? '#4ade80' : 'var(--text-muted)',
                          boxShadow: member.isClockedIn ? '0 0 8px #4ade80' : 'none',
                        }}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-medium text-foreground">{member.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {member.isClockedIn
                          ? `Clocked in at ${member.lastClockIn ? new Date(member.lastClockIn).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : 'Unknown'}`
                          : member.lastClockOut
                          ? `Clocked out at ${new Date(member.lastClockOut).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
                          : 'Offline'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {attendanceLogs.length > 0 && (
          <Card className="mt-6 border-border/80 bg-card/60 backdrop-blur-xl">
            <CardContent className="p-8">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-8 items-center justify-center rounded-lg bg-white/5">
                    <Clock size={16} color="var(--accent-primary)" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-normal text-foreground">Attendance History</h2>
                    <p className="text-xs text-muted-foreground">Recent shift records across your project teams</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <Button render={<Link href="/attendance" />} variant="outline" size="sm">
                    Full Attendance <ArrowRight className="size-3.5" />
                  </Button>
                  <Button type="button" variant="secondary" size="sm" onClick={exportAttendanceCSV}>
                    <Download className="size-3.5" />
                    Export CSV
                  </Button>
                </div>
              </div>

              <div className="max-h-[360px] overflow-y-auto pr-2">
                <Table className="min-w-[720px] text-sm">
                  <TableHeader>
                    <TableRow className="border-white/5 hover:bg-transparent">
                      <TableHead className="px-4 font-medium text-muted-foreground">User</TableHead>
                      <TableHead className="px-4 font-medium text-muted-foreground">Clock In</TableHead>
                      <TableHead className="px-4 font-medium text-muted-foreground">Clock Out</TableHead>
                      <TableHead className="px-4 font-medium text-muted-foreground">IPs (In / Out)</TableHead>
                      <TableHead className="px-4 font-medium text-muted-foreground">Duration</TableHead>
                      <TableHead className="px-4 text-right font-medium text-muted-foreground">Type</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {attendanceLogs.map((log) => {
                      const userName = log.user?.name || 'Team Member';
                      const userInitial = userName[0]?.toUpperCase() || 'U';
                      const userEmail = log.user?.email || '';

                      return (
                        <TableRow key={log._id} className="border-white/[0.03]">
                          <TableCell className="flex items-center gap-3 px-4">
                            <Avatar className="size-8">
                              {log.user?.avatar && <AvatarImage src={log.user.avatar} alt={userName} />}
                              <AvatarFallback
                                className="text-[13px] font-semibold text-white"
                                style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
                              >
                                {userInitial}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <div className="text-sm font-medium text-foreground">{userName}</div>
                              {userEmail && <div className="text-[11px] text-muted-foreground">{userEmail}</div>}
                            </div>
                          </TableCell>
                          <TableCell className="px-4 text-muted-foreground">{new Date(log.clockIn).toLocaleString('en-IN')}</TableCell>
                          <TableCell className="px-4 text-muted-foreground">{new Date(log.clockOut).toLocaleString('en-IN')}</TableCell>
                          <TableCell className="px-4 font-mono text-xs text-muted-foreground">
                            {log.clockInIp || '—'} / {log.clockOutIp || '—'}
                          </TableCell>
                          <TableCell className="px-4 font-medium text-foreground">
                            {Math.floor(log.durationMinutes / 60)}h {log.durationMinutes % 60}m
                          </TableCell>
                          <TableCell className="px-4 text-right">
                            {log.autoClockedOut ? (
                              <Badge
                                variant="outline"
                                className="border-amber-400/25 bg-amber-400/10 text-[11px] text-amber-400"
                                title="Session exceeded 14h threshold and was automatically capped"
                              >
                                Auto (14h cap)
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="border-emerald-400/25 bg-emerald-400/10 text-[11px] text-emerald-400">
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
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}