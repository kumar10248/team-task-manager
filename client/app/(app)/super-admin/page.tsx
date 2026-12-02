'use client';
import { useEffect, useState, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import {
  adminApi,
  tokenHelpers,
  AdminMetrics,
  AdminUser,
  AdminProject,
  AdminUserFullDetails,
  TrashItem,
  TrashSummary,
  ApiActivityItem,
  AdminActivityResponse,
} from '@/lib/api';
import { TRASH_TYPE_LABELS } from '@/components/super-admin/adminShared';
import { useToast } from '@/components/Toast';
import Sidebar from '@/components/Sidebar';
import ConfirmModal from '@/components/ConfirmModal';
import {
  Crown,
  Users,
  FolderKanban,
  TrendingUp,
  RefreshCw,
  ArchiveRestore,
  Activity,
} from 'lucide-react';

const TabSkeleton = () => (
  <div className="glass-panel" style={{ height: 240, animation: 'pulse 1.5s infinite', opacity: 0.5 }} />
);

const UsersTab = dynamic(() => import('@/components/super-admin/UsersTab'), { loading: TabSkeleton });
const ProjectsTab = dynamic(() => import('@/components/super-admin/ProjectsTab'), { loading: TabSkeleton });
const TrashTab = dynamic(() => import('@/components/super-admin/TrashTab'), { loading: TabSkeleton });
const PaymentsTab = dynamic(() => import('@/components/super-admin/PaymentsTab'), { loading: TabSkeleton });
const ApiActivityTab = dynamic(() => import('@/components/super-admin/ApiActivityTab'), { loading: TabSkeleton });
const SubscriptionAccessModal = dynamic(() => import('@/components/super-admin/SubscriptionAccessModal'));
const UserAccountModal = dynamic(() => import('@/components/super-admin/UserAccountModal'));

export default function SuperAdminPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<'users' | 'projects' | 'trash' | 'payments' | 'activity'>('users');
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [projects, setProjects] = useState<AdminProject[]>([]);
  const [trashItems, setTrashItems] = useState<TrashItem[]>([]);
  const [trashSummary, setTrashSummary] = useState<TrashSummary | null>(null);
  const [activityLogs, setActivityLogs] = useState<ApiActivityItem[]>([]);
  const [activityStats, setActivityStats] = useState<AdminActivityResponse['stats'] | null>(null);
  const [activityPage, setActivityPage] = useState<number>(1);
  const [activityTotalPages, setActivityTotalPages] = useState<number>(1);
  const [activityTotalCount, setActivityTotalCount] = useState<number>(0);
  const [loadingActivity, setLoadingActivity] = useState(false);
  const [activitySearch, setActivitySearch] = useState('');
  const [activityMethod, setActivityMethod] = useState<string>('ALL');
  const [activityStatus, setActivityStatus] = useState<string>('all');
  const [activityUserFilter, setActivityUserFilter] = useState<{ id: string; label: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [trashTypeFilter, setTrashTypeFilter] = useState<string>('all');
  const [trashSearch, setTrashSearch] = useState('');
  const [accessDenied, setAccessDenied] = useState(false);

  // Modals
  const [viewingUserDetails, setViewingUserDetails] = useState<AdminUserFullDetails | null>(null);
  const [loadingUserDetails, setLoadingUserDetails] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);

  const [confirmModalConfig, setConfirmModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: React.ReactNode;
    confirmText?: string;
    variant?: 'danger' | 'warning' | 'primary';
    iconType?: 'trash' | 'alert' | 'user-minus';
    hideDeletePolicyHint?: boolean;
    onConfirm: () => void | Promise<void>;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [mRes, uRes, pRes, tRes] = await Promise.all([
        adminApi.getMetrics(),
        adminApi.getUsers({ search, status: statusFilter }),
        adminApi.getProjects(),
        adminApi.getTrash('all'),
      ]);

      if (mRes.success) setMetrics(mRes.metrics);
      if (uRes.success) setUsers(uRes.users);
      if (pRes.success) setProjects(pRes.projects);
      if (tRes.success) {
        setTrashItems(tRes.items);
        setTrashSummary(tRes.summary);
      }
      setAccessDenied(false);
    } catch (err: unknown) {
      console.error('Super Admin fetch error:', err);
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Access denied') || msg.includes('403') || msg.includes('privileges')) {
        setAccessDenied(true);
      } else {
        toast('Failed to load Super Admin data', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, toast]);

  const loadActivity = useCallback(async (targetPage = activityPage) => {
    setLoadingActivity(true);
    try {
      const res = await adminApi.getActivity({
        search: activitySearch,
        method: activityMethod,
        status: activityStatus,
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
  }, [activityPage, activitySearch, activityMethod, activityStatus, activityUserFilter, toast]);

  useEffect(() => {
    if (authLoading || !user || accessDenied) return;
    if (activeTab !== 'activity') return;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (!cancelled) void loadActivity(activityPage);
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeTab, authLoading, user, accessDenied, activityPage, loadActivity]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push('/login');
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      if (!cancelled) void loadData();
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [user, authLoading, router, loadData]);

  const handleImpersonateUser = async (userId: string, userName: string) => {
    setActionLoading(userId);
    try {
      const res = await adminApi.impersonateUser(userId);
      if (res.success && res.token) {
        tokenHelpers.set(res.token);
        toast(`Opening live view as ${userName}…`, 'success');
        window.location.href = '/dashboard';
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to open live user view', 'error');
      setActionLoading(null);
    }
  };

  const openFullUserView = async (userId: string) => {
    setLoadingUserDetails(true);
    try {
      const res = await adminApi.getUserDetails(userId);
      if (res.success) {
        setViewingUserDetails(res.account);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load full user account', 'error');
    } finally {
      setLoadingUserDetails(false);
    }
  };

  const handleApplyCustomAccess = async (payload: {
    plan: 'free' | 'standard' | 'pro';
    status: 'active' | 'trialing' | 'expired';
    days: number;
    mode: 'set_from_now' | 'add_days';
    isLifetime: boolean;
    note: string;
  }) => {
    if (!editingUser) return;
    setActionLoading(editingUser._id);
    try {
      const res = await adminApi.updateSubscription(editingUser._id, {
        action: 'custom_access',
        ...payload,
      });
      if (res.success) {
        toast(res.message || `Updated access for ${editingUser.name}`, 'success');
        const targetId = editingUser._id;
        setEditingUser(null);
        await loadData();
        if (viewingUserDetails?.user._id === targetId) {
          void openFullUserView(targetId);
        }
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update access', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleGrantLifetime = (u: AdminUser) => {
    setConfirmModalConfig({
      isOpen: true,
      title: 'Grant Lifetime Access',
      message: (
        <>
          Grant permanent <strong style={{ color: '#fbbf24' }}>LIFETIME PRO</strong> access to{' '}
          <strong style={{ color: 'var(--text-primary)' }}>{u.name}</strong> ({u.email})?
          They will receive permanent access, will never expire, and will never be charged.
        </>
      ),
      confirmText: 'Grant Lifetime',
      variant: 'primary',
      iconType: 'alert',
      hideDeletePolicyHint: true,
      onConfirm: async () => {
        setActionLoading(u._id);
        try {
          const res = await adminApi.updateSubscription(u._id, { action: 'grant_lifetime' });
          if (res.success) {
            toast(`👑 Lifetime Pro VIP access granted to ${u.name}!`, 'success');
            setConfirmModalConfig((prev) => ({ ...prev, isOpen: false }));
            await loadData();
            if (viewingUserDetails?.user._id === u._id) void openFullUserView(u._id);
          }
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Action failed', 'error');
        } finally {
          setActionLoading(null);
        }
      },
    });
  };

  const handleToggleUserStatus = (u: AdminUser) => {
    const nextActive = !u.isActive;
    setConfirmModalConfig({
      isOpen: true,
      title: nextActive ? 'Activate User Account' : 'Suspend User Account',
      message: (
        <>
          Are you sure you want to {nextActive ? 'reactivate' : 'suspend'}{' '}
          <strong style={{ color: 'var(--text-primary)' }}>{u.name}</strong> ({u.email})?
          {!nextActive && ' They will immediately be blocked from logging in or using the platform.'}
        </>
      ),
      confirmText: nextActive ? 'Activate Account' : 'Suspend Account',
      variant: nextActive ? 'primary' : 'warning',
      iconType: 'alert',
      hideDeletePolicyHint: true,
      onConfirm: async () => {
        setActionLoading(u._id);
        try {
          const res = await adminApi.toggleUserStatus(u._id, nextActive);
          if (res.success) {
            toast(res.message, 'success');
            setConfirmModalConfig((prev) => ({ ...prev, isOpen: false }));
            await loadData();
            if (viewingUserDetails?.user._id === u._id) void openFullUserView(u._id);
          }
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Failed to update status', 'error');
        } finally {
          setActionLoading(null);
        }
      },
    });
  };

  const handleToggleSuperAdmin = (u: AdminUser) => {
    const nextState = !u.isSuperAdmin;
    setConfirmModalConfig({
      isOpen: true,
      title: nextState ? 'Promote to Super Admin' : 'Demote from Super Admin',
      message: (
        <>
          Are you sure you want to {nextState ? 'promote' : 'demote'}{' '}
          <strong style={{ color: 'var(--text-primary)' }}>{u.name}</strong> {nextState ? 'to' : 'from'} Super Admin?
          {nextState
            ? ' They will have full administrative privileges across all workspaces, billing, user accounts, and Trash restoration.'
            : ' They will return to standard user permissions.'}
        </>
      ),
      confirmText: nextState ? 'Promote to Admin' : 'Demote User',
      variant: nextState ? 'primary' : 'danger',
      iconType: 'alert',
      hideDeletePolicyHint: true,
      onConfirm: async () => {
        setActionLoading(u._id);
        try {
          const res = await adminApi.toggleSuperAdmin(u._id, nextState);
          if (res.success) {
            toast(res.message, 'success');
            setConfirmModalConfig((prev) => ({ ...prev, isOpen: false }));
            await loadData();
            if (viewingUserDetails?.user._id === u._id) void openFullUserView(u._id);
          }
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Failed to toggle Super Admin role', 'error');
        } finally {
          setActionLoading(null);
        }
      },
    });
  };

  const handleDeleteUser = (u: AdminUser) => {
    setConfirmModalConfig({
      isOpen: true,
      title: 'Permanently Delete User Account',
      message: (
        <>
          Are you sure you want to permanently delete{' '}
          <strong style={{ color: 'var(--text-primary)' }}>{u.name}</strong> ({u.email})?
          Their profile, attendance logs, subscriptions, and memberships will be erased forever.
        </>
      ),
      confirmText: 'Delete Forever',
      variant: 'danger',
      iconType: 'trash',
      onConfirm: async () => {
        setActionLoading(u._id);
        try {
          const res = await adminApi.deleteUser(u._id);
          if (res.success) {
            toast(res.message, 'success');
            setConfirmModalConfig((prev) => ({ ...prev, isOpen: false }));
            if (viewingUserDetails?.user._id === u._id) setViewingUserDetails(null);
            loadData();
          }
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Failed to delete user', 'error');
        } finally {
          setActionLoading(null);
        }
      },
    });
  };

  const handleDeleteProject = (p: AdminProject) => {
    setConfirmModalConfig({
      isOpen: true,
      title: 'Permanently Delete Workspace',
      message: (
        <>
          Permanently delete <strong style={{ color: 'var(--text-primary)' }}>{p.name}</strong>?
          All tasks, docs, sprint cycles, modules, meetings, and tickets inside it will be permanently erased.
        </>
      ),
      confirmText: 'Delete Forever',
      variant: 'danger',
      iconType: 'trash',
      onConfirm: async () => {
        setActionLoading(p._id);
        try {
          const res = await adminApi.deleteProject(p._id);
          if (res.success) {
            toast(res.message, 'success');
            setConfirmModalConfig((prev) => ({ ...prev, isOpen: false }));
            loadData();
          }
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Failed to delete workspace', 'error');
        } finally {
          setActionLoading(null);
        }
      },
    });
  };

  const handleRestoreTrashItem = async (item: TrashItem) => {
    setActionLoading(item._id);
    try {
      const res = await adminApi.restoreTrashItem(item.type, item._id);
      if (res.success) {
        toast(res.message || 'Item restored successfully!', 'success');
        loadData();
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to restore item', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handlePermanentDeleteTrashItem = (item: TrashItem) => {
    setConfirmModalConfig({
      isOpen: true,
      title: 'Permanently Delete Item',
      message: (
        <>
          Permanently delete <strong style={{ color: 'var(--text-primary)' }}>{item.title}</strong> ({TRASH_TYPE_LABELS[item.type]?.label || item.type})?
          This action is irreversible and removes it from the database forever.
        </>
      ),
      confirmText: 'Delete Forever',
      variant: 'danger',
      iconType: 'trash',
      onConfirm: async () => {
        setActionLoading(item._id);
        try {
          const res = await adminApi.permanentDeleteTrashItem(item.type, item._id);
          if (res.success) {
            toast(res.message, 'success');
            setConfirmModalConfig((prev) => ({ ...prev, isOpen: false }));
            loadData();
          }
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Failed to permanently delete item', 'error');
        } finally {
          setActionLoading(null);
        }
      },
    });
  };

  const filteredTrash = useMemo(() => {
    return trashItems.filter((item) => {
      if (trashTypeFilter !== 'all' && item.type !== trashTypeFilter) return false;
      if (trashSearch.trim()) {
        const q = trashSearch.trim().toLowerCase();
        const hay = `${item.title} ${item.subtitle} ${item.projectName} ${item.deletedBy?.name || ''} ${item.deletedBy?.email || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [trashItems, trashTypeFilter, trashSearch]);

  const exportActivityCSV = () => {
    if (activityLogs.length === 0) return;
    const headers = ['Timestamp', 'Method', 'Path', 'Status', 'Outcome', 'Server IP', 'Client Reported IP', 'User', 'Email', 'Duration (ms)'];
    const escapeCSV = (val: string | number | null | undefined) => {
      const s = String(val ?? '');
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = activityLogs.map((log) => [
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
    ].join(','));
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

  if (accessDenied) {
    return (
      <div style={{ display: 'flex', minHeight: '100vh', width: '100%', flex: 1, background: 'var(--bg-base)' }}>
        <Sidebar />
        <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '60px 44px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{
            maxWidth: 520,
            width: '100%',
            background: 'var(--bg-surface)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: 20,
            padding: 36,
            textAlign: 'center',
            boxShadow: '0 20px 50px rgba(0,0,0,0.5)',
          }}>
            <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
              <Crown size={28} color="#f87171" />
            </div>
            <h2 style={{ fontFamily: 'Fraunces, serif', fontSize: 24, color: 'var(--text-primary)', margin: '0 0 10px' }}>
              Super Admin Access Required
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: 14, fontFamily: 'Outfit, sans-serif', lineHeight: 1.6, margin: '0 0 20px' }}>
              You are currently logged in as <strong style={{ color: 'var(--text-primary)' }}>{user?.email}</strong>. This section is restricted to platform Super Admins.
            </p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => router.push('/dashboard')}
                style={{
                  padding: '10px 20px',
                  borderRadius: 8,
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  background: 'rgba(255, 255, 255, 0.05)',
                  color: 'var(--text-primary)',
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                Back to Dashboard
              </button>
              <button
                type="button"
                onClick={() => { setAccessDenied(false); loadData(); }}
                style={{
                  padding: '10px 20px',
                  borderRadius: 8,
                  border: 'none',
                  background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Retry Access
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh', width: '100%', flex: 1, background: 'var(--bg-base)' }}>
      <Sidebar />

      <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '36px 44px', overflowX: 'clip' }}>
        {/* Page Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28, flexWrap: 'wrap', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: '1 1 280px', minWidth: 0 }}>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              background: 'linear-gradient(135deg, rgba(251, 191, 36, 0.3), rgba(245, 158, 11, 0.2))',
              border: '1px solid rgba(251, 191, 36, 0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: '0 0 25px rgba(251, 191, 36, 0.3)',
            }}>
              <Crown size={22} color="#fbbf24" />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 'clamp(22px, 3.5vw, 26px)', fontWeight: 500, color: 'var(--text-primary)', margin: 0, lineHeight: 1.2 }}>
                  Super Admin Control Center
                </h1>
                <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 20, background: 'rgba(251, 191, 36, 0.2)', color: '#fbbf24', border: '1px solid rgba(251, 191, 36, 0.4)', fontWeight: 700, whiteSpace: 'nowrap' }}>
                  FULL ROOT ACCESS
                </span>
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: 13, fontFamily: 'Outfit, sans-serif', margin: '4px 0 0' }}>
                Full user account inspection, custom-day access controls, workspace oversight, and Trash recovery.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => loadData()}
            disabled={loading}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: 10,
              padding: '9px 16px',
              color: 'var(--text-primary)',
              fontSize: 13,
              fontFamily: 'Outfit, sans-serif',
              cursor: loading ? 'not-allowed' : 'pointer',
              transition: 'all 0.2s',
            }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Refresh Data</span>
          </button>
        </div>

        {/* Global Business & System Metrics */}
        {metrics && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))',
            gap: 18,
            marginBottom: 32,
          }}>
            <div style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--bg-border)',
              borderRadius: 16,
              padding: '20px 22px',
              backdropFilter: 'blur(16px)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif' }}>
                  Estimated MRR
                </span>
                <TrendingUp size={16} color="#4ade80" />
              </div>
              <div style={{ fontSize: 26, fontWeight: 700, fontFamily: 'Outfit, sans-serif', color: '#4ade80' }}>
                ₹{metrics.estimatedMRR.toLocaleString('en-IN')}
                <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--text-muted)' }}> / mo</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6, fontFamily: 'Outfit, sans-serif' }}>
                {metrics.subscriptions.active} active ({metrics.subscriptions.activeStandard} Standard • {metrics.subscriptions.activePro} Pro)
              </div>
            </div>

            <div style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--bg-border)',
              borderRadius: 16,
              padding: '20px 22px',
              backdropFilter: 'blur(16px)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif' }}>
                  Registered Users
                </span>
                <Users size={16} color="var(--accent-primary)" />
              </div>
              <div style={{ fontSize: 26, fontWeight: 700, fontFamily: 'Outfit, sans-serif', color: 'var(--text-primary)' }}>
                {metrics.totalUsers}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6, fontFamily: 'Outfit, sans-serif' }}>
                {metrics.subscriptions.trialing} trial • {metrics.subscriptions.lifetime} VIP • {metrics.subscriptions.expired} expired
              </div>
            </div>

            <div style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--bg-border)',
              borderRadius: 16,
              padding: '20px 22px',
              backdropFilter: 'blur(16px)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif' }}>
                  Workspaces & Tasks
                </span>
                <FolderKanban size={16} color="#c084fc" />
              </div>
              <div style={{ fontSize: 26, fontWeight: 700, fontFamily: 'Outfit, sans-serif', color: 'var(--text-primary)' }}>
                {metrics.totalProjects}
                <span style={{ fontSize: 14, fontWeight: 400, color: 'var(--text-muted)' }}> projects</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6, fontFamily: 'Outfit, sans-serif' }}>
                {metrics.totalTasks} tasks • {metrics.totalMeetings} meetings
              </div>
            </div>

            <div
              onClick={() => setActiveTab('trash')}
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid rgba(248, 113, 113, 0.25)',
                borderRadius: 16,
                padding: '20px 22px',
                backdropFilter: 'blur(16px)',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif' }}>
                  Soft-Deleted Trash
                </span>
                <ArchiveRestore size={16} color="#f87171" />
              </div>
              <div style={{ fontSize: 26, fontWeight: 700, fontFamily: 'Outfit, sans-serif', color: '#f87171' }}>
                {trashSummary?.total ?? metrics.trashCount ?? 0}
                <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--text-muted)' }}> recoverable</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6, fontFamily: 'Outfit, sans-serif' }}>
                Click to restore or permanently erase
              </div>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="tf-tabs-bar">
          {[
            { id: 'users', label: `Users & Access (${users.length})`, icon: Users },
            { id: 'projects', label: `Platform Workspaces (${projects.length})`, icon: FolderKanban },
            { id: 'trash', label: `Trash & Recovery (${trashSummary?.total ?? trashItems.length})`, icon: ArchiveRestore },
            { id: 'payments', label: 'Payment & Override Log', icon: TrendingUp },
            { id: 'activity', label: 'API Activity & IPs', icon: Activity },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className="tf-tab-btn"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                style={{
                  background: 'none',
                  border: 'none',
                  borderBottom: active ? '2px solid #fbbf24' : '2px solid transparent',
                  color: active ? '#fbbf24' : 'var(--text-secondary)',
                  fontWeight: 600,
                  fontSize: 14,
                  fontFamily: 'Outfit, sans-serif',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  whiteSpace: 'nowrap',
                }}
              >
                <Icon size={16} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Active Tab View (Lazy-Loaded) */}
        {activeTab === 'users' && (
          <UsersTab
            users={users}
            currentUserId={user?._id}
            search={search}
            statusFilter={statusFilter}
            actionLoading={actionLoading}
            onSearchChange={setSearch}
            onStatusFilterChange={setStatusFilter}
            onOpenUserDetails={openFullUserView}
            onImpersonate={handleImpersonateUser}
            onCustomizeAccess={setEditingUser}
            onGrantLifetime={handleGrantLifetime}
            onToggleUserStatus={handleToggleUserStatus}
            onToggleSuperAdmin={handleToggleSuperAdmin}
            onDeleteUser={handleDeleteUser}
          />
        )}

        {activeTab === 'projects' && (
          <ProjectsTab
            projects={projects}
            actionLoading={actionLoading}
            onDeleteProject={handleDeleteProject}
          />
        )}

        {activeTab === 'trash' && (
          <TrashTab
            trashItems={trashItems}
            filteredTrash={filteredTrash}
            trashSummary={trashSummary}
            trashTypeFilter={trashTypeFilter}
            trashSearch={trashSearch}
            actionLoading={actionLoading}
            onTrashTypeFilterChange={setTrashTypeFilter}
            onTrashSearchChange={setTrashSearch}
            onRestoreItem={handleRestoreTrashItem}
            onPermanentDeleteItem={handlePermanentDeleteTrashItem}
          />
        )}

        {activeTab === 'payments' && metrics && <PaymentsTab metrics={metrics} />}

        {activeTab === 'activity' && (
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
            activityUserFilter={activityUserFilter}
            onRefresh={() => void loadActivity(activityPage)}
            onExportCSV={exportActivityCSV}
            onSearchChange={(val) => { setActivitySearch(val); setActivityPage(1); }}
            onMethodChange={(val) => { setActivityMethod(val); setActivityPage(1); }}
            onStatusChange={(val) => { setActivityStatus(val); setActivityPage(1); }}
            onClearUserFilter={() => { setActivityUserFilter(null); setActivityPage(1); }}
            onPageChange={(nextPage) => setActivityPage(nextPage)}
          />
        )}

        {editingUser && (
          <SubscriptionAccessModal
            user={editingUser}
            actionLoading={actionLoading}
            onClose={() => setEditingUser(null)}
            onApply={handleApplyCustomAccess}
          />
        )}

        {(viewingUserDetails || loadingUserDetails) && (
          <UserAccountModal
            viewingUserDetails={viewingUserDetails}
            loadingUserDetails={loadingUserDetails}
            currentUserId={user?._id}
            users={users}
            onClose={() => setViewingUserDetails(null)}
            onImpersonate={handleImpersonateUser}
            onOpenApiActivity={(targetId, targetName) => {
              setViewingUserDetails(null);
              setActivityUserFilter({ id: targetId, label: targetName });
              setActivityPage(1);
              setActiveTab('activity');
            }}
            onCustomizeAccess={setEditingUser}
            onGrantLifetime={handleGrantLifetime}
            onToggleUserStatus={handleToggleUserStatus}
            onDeleteUser={handleDeleteUser}
          />
        )}
      </main>

      <ConfirmModal
        isOpen={confirmModalConfig.isOpen}
        title={confirmModalConfig.title}
        message={confirmModalConfig.message}
        confirmText={confirmModalConfig.confirmText || 'Confirm'}
        variant={confirmModalConfig.variant || 'danger'}
        iconType={confirmModalConfig.iconType || (confirmModalConfig.variant === 'primary' ? 'alert' : 'trash')}
        hideDeletePolicyHint={confirmModalConfig.hideDeletePolicyHint}
        isLoading={Boolean(actionLoading)}
        onClose={() => setConfirmModalConfig((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={confirmModalConfig.onConfirm}
      />
    </div>
  );
}
