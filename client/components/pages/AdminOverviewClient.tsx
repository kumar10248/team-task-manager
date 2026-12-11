'use client';
import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { adminApi, AdminMetrics } from '@/lib/api';
import { useToast } from '@/components/Toast';
import AdminPageHeader from '@/components/super-admin/AdminPageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  TrendingUp,
  Users,
  FolderKanban,
  ArchiveRestore,
  Activity,
  ArrowRight,
  CreditCard,
  Clock,
} from 'lucide-react';

export default function AdminOverviewClient({
  initialMetrics = null,
}: {
  initialMetrics?: AdminMetrics | null;
} = {}) {
  const toast = useToast();
  const [metrics, setMetrics] = useState<AdminMetrics | null>(initialMetrics);
  const [loading, setLoading] = useState(!initialMetrics);

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getMetrics();
      if (res.success) setMetrics(res.metrics);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load platform overview', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadMetrics();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadMetrics]);

  const sections = [
    {
      title: 'Users & Access',
      desc: 'Inspect user profiles, extend or gift VIP plans, impersonate live views, or suspend accounts.',
      href: '/admin/users',
      icon: Users,
      accent: 'var(--color-primary)',
      stat: metrics ? `${metrics.totalUsers} users` : 'Manage accounts',
    },
    {
      title: 'User Attendance',
      desc: 'Monitor live clocked-in shifts, inspect IP check-ins, configure office CIDR policy, or close open shifts.',
      href: '/admin/attendance',
      icon: Clock,
      accent: 'var(--color-primary)',
      stat: 'Shifts & IP audit',
    },
    {
      title: 'Platform Workspaces',
      desc: 'Monitor workspace owners, team member counts, task totals, and storage footprint.',
      href: '/admin/projects',
      icon: FolderKanban,
      accent: 'var(--color-primary)',
      stat: metrics ? `${metrics.totalProjects} workspaces` : 'Inspect workspaces',
    },
    {
      title: 'Trash & Recovery',
      desc: 'Restore soft-deleted projects, tasks, comments, docs, or permanently purge records.',
      href: '/admin/trash',
      icon: ArchiveRestore,
      accent: 'var(--color-primary)',
      stat: metrics ? `${metrics.trashCount ?? 0} recoverable` : 'View trash',
    },
    {
      title: 'Payment & Override Log',
      desc: 'Review Razorpay revenue transactions and Super Admin subscription grant history.',
      href: '/admin/payments',
      icon: CreditCard,
      accent: 'var(--color-primary)',
      stat: metrics ? `₹${metrics.estimatedMRR.toLocaleString('en-IN')} MRR` : 'View payments',
    },
    {
      title: 'API Activity & IPs',
      desc: 'Audit live API endpoints, server vs client-reported IPs, HTTP statuses, and latency.',
      href: '/admin/activity',
      icon: Activity,
      accent: 'var(--color-primary)',
      stat: 'Live audit trail',
    },
  ];

  return (
    <div className="mx-auto max-w-[94.2857rem]">
      <AdminPageHeader
        section="Overview"
        title="Platform Control Overview"
        description="Real-time health metrics, subscription distribution, and direct navigation across every admin module."
        onRefresh={() => void loadMetrics()}
        refreshing={loading}
      />

      {loading && !metrics ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-[8.5714rem] rounded-xl" />
          ))}
        </div>
      ) : (
        <>
          {metrics && (
            <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardContent className="p-5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">Estimated MRR</span>
                    <TrendingUp size={16} className="text-muted-foreground" />
                  </div>
                  <div className="text-2xl font-semibold tabular-nums text-teal">
                    ₹{metrics.estimatedMRR.toLocaleString('en-IN')}
                    <span className="text-xs font-normal text-muted-foreground"> / mo</span>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {metrics.subscriptions.active} paid ({metrics.subscriptions.activeStandard} Standard • {metrics.subscriptions.activePro} Pro)
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">Registered Users</span>
                    <Users size={16} className="text-muted-foreground" />
                  </div>
                  <div className="text-2xl font-semibold tabular-nums text-foreground">{metrics.totalUsers}</div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {metrics.subscriptions.trialing} trial • {metrics.subscriptions.lifetime} VIP
                    {(metrics.subscriptions.customGrants ?? 0) > 0 ? ` • ${metrics.subscriptions.customGrants} custom` : ''}
                    {(metrics.subscriptions.pageWiseOnly ?? 0) > 0 ? ` • ${metrics.subscriptions.pageWiseOnly} page-wise` : ''}
                    {' • '}
                    {metrics.subscriptions.expired} expired
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">Workspaces &amp; Tasks</span>
                    <FolderKanban size={16} className="text-muted-foreground" />
                  </div>
                  <div className="text-2xl font-semibold tabular-nums text-foreground">
                    {metrics.totalProjects}
                    <span className="text-xs font-normal text-muted-foreground"> projects</span>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {metrics.totalTasks} tasks • {metrics.totalMeetings} meetings
                  </div>
                </CardContent>
              </Card>

              <Link href="/admin/trash" className="block no-underline">
                <Card className="h-full transition-colors hover:border-[var(--color-border-strong)]">
                  <CardContent className="p-5">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-medium text-muted-foreground">Soft-Deleted Trash</span>
                      <ArchiveRestore size={16} className="text-muted-foreground" />
                    </div>
                    <div className="text-2xl font-semibold tabular-nums text-foreground">
                      {metrics.trashCount ?? 0}
                      <span className="text-xs font-normal text-muted-foreground"> recoverable</span>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">Open Trash &amp; Recovery →</div>
                  </CardContent>
                </Card>
              </Link>
            </div>
          )}

          <div className="mb-3 text-base font-semibold text-foreground">
            Admin Modules
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {sections.map((s) => {
              const Icon = s.icon;
              return (
                <Link key={s.href} href={s.href} className="block no-underline">
                  <Card className="h-full transition-colors hover:border-[var(--color-border-strong)]">
                    <CardContent className="flex h-full flex-col justify-between gap-4 p-6">
                      <div>
                        <div className="mb-3 flex items-center justify-between">
                          <div className="flex size-8 items-center justify-center rounded-lg bg-primary/8">
                            <Icon size={18} color={s.accent} />
                          </div>
                          <span className="text-xs font-medium text-muted-foreground">
                            {s.stat}
                          </span>
                        </div>
                        <h2 className="mb-1 text-base font-semibold text-foreground">{s.title}</h2>
                        <p className="text-sm leading-relaxed text-muted-foreground">{s.desc}</p>
                      </div>
                      <div className="flex items-center gap-1.5 text-sm font-medium text-primary">
                        Open {s.title} <ArrowRight className="size-3.5" />
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
