'use client';
import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { adminApi, AdminMetrics } from '@/lib/api';
import { useToast } from '@/components/Toast';
import AdminPageHeader from '@/components/super-admin/AdminPageHeader';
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
      accent: 'var(--accent-primary)',
      stat: metrics ? `${metrics.totalUsers} users` : 'Manage accounts',
    },
    {
      title: 'User Attendance',
      desc: 'Monitor live clocked-in shifts, inspect IP check-ins, configure office CIDR policy, or close open shifts.',
      href: '/admin/attendance',
      icon: Clock,
      accent: '#2dd4bf',
      stat: 'Shifts & IP audit',
    },
    {
      title: 'Platform Workspaces',
      desc: 'Monitor workspace owners, team member counts, task totals, and storage footprint.',
      href: '/admin/projects',
      icon: FolderKanban,
      accent: '#c084fc',
      stat: metrics ? `${metrics.totalProjects} workspaces` : 'Inspect workspaces',
    },
    {
      title: 'Trash & Recovery',
      desc: 'Restore soft-deleted projects, tasks, comments, docs, or permanently purge records.',
      href: '/admin/trash',
      icon: ArchiveRestore,
      accent: '#f87171',
      stat: metrics ? `${metrics.trashCount ?? 0} recoverable` : 'View trash',
    },
    {
      title: 'Payment & Override Log',
      desc: 'Review Razorpay revenue transactions and Super Admin subscription grant history.',
      href: '/admin/payments',
      icon: CreditCard,
      accent: '#4ade80',
      stat: metrics ? `₹${metrics.estimatedMRR.toLocaleString('en-IN')} MRR` : 'View payments',
    },
    {
      title: 'API Activity & IPs',
      desc: 'Audit live API endpoints, server vs client-reported IPs, HTTP statuses, and latency.',
      href: '/admin/activity',
      icon: Activity,
      accent: '#38bdf8',
      stat: 'Live audit trail',
    },
  ];

  return (
    <div style={{ maxWidth: 1320, margin: '0 auto' }}>
      <AdminPageHeader
        section="Overview"
        title="Platform Control Overview"
        description="Real-time health metrics, subscription distribution, and direct navigation across every admin module."
        onRefresh={() => void loadMetrics()}
        refreshing={loading}
      />

      {loading && !metrics ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 18 }}>
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton" style={{ height: 118, borderRadius: 16 }} />
          ))}
        </div>
      ) : (
        <>
          {metrics && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
                gap: 18,
                marginBottom: 28,
              }}
            >
              <div
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--bg-border)',
                  borderRadius: 16,
                  padding: '20px 22px',
                  backdropFilter: 'blur(16px)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>
                    Estimated MRR
                  </span>
                  <TrendingUp size={16} color="#4ade80" />
                </div>
                <div style={{ fontSize: 26, fontWeight: 700, color: '#4ade80' }}>
                  ₹{metrics.estimatedMRR.toLocaleString('en-IN')}
                  <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--text-muted)' }}> / mo</span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
                  {metrics.subscriptions.active} active ({metrics.subscriptions.activeStandard} Standard • {metrics.subscriptions.activePro} Pro)
                </div>
              </div>

              <div
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--bg-border)',
                  borderRadius: 16,
                  padding: '20px 22px',
                  backdropFilter: 'blur(16px)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>
                    Registered Users
                  </span>
                  <Users size={16} color="var(--accent-primary)" />
                </div>
                <div style={{ fontSize: 26, fontWeight: 700, color: 'var(--text-primary)' }}>{metrics.totalUsers}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
                  {metrics.subscriptions.trialing} trial • {metrics.subscriptions.lifetime} VIP • {metrics.subscriptions.expired} expired
                </div>
              </div>

              <div
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--bg-border)',
                  borderRadius: 16,
                  padding: '20px 22px',
                  backdropFilter: 'blur(16px)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>
                    Workspaces &amp; Tasks
                  </span>
                  <FolderKanban size={16} color="#c084fc" />
                </div>
                <div style={{ fontSize: 26, fontWeight: 700, color: 'var(--text-primary)' }}>
                  {metrics.totalProjects}
                  <span style={{ fontSize: 14, fontWeight: 400, color: 'var(--text-muted)' }}> projects</span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
                  {metrics.totalTasks} tasks • {metrics.totalMeetings} meetings
                </div>
              </div>

              <Link href="/admin/trash" style={{ textDecoration: 'none' }}>
                <div
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid rgba(248, 113, 113, 0.25)',
                    borderRadius: 16,
                    padding: '20px 22px',
                    backdropFilter: 'blur(16px)',
                    height: '100%',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>
                      Soft-Deleted Trash
                    </span>
                    <ArchiveRestore size={16} color="#f87171" />
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 700, color: '#f87171' }}>
                    {metrics.trashCount ?? 0}
                    <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--text-muted)' }}> recoverable</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
                    Open Trash &amp; Recovery →
                  </div>
                </div>
              </Link>
            </div>
          )}

          {/* Dedicated Sections Directory */}
          <div style={{ marginBottom: 12, fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
            Admin Modules
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 16 }}>
            {sections.map((s) => {
              const Icon = s.icon;
              return (
                <Link key={s.href} href={s.href} style={{ textDecoration: 'none' }}>
                  <div
                    className="glass-panel"
                    style={{
                      padding: 22,
                      borderRadius: 16,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: 16,
                      height: '100%',
                      transition: 'border-color 0.2s, transform 0.2s',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                        <div
                          style={{
                            width: 38,
                            height: 38,
                            borderRadius: 10,
                            background: 'rgba(255,255,255,0.04)',
                            border: '1px solid rgba(255,255,255,0.08)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Icon size={18} color={s.accent} />
                        </div>
                        <span style={{ fontSize: 11, fontWeight: 600, color: s.accent }}>{s.stat}</span>
                      </div>
                      <h2 style={{ fontFamily: 'Fraunces, serif', fontSize: 19, fontWeight: 500, color: 'var(--text-primary)', margin: '0 0 6px' }}>
                        {s.title}
                      </h2>
                      <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55, margin: 0 }}>{s.desc}</p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600, color: '#fbbf24' }}>
                      Open {s.title} <ArrowRight size={13} />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
