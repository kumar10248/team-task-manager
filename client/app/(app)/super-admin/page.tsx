'use client';
import { useEffect, useState, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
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
  TrashItemType,
  ApiActivityItem,
  AdminActivityResponse,
} from '@/lib/api';
import { useToast } from '@/components/Toast';
import Sidebar from '@/components/Sidebar';
import ConfirmModal from '@/components/ConfirmModal';
import {
  Crown, Users, FolderKanban, TrendingUp, ShieldCheck,
  Search, RefreshCw, Clock, Filter,
  Eye, SlidersHorizontal, Trash2, RotateCcw, Ban, UserCheck,
  ExternalLink, Briefcase, CheckSquare, X,
  ArchiveRestore, Sparkles, FileText, Activity, Globe, Download
} from 'lucide-react';

const TRASH_TYPE_LABELS: Record<TrashItemType, { label: string; color: string; bg: string }> = {
  project: { label: 'Project', color: '#818cf8', bg: 'rgba(129, 140, 248, 0.15)' },
  task: { label: 'Task', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.15)' },
  comment: { label: 'Comment', color: '#c084fc', bg: 'rgba(192, 132, 252, 0.15)' },
  meeting: { label: 'Meeting', color: '#34d399', bg: 'rgba(52, 211, 153, 0.15)' },
  cycle: { label: 'Sprint Cycle', color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.15)' },
  module: { label: 'Module', color: '#f472b6', bg: 'rgba(244, 114, 182, 0.15)' },
  doc: { label: 'Document', color: '#60a5fa', bg: 'rgba(96, 165, 250, 0.15)' },
  ticket: { label: 'Intake Ticket', color: '#fb923c', bg: 'rgba(251, 146, 60, 0.15)' },
  user: { label: 'User Account', color: '#f87171', bg: 'rgba(248, 113, 113, 0.15)' },
  member: { label: 'Removed Member', color: '#a78bfa', bg: 'rgba(167, 139, 250, 0.15)' },
  invitation: { label: 'Invitation', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.15)' },
};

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

  // Full User Account View Modal
  const [viewingUserDetails, setViewingUserDetails] = useState<AdminUserFullDetails | null>(null);
  const [loadingUserDetails, setLoadingUserDetails] = useState(false);
  const [userDetailTab, setUserDetailTab] = useState<'overview' | 'projects' | 'tasks' | 'attendance'>('overview');

  // Customize Access / Custom Days Modal
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [customPlan, setCustomPlan] = useState<'free' | 'standard' | 'pro'>('pro');
  const [customStatus, setCustomStatus] = useState<'active' | 'trialing' | 'lifetime' | 'expired'>('active');
  const [customDays, setCustomDays] = useState<number>(30);
  const [customMode, setCustomMode] = useState<'set_from_now' | 'add_days'>('set_from_now');
  const [customNote, setCustomNote] = useState<string>('');
  const [previewBaseMs, setPreviewBaseMs] = useState<number>(0);

  // Confirmation Card State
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

  // Open Live Logged-In User View (Impersonation)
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

  // Open Full User Account Summary Modal
  const openFullUserView = async (userId: string) => {
    setLoadingUserDetails(true);
    setUserDetailTab('overview');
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

  // Open Customize Access Modal
  const openCustomizeAccess = (u: AdminUser) => {
    setEditingUser(u);
    const plan = u.subscription?.plan || 'pro';
    setCustomPlan(plan === 'free' ? 'pro' : plan);
    if (u.subscription?.isLifetime) {
      setCustomStatus('lifetime');
    } else if (u.subscription?.status === 'expired') {
      setCustomStatus('active');
    } else if (u.subscription?.status === 'trialing') {
      setCustomStatus('trialing');
    } else {
      setCustomStatus('active');
    }
    setCustomDays(30);
    setCustomMode('set_from_now');
    setCustomNote('');
    setPreviewBaseMs(Date.now());
  };

  // Live Expiry Preview for Custom Days
  const customExpiryPreview = useMemo(() => {
    if (!editingUser) return '';
    if (customStatus === 'lifetime') return 'Never expires (Lifetime VIP)';
    if (customStatus === 'expired') return 'Access ends immediately';
    const d = Math.max(1, Number(customDays) || 1);
    const now = previewBaseMs;
    const existingEnd = editingUser.subscription?.currentPeriodEnd
      ? new Date(editingUser.subscription.currentPeriodEnd).getTime()
      : 0;
    const base = customMode === 'add_days' && existingEnd > now ? existingEnd : now;
    const target = new Date(base + d * 24 * 60 * 60 * 1000);
    return target.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }, [editingUser, customStatus, customDays, customMode, previewBaseMs]);

  // Apply Custom Access
  const handleApplyCustomAccess = async () => {
    if (!editingUser) return;
    setActionLoading(editingUser._id);
    try {
      const res = await adminApi.updateSubscription(editingUser._id, {
        action: 'custom_access',
        plan: customPlan,
        status: customStatus === 'lifetime' ? 'active' : customStatus,
        days: Math.max(1, Number(customDays) || 1),
        mode: customMode,
        isLifetime: customStatus === 'lifetime',
        note: customNote,
      });
      if (res.success) {
        toast(res.message || `Updated access for ${editingUser.name}`, 'success');
        const targetId = editingUser._id;
        setEditingUser(null);
        await loadData();
        if (viewingUserDetails?.user._id === targetId) {
          openFullUserView(targetId);
        }
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update access', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  // Quick Grant Lifetime VIP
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
            if (viewingUserDetails?.user._id === u._id) openFullUserView(u._id);
          }
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Action failed', 'error');
        } finally {
          setActionLoading(null);
        }
      },
    });
  };

  // Toggle Account Active/Suspended Status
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
            if (viewingUserDetails?.user._id === u._id) openFullUserView(u._id);
          }
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Failed to update status', 'error');
        } finally {
          setActionLoading(null);
        }
      },
    });
  };

  // Toggle Super Admin Role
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
            if (viewingUserDetails?.user._id === u._id) openFullUserView(u._id);
          }
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Failed to toggle Super Admin role', 'error');
        } finally {
          setActionLoading(null);
        }
      },
    });
  };

  // Permanently Delete User (Super Admin)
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

  // Permanently Delete Workspace (Super Admin)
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

  // Restore Soft-Deleted Item (Super Admin ONLY)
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

  // Permanently Delete Soft-Deleted Item (Super Admin ONLY)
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

  const getSubBadge = (sub: AdminUser['subscription']) => {
    if (sub.isLifetime) {
      return (
        <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700, background: 'rgba(251, 191, 36, 0.2)', color: '#fbbf24', border: '1px solid rgba(251, 191, 36, 0.4)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          👑 Lifetime VIP
        </span>
      );
    }
    if (sub.status === 'active') {
      return (
        <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: 'rgba(74, 222, 128, 0.15)', color: '#4ade80', border: '1px solid rgba(74, 222, 128, 0.3)' }}>
          Active • {sub.plan.toUpperCase()}
        </span>
      );
    }
    if (sub.status === 'trialing') {
      return (
        <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: 'rgba(251, 191, 36, 0.12)', color: '#fbbf24', border: '1px solid rgba(251, 191, 36, 0.25)' }}>
          Trialing ({sub.daysRemaining}d left)
        </span>
      );
    }
    return (
      <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: 'rgba(248, 113, 113, 0.15)', color: '#f87171', border: '1px solid rgba(248, 113, 113, 0.3)' }}>
        Expired
      </span>
    );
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

        {/* Global Business & System Metrics (4 Cards) */}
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

        {/* ══ TAB 1: USERS DIRECTORY ════════════════════════════════════════════ */}
        {activeTab === 'users' && (
          <div
            className="tf-card-pad"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--bg-border)',
              borderRadius: 18,
              backdropFilter: 'blur(16px)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14, marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 10, padding: '8px 14px', width: '100%', maxWidth: 320, flex: '1 1 220px' }}>
                <Search size={15} color="var(--text-muted)" />
                <input
                  type="text"
                  placeholder="Search user by name or email…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ background: 'none', border: 'none', outline: 'none', color: 'var(--text-primary)', fontSize: 13, fontFamily: 'Outfit, sans-serif', width: '100%' }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Filter size={13} /> Filter:
                </span>
                {[
                  { id: 'all', label: 'All Users' },
                  { id: 'active', label: 'Active Paid' },
                  { id: 'trialing', label: 'Free Trial' },
                  { id: 'lifetime', label: '👑 Lifetime VIP' },
                  { id: 'expired', label: 'Expired' },
                  { id: 'suspended', label: 'Suspended' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    style={{
                      background: statusFilter === f.id ? 'rgba(251, 191, 36, 0.15)' : 'rgba(255, 255, 255, 0.03)',
                      border: statusFilter === f.id ? '1px solid rgba(251, 191, 36, 0.4)' : '1px solid rgba(255, 255, 255, 0.06)',
                      color: statusFilter === f.id ? '#fbbf24' : 'var(--text-secondary)',
                      borderRadius: 8,
                      padding: '5px 12px',
                      fontSize: 12,
                      fontFamily: 'Outfit, sans-serif',
                      fontWeight: 500,
                      cursor: 'pointer',
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="tf-scroll-x">
              <table style={{ width: '100%', minWidth: 920, borderCollapse: 'collapse', textAlign: 'left', fontSize: 13, fontFamily: 'Outfit, sans-serif' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.08)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '12px 14px' }}>User Details</th>
                    <th style={{ padding: '12px 14px' }}>Subscription Plan</th>
                    <th style={{ padding: '12px 14px' }}>Access Expiry</th>
                    <th style={{ padding: '12px 14px' }}>Workspaces</th>
                    <th style={{ padding: '12px 14px', textAlign: 'right' }}>Super Admin Controls</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u._id} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.03)', opacity: u.isActive === false ? 0.65 : 1 }}>
                      <td style={{ padding: '14px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{
                            width: 34,
                            height: 34,
                            borderRadius: '50%',
                            background: u.isSuperAdmin ? 'linear-gradient(135deg, #fbbf24, #d97706)' : 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 13,
                            fontWeight: 600,
                            color: '#fff',
                            flexShrink: 0,
                            overflow: 'hidden',
                          }}>
                            {u.avatar ? (
                              <img src={u.avatar} alt={u.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                              u.name[0]?.toUpperCase()
                            )}
                          </div>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                onClick={() => openFullUserView(u._id)}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  padding: 0,
                                  fontWeight: 600,
                                  color: 'var(--text-primary)',
                                  cursor: 'pointer',
                                  fontSize: 13,
                                  textAlign: 'left',
                                }}
                                title="Click to inspect full account"
                              >
                                {u.name}
                              </button>
                              {u.isSuperAdmin && (
                                <span style={{ fontSize: 9, padding: '1px 6px', borderRadius: 6, background: 'rgba(251, 191, 36, 0.2)', color: '#fbbf24', fontWeight: 700 }}>
                                  ADMIN
                                </span>
                              )}
                              {u.isActive === false && (
                                <span style={{ fontSize: 9, padding: '1px 6px', borderRadius: 6, background: 'rgba(239, 68, 68, 0.2)', color: '#f87171', fontWeight: 700 }}>
                                  SUSPENDED
                                </span>
                              )}
                            </div>
                            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{u.email}</span>
                          </div>
                        </div>
                      </td>

                      <td style={{ padding: '14px 14px' }}>
                        {getSubBadge(u.subscription)}
                      </td>

                      <td style={{ padding: '14px 14px' }}>
                        {u.subscription.isLifetime ? (
                          <span style={{ color: '#fbbf24', fontWeight: 600 }}>Permanent Access</span>
                        ) : u.subscription.currentPeriodEnd ? (
                          <div style={{ fontSize: 12 }}>
                            <div style={{ color: 'var(--text-primary)' }}>
                              {new Date(u.subscription.currentPeriodEnd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </div>
                            <div style={{ color: u.subscription.daysRemaining > 0 ? 'var(--text-muted)' : '#f87171' }}>
                              {u.subscription.daysRemaining > 0 ? `${u.subscription.daysRemaining} days left` : 'Expired'}
                            </div>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>

                      <td style={{ padding: '14px 14px', color: 'var(--text-secondary)' }}>
                        <div><strong>{u.ownedProjectsCount}</strong> owned</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{u.memberProjectsCount} joined</div>
                      </td>

                      <td style={{ padding: '14px 14px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            onClick={() => handleImpersonateUser(u._id, u.name)}
                            disabled={actionLoading === u._id}
                            title="Open Full Live App View as This User"
                            style={{
                              background: 'rgba(56, 189, 248, 0.14)',
                              border: '1px solid rgba(56, 189, 248, 0.35)',
                              borderRadius: 8,
                              padding: '6px 10px',
                              color: '#38bdf8',
                              fontSize: 11,
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <Eye size={12} /> View Account
                          </button>

                          <button
                            type="button"
                            onClick={() => openFullUserView(u._id)}
                            title="Inspect Account Details, Attendance & Payment History"
                            style={{
                              background: 'rgba(255, 255, 255, 0.05)',
                              border: '1px solid rgba(255, 255, 255, 0.12)',
                              borderRadius: 8,
                              padding: '6px 8px',
                              color: 'var(--text-secondary)',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                            }}
                          >
                            <FileText size={12} />
                          </button>

                          <button
                            type="button"
                            onClick={() => openCustomizeAccess(u)}
                            title="Customize Access & Custom Days"
                            style={{
                              background: 'rgba(129, 140, 248, 0.12)',
                              border: '1px solid rgba(129, 140, 248, 0.35)',
                              borderRadius: 8,
                              padding: '6px 10px',
                              color: '#a5b4fc',
                              fontSize: 11,
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <SlidersHorizontal size={12} /> Custom Days
                          </button>

                          {!u.subscription.isLifetime && (
                            <button
                              type="button"
                              onClick={() => handleGrantLifetime(u)}
                              disabled={actionLoading === u._id}
                              title="Grant Free Lifetime Pro Access"
                              style={{
                                background: 'rgba(251, 191, 36, 0.1)',
                                border: '1px solid rgba(251, 191, 36, 0.3)',
                                borderRadius: 8,
                                padding: '6px 8px',
                                color: '#fbbf24',
                                fontSize: 11,
                                fontWeight: 600,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                              }}
                            >
                              <Crown size={12} /> VIP
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleToggleUserStatus(u)}
                            disabled={actionLoading === u._id}
                            title={u.isActive !== false ? 'Suspend Account' : 'Activate Account'}
                            style={{
                              background: u.isActive !== false ? 'rgba(255, 255, 255, 0.04)' : 'rgba(74, 222, 128, 0.12)',
                              border: u.isActive !== false ? '1px solid rgba(255, 255, 255, 0.1)' : '1px solid rgba(74, 222, 128, 0.3)',
                              borderRadius: 8,
                              padding: '6px 8px',
                              color: u.isActive !== false ? 'var(--text-muted)' : '#4ade80',
                              cursor: 'pointer',
                            }}
                          >
                            {u.isActive !== false ? <Ban size={12} /> : <UserCheck size={12} />}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleSuperAdmin(u)}
                            disabled={actionLoading === u._id}
                            title={u.isSuperAdmin ? 'Remove Super Admin role' : 'Grant Super Admin role'}
                            style={{
                              background: 'none',
                              border: '1px solid rgba(255, 255, 255, 0.08)',
                              borderRadius: 8,
                              padding: '6px 8px',
                              color: u.isSuperAdmin ? '#fbbf24' : 'var(--text-muted)',
                              cursor: 'pointer',
                            }}
                          >
                            <ShieldCheck size={12} />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u)}
                            disabled={actionLoading === u._id || u._id === user?._id}
                            title="Permanently Delete User"
                            style={{
                              background: 'rgba(239, 68, 68, 0.08)',
                              border: '1px solid rgba(239, 68, 68, 0.2)',
                              borderRadius: 8,
                              padding: '6px 8px',
                              color: '#f87171',
                              cursor: u._id === user?._id ? 'not-allowed' : 'pointer',
                              opacity: u._id === user?._id ? 0.35 : 1,
                            }}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ══ TAB 2: PLATFORM WORKSPACES ════════════════════════════════════════ */}
        {activeTab === 'projects' && (
          <div
            className="tf-card-pad"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--bg-border)',
              borderRadius: 18,
              backdropFilter: 'blur(16px)',
            }}
          >
            <h3 style={{ fontFamily: 'Fraunces, serif', fontSize: 18, color: 'var(--text-primary)', margin: '0 0 16px' }}>
              All Workspaces Across Platform
            </h3>

            <div className="tf-scroll-x">
              <table style={{ width: '100%', minWidth: 920, borderCollapse: 'collapse', textAlign: 'left', fontSize: 13, fontFamily: 'Outfit, sans-serif' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.08)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '12px 14px' }}>Project Name</th>
                    <th style={{ padding: '12px 14px' }}>Owner / Creator</th>
                    <th style={{ padding: '12px 14px' }}>Team Members</th>
                    <th style={{ padding: '12px 14px' }}>Tasks Completed</th>
                    <th style={{ padding: '12px 14px' }}>Created Date</th>
                    <th style={{ padding: '12px 14px', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {projects.map((p) => {
                    const pct = p.taskStats.total > 0 ? Math.round((p.taskStats.done / p.taskStats.total) * 100) : 0;
                    return (
                      <tr key={p._id} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.03)' }}>
                        <td style={{ padding: '14px 14px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{ width: 12, height: 12, borderRadius: 3, background: p.color || 'var(--accent-primary)', flexShrink: 0 }} />
                            <div>
                              <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{p.name}</div>
                              {p.description && <div style={{ fontSize: 11, color: 'var(--text-muted)', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.description}</div>}
                            </div>
                          </div>
                        </td>

                        <td style={{ padding: '14px 14px', color: 'var(--text-primary)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{
                              width: 28,
                              height: 28,
                              borderRadius: '50%',
                              background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: 11,
                              fontWeight: 600,
                              color: '#fff',
                              flexShrink: 0,
                              overflow: 'hidden',
                            }}>
                              {p.createdBy?.avatar ? (
                                <img src={p.createdBy.avatar} alt={p.createdBy.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                              ) : (
                                (p.createdBy?.name?.[0] || 'U').toUpperCase()
                              )}
                            </div>
                            <div>
                              <div style={{ fontWeight: 500 }}>{p.createdBy?.name || 'Unknown'}</div>
                              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{p.createdBy?.email}</div>
                            </div>
                          </div>
                        </td>

                        <td style={{ padding: '14px 14px', color: 'var(--text-secondary)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Users size={14} color="var(--accent-primary)" />
                            <span>{p.memberCount} members</span>
                          </div>
                        </td>

                        <td style={{ padding: '14px 14px' }}>
                          <div style={{ fontSize: 12, color: 'var(--text-primary)', marginBottom: 4 }}>
                            {p.taskStats.done} / {p.taskStats.total} done ({pct}%)
                          </div>
                          <div style={{ width: 100, height: 4, background: 'rgba(255, 255, 255, 0.1)', borderRadius: 2, overflow: 'hidden' }}>
                            <div style={{ width: `${pct}%`, height: '100%', background: '#4ade80' }} />
                          </div>
                        </td>

                        <td style={{ padding: '14px 14px', color: 'var(--text-muted)', fontSize: 12 }}>
                          {new Date(p.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </td>

                        <td style={{ padding: '14px 14px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                            <Link
                              href={`/projects/${p._id}`}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '6px 10px',
                                borderRadius: 8,
                                background: 'rgba(129, 140, 248, 0.12)',
                                border: '1px solid rgba(129, 140, 248, 0.3)',
                                color: '#a5b4fc',
                                fontSize: 11,
                                fontWeight: 600,
                                textDecoration: 'none',
                              }}
                            >
                              <ExternalLink size={12} /> Open
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleDeleteProject(p)}
                              disabled={actionLoading === p._id}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '6px 10px',
                                borderRadius: 8,
                                background: 'rgba(239, 68, 68, 0.1)',
                                border: '1px solid rgba(239, 68, 68, 0.25)',
                                color: '#f87171',
                                fontSize: 11,
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              <Trash2 size={12} /> Delete Forever
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ══ TAB 3: SOFT DELETE TRASH & RECOVERY ═══════════════════════════════ */}
        {activeTab === 'trash' && (
          <div
            className="tf-card-pad"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--bg-border)',
              borderRadius: 18,
              backdropFilter: 'blur(16px)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
              <div>
                <h3 style={{ fontFamily: 'Fraunces, serif', fontSize: 18, color: 'var(--text-primary)', margin: 0 }}>
                  Soft-Deleted Trash & Recovery Bin
                </h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: 12, margin: '4px 0 0', fontFamily: 'Outfit, sans-serif' }}>
                  Items deleted by users or project admins are safely held here. Only Super Admins can restore them or permanently delete them forever.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 10, padding: '8px 14px', width: '100%', maxWidth: 280, flex: '1 1 200px' }}>
                <Search size={14} color="var(--text-muted)" />
                <input
                  type="text"
                  placeholder="Search deleted items…"
                  value={trashSearch}
                  onChange={(e) => setTrashSearch(e.target.value)}
                  style={{ background: 'none', border: 'none', outline: 'none', color: 'var(--text-primary)', fontSize: 13, width: '100%' }}
                />
              </div>
            </div>

            {/* Trash Type Filters */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
              <button
                type="button"
                onClick={() => setTrashTypeFilter('all')}
                style={{
                  background: trashTypeFilter === 'all' ? 'rgba(251, 191, 36, 0.15)' : 'rgba(255, 255, 255, 0.03)',
                  border: trashTypeFilter === 'all' ? '1px solid rgba(251, 191, 36, 0.4)' : '1px solid rgba(255, 255, 255, 0.06)',
                  color: trashTypeFilter === 'all' ? '#fbbf24' : 'var(--text-secondary)',
                  borderRadius: 8,
                  padding: '5px 12px',
                  fontSize: 12,
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                All ({trashSummary?.total ?? trashItems.length})
              </button>
              {(Object.keys(TRASH_TYPE_LABELS) as TrashItemType[]).map((t) => {
                const count = trashSummary?.byType?.[t] || 0;
                if (count === 0 && trashTypeFilter !== t) return null;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTrashTypeFilter(t)}
                    style={{
                      background: trashTypeFilter === t ? 'rgba(251, 191, 36, 0.15)' : 'rgba(255, 255, 255, 0.03)',
                      border: trashTypeFilter === t ? '1px solid rgba(251, 191, 36, 0.4)' : '1px solid rgba(255, 255, 255, 0.06)',
                      color: trashTypeFilter === t ? '#fbbf24' : 'var(--text-secondary)',
                      borderRadius: 8,
                      padding: '5px 12px',
                      fontSize: 12,
                      fontWeight: 500,
                      cursor: 'pointer',
                    }}
                  >
                    {TRASH_TYPE_LABELS[t].label} ({count})
                  </button>
                );
              })}
            </div>

            {filteredTrash.length === 0 ? (
              <div style={{ padding: '44px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
                <ArchiveRestore size={34} style={{ margin: '0 auto 10px', opacity: 0.4 }} />
                <div>Trash is currently empty.</div>
              </div>
            ) : (
              <div className="tf-scroll-x">
                <table style={{ width: '100%', minWidth: 860, borderCollapse: 'collapse', textAlign: 'left', fontSize: 13, fontFamily: 'Outfit, sans-serif' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.08)', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '12px 14px' }}>Type</th>
                      <th style={{ padding: '12px 14px' }}>Deleted Item</th>
                      <th style={{ padding: '12px 14px' }}>Workspace / Context</th>
                      <th style={{ padding: '12px 14px' }}>Deleted By</th>
                      <th style={{ padding: '12px 14px' }}>Deleted At</th>
                      <th style={{ padding: '12px 14px', textAlign: 'right' }}>Recovery Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTrash.map((item) => {
                      const badge = TRASH_TYPE_LABELS[item.type] || { label: item.type, color: '#94a3b8', bg: 'rgba(148,163,184,0.15)' };
                      return (
                        <tr key={`${item.type}-${item._id}`} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.04)' }}>
                          <td style={{ padding: '13px 14px' }}>
                            <span style={{
                              padding: '3px 9px',
                              borderRadius: 12,
                              fontSize: 11,
                              fontWeight: 600,
                              background: badge.bg,
                              color: badge.color,
                              whiteSpace: 'nowrap',
                            }}>
                              {badge.label}
                            </span>
                          </td>
                          <td style={{ padding: '13px 14px', maxWidth: 320 }}>
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {item.title}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {item.subtitle}
                            </div>
                          </td>
                          <td style={{ padding: '13px 14px', color: 'var(--text-secondary)', fontSize: 12 }}>
                            {item.projectName}
                          </td>
                          <td style={{ padding: '13px 14px', fontSize: 12 }}>
                            {item.deletedBy ? (
                              <div>
                                <div style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{item.deletedBy.name}</div>
                                <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>{item.deletedBy.email}</div>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>System / Unknown</span>
                            )}
                          </td>
                          <td style={{ padding: '13px 14px', color: 'var(--text-muted)', fontSize: 12 }}>
                            {new Date(item.deletedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td style={{ padding: '13px 14px', textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                              <button
                                type="button"
                                onClick={() => handleRestoreTrashItem(item)}
                                disabled={actionLoading === item._id}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 5,
                                  padding: '6px 12px',
                                  borderRadius: 8,
                                  background: 'rgba(74, 222, 128, 0.14)',
                                  border: '1px solid rgba(74, 222, 128, 0.35)',
                                  color: '#4ade80',
                                  fontSize: 11,
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                <RotateCcw size={12} /> Restore
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePermanentDeleteTrashItem(item)}
                                disabled={actionLoading === item._id}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 5,
                                  padding: '6px 10px',
                                  borderRadius: 8,
                                  background: 'rgba(239, 68, 68, 0.1)',
                                  border: '1px solid rgba(239, 68, 68, 0.25)',
                                  color: '#f87171',
                                  fontSize: 11,
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                <Trash2 size={12} /> Delete Forever
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ══ TAB 4: TRANSACTIONS AUDIT LOG ═════════════════════════════════════ */}
        {activeTab === 'payments' && metrics && (
          <div
            className="tf-card-pad"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--bg-border)',
              borderRadius: 18,
              backdropFilter: 'blur(16px)',
            }}
          >
            <h3 style={{ fontFamily: 'Fraunces, serif', fontSize: 18, color: 'var(--text-primary)', margin: '0 0 16px' }}>
              Razorpay Transactions & Super Admin Overrides Log
            </h3>

            <div className="tf-scroll-x">
              <table style={{ width: '100%', minWidth: 920, borderCollapse: 'collapse', textAlign: 'left', fontSize: 13, fontFamily: 'Outfit, sans-serif' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.08)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '12px 14px' }}>Date</th>
                    <th style={{ padding: '12px 14px' }}>User</th>
                    <th style={{ padding: '12px 14px' }}>Plan / Action</th>
                    <th style={{ padding: '12px 14px' }}>Amount</th>
                    <th style={{ padding: '12px 14px' }}>Gateway</th>
                    <th style={{ padding: '12px 14px' }}>Method</th>
                    <th style={{ padding: '12px 14px' }}>Payment / Grant ID</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.recentPayments.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                        No transactions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    metrics.recentPayments.map((tx, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.03)' }}>
                        <td style={{ padding: '12px 14px', color: 'var(--text-primary)', fontSize: 12 }}>
                          {new Date(tx.paidAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{tx.userName || 'User'}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tx.userEmail}</div>
                        </td>
                        <td style={{ padding: '12px 14px', color: 'var(--text-secondary)' }}>
                          {tx.plan}
                        </td>
                        <td style={{ padding: '12px 14px', fontWeight: 600, color: '#4ade80' }}>
                          ₹{tx.amount.toLocaleString('en-IN')}
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <span style={{
                            fontSize: 11,
                            padding: '3px 8px',
                            borderRadius: 6,
                            background: tx.gateway === 'Admin Panel' ? 'rgba(234, 179, 8, 0.15)' : 'rgba(59, 130, 246, 0.15)',
                            color: tx.gateway === 'Admin Panel' ? '#fde047' : '#93c5fd',
                            border: `1px solid ${tx.gateway === 'Admin Panel' ? 'rgba(234, 179, 8, 0.3)' : 'rgba(59, 130, 246, 0.3)'}`,
                            fontWeight: 600,
                          }}>
                            {tx.gateway || 'Razorpay'}
                          </span>
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <span style={{ fontSize: 11, padding: '3px 8px', borderRadius: 6, background: 'rgba(192, 132, 252, 0.12)', color: '#d8b4fe', border: '1px solid rgba(192, 132, 252, 0.25)', fontWeight: 600, textTransform: 'uppercase' }}>
                            {tx.method || 'UPI'}
                          </span>
                        </td>
                        <td style={{ padding: '12px 14px', color: 'var(--text-muted)', fontFamily: 'DM Mono, monospace', fontSize: 12 }}>
                          {tx.paymentId || '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ══ TAB 5: API REQUEST ACTIVITY & IP AUDIT LOG ════════════════════════ */}
        {activeTab === 'activity' && (
          <div
            className="tf-card-pad"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--bg-border)',
              borderRadius: 18,
              backdropFilter: 'blur(16px)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14, marginBottom: 18 }}>
              <div>
                <h3 style={{ fontFamily: 'Fraunces, serif', fontSize: 18, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Activity size={18} color="#38bdf8" />
                  Every API Request & Client IP Activity
                </h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: 12, margin: '4px 0 0', fontFamily: 'Outfit, sans-serif' }}>
                  Live request trail across all platform endpoints with IP address, user attribution, HTTP status, and response latency.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => void loadActivity(activityPage)}
                  disabled={loadingActivity}
                  className="btn-ghost"
                  style={{ padding: '7px 12px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid rgba(255,255,255,0.1)' }}
                >
                  <RefreshCw size={13} className={loadingActivity ? 'animate-spin' : ''} /> Refresh Logs
                </button>
                <button
                  type="button"
                  onClick={exportActivityCSV}
                  disabled={activityLogs.length === 0}
                  className="btn-secondary"
                  style={{ padding: '7px 14px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6, opacity: activityLogs.length === 0 ? 0.5 : 1 }}
                >
                  <Download size={13} /> Export CSV
                </button>
              </div>
            </div>

            {/* 24h KPI Summary Pills */}
            {activityStats && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))', gap: 12, marginBottom: 18 }}>
                <div style={{ padding: '12px 14px', borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Requests (24h)</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', marginTop: 2 }}>{activityStats.totalLast24h.toLocaleString('en-IN')}</div>
                </div>
                <div style={{ padding: '12px 14px', borderRadius: 12, background: 'rgba(56,189,248,0.06)', border: '1px solid rgba(56,189,248,0.2)' }}>
                  <div style={{ fontSize: 11, color: '#7dd3fc', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Unique IPs (24h)</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: '#38bdf8', marginTop: 2 }}>{activityStats.uniqueIpsLast24h}</div>
                </div>
                <div style={{ padding: '12px 14px', borderRadius: 12, background: 'rgba(248,113,113,0.06)', border: '1px solid rgba(248,113,113,0.2)' }}>
                  <div style={{ fontSize: 11, color: '#fca5a5', textTransform: 'uppercase', letterSpacing: '0.05em' }}>4xx / 5xx Errors (24h)</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: '#f87171', marginTop: 2 }}>{activityStats.errorsLast24h}</div>
                </div>
                <div style={{ padding: '12px 14px', borderRadius: 12, background: 'rgba(74,222,128,0.06)', border: '1px solid rgba(74,222,128,0.2)' }}>
                  <div style={{ fontSize: 11, color: '#86efac', textTransform: 'uppercase', letterSpacing: '0.05em' }}>TTL Auto-Retention</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: '#4ade80', marginTop: 2 }}>{activityStats.retentionDays ?? 60} days</div>
                </div>
              </div>
            )}

            {/* Filters Bar */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 10, padding: '8px 14px', width: '100%', maxWidth: 340, flex: '1 1 220px' }}>
                <Search size={14} color="var(--text-muted)" />
                <input
                  type="text"
                  placeholder="Search IP, path, user or email…"
                  value={activitySearch}
                  onChange={(e) => { setActivitySearch(e.target.value); setActivityPage(1); }}
                  style={{ background: 'none', border: 'none', outline: 'none', color: 'var(--text-primary)', fontSize: 13, width: '100%' }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                {activityUserFilter && (
                  <button
                    type="button"
                    onClick={() => { setActivityUserFilter(null); setActivityPage(1); }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '5px 10px',
                      borderRadius: 8,
                      background: 'rgba(129,140,248,0.16)',
                      border: '1px solid rgba(129,140,248,0.35)',
                      color: '#a5b4fc',
                      fontSize: 12,
                      cursor: 'pointer',
                    }}
                  >
                    User: {activityUserFilter.label} <X size={12} />
                  </button>
                )}

                <select
                  value={activityMethod}
                  onChange={(e) => { setActivityMethod(e.target.value); setActivityPage(1); }}
                  style={{ width: 'auto', padding: '6px 10px', fontSize: 12, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8 }}
                >
                  <option value="ALL">All Methods</option>
                  <option value="GET">GET</option>
                  <option value="POST">POST</option>
                  <option value="PATCH">PATCH</option>
                  <option value="PUT">PUT</option>
                  <option value="DELETE">DELETE</option>
                </select>

                <select
                  value={activityStatus}
                  onChange={(e) => { setActivityStatus(e.target.value); setActivityPage(1); }}
                  style={{ width: 'auto', padding: '6px 10px', fontSize: 12, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8 }}
                >
                  <option value="all">All Statuses</option>
                  <option value="2xx">2xx Success</option>
                  <option value="4xx">4xx Client Errors</option>
                  <option value="5xx">5xx Server Errors</option>
                </select>
              </div>
            </div>

            {activityLogs.length === 0 ? (
              <div style={{ padding: '44px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
                <Activity size={32} style={{ margin: '0 auto 10px', opacity: 0.35 }} />
                <div>{loadingActivity ? 'Loading API request logs…' : 'No API activity records match your filters.'}</div>
              </div>
            ) : (
              <>
                <div className="tf-scroll-x">
                  <table style={{ width: '100%', minWidth: 960, borderCollapse: 'collapse', textAlign: 'left', fontSize: 13, fontFamily: 'Outfit, sans-serif' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-muted)' }}>
                        <th style={{ padding: '11px 12px' }}>Timestamp</th>
                        <th style={{ padding: '11px 12px' }}>Method</th>
                        <th style={{ padding: '11px 12px' }}>API Endpoint</th>
                        <th style={{ padding: '11px 12px' }}>Client IP</th>
                        <th style={{ padding: '11px 12px' }}>User</th>
                        <th style={{ padding: '11px 12px' }}>Status</th>
                        <th style={{ padding: '11px 12px', textAlign: 'right' }}>Latency</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activityLogs.map((log) => {
                        const methodColors: Record<string, { color: string; bg: string }> = {
                          GET: { color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)' },
                          POST: { color: '#4ade80', bg: 'rgba(74, 222, 128, 0.14)' },
                          PATCH: { color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.14)' },
                          PUT: { color: '#c084fc', bg: 'rgba(192, 132, 252, 0.14)' },
                          DELETE: { color: '#f87171', bg: 'rgba(248, 113, 113, 0.14)' },
                        };
                        const mc = methodColors[log.method] || { color: '#94a3b8', bg: 'rgba(148,163,184,0.14)' };
                        const isErr = log.statusCode >= 400;
                        const displayUserName = log.user?.name || log.userName;
                        const displayUserEmail = log.user?.email || log.userEmail;

                        return (
                          <tr key={log._id} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                            <td style={{ padding: '11px 12px', fontSize: 12, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                              {new Date(log.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                            </td>
                            <td style={{ padding: '11px 12px' }}>
                              <span style={{ fontFamily: 'DM Mono, monospace', fontSize: 11, fontWeight: 700, padding: '2px 7px', borderRadius: 6, color: mc.color, background: mc.bg }}>
                                {log.method}
                              </span>
                            </td>
                            <td style={{ padding: '11px 12px', maxWidth: 340 }} title={log.path}>
                              <div style={{ fontFamily: 'DM Mono, monospace', fontSize: 12, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {log.path}
                              </div>
                              {log.outcomeMessage && (
                                <div style={{ fontSize: 11, color: isErr ? '#fca5a5' : 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2 }}>
                                  {log.outcomeMessage}
                                </div>
                              )}
                            </td>
                            <td style={{ padding: '11px 12px' }}>
                              {(() => {
                                const authIp = log.serverIp || log.ip;
                                const repIp = log.clientReportedIp;
                                const differs = Boolean(authIp && repIp && authIp !== repIp);
                                return (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-start' }}>
                                    {authIp ? (
                                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: 'DM Mono, monospace', fontSize: 12, color: '#38bdf8', background: 'rgba(56, 189, 248, 0.1)', border: '1px solid rgba(56, 189, 248, 0.25)', padding: '2px 8px', borderRadius: 6 }} title="Authoritative server-observed IP">
                                        <Globe size={11} /> {authIp}
                                      </span>
                                    ) : (
                                      <span style={{ color: 'var(--text-muted)' }}>—</span>
                                    )}
                                    {differs && (
                                      <span style={{ fontFamily: 'DM Mono, monospace', fontSize: 10, color: '#fbbf24', background: 'rgba(251, 191, 36, 0.08)', border: '1px solid rgba(251, 191, 36, 0.2)', padding: '1px 6px', borderRadius: 5 }} title="Client-reported IP header differs from server-observed IP">
                                        Client: {repIp}
                                      </span>
                                    )}
                                  </div>
                                );
                              })()}
                            </td>
                            <td style={{ padding: '11px 12px', fontSize: 12 }}>
                              {(displayUserName || displayUserEmail) ? (
                                <div>
                                  <div style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                                    {displayUserName || displayUserEmail}
                                    {log.impersonatedBy && (
                                      <span style={{ marginLeft: 6, fontSize: 10, padding: '1px 5px', borderRadius: 5, background: 'rgba(251,191,36,0.2)', color: '#fbbf24' }}>
                                        via {log.impersonatedBy.name}
                                      </span>
                                    )}
                                  </div>
                                  {displayUserName && displayUserEmail && (
                                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{displayUserEmail}</div>
                                  )}
                                </div>
                              ) : (
                                <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Public / Unauthenticated</span>
                              )}
                            </td>
                            <td style={{ padding: '11px 12px' }}>
                              <span style={{
                                fontFamily: 'DM Mono, monospace',
                                fontSize: 11,
                                fontWeight: 700,
                                padding: '2px 8px',
                                borderRadius: 6,
                                background: isErr ? 'rgba(248, 113, 113, 0.14)' : 'rgba(74, 222, 128, 0.14)',
                                color: isErr ? '#f87171' : '#4ade80',
                              }}>
                                {log.statusCode}
                              </span>
                            </td>
                            <td style={{ padding: '11px 12px', textAlign: 'right', fontFamily: 'DM Mono, monospace', fontSize: 12, color: 'var(--text-muted)' }}>
                              {log.durationMs}ms
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginTop: 18, paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Page {activityPage} of {activityTotalPages} • {activityTotalCount.toLocaleString('en-IN')} matching requests
                  </span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      disabled={activityPage <= 1 || loadingActivity}
                      onClick={() => setActivityPage((p) => Math.max(1, p - 1))}
                      className="btn-ghost"
                      style={{ padding: '6px 12px', fontSize: 12, opacity: activityPage <= 1 ? 0.45 : 1 }}
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={activityPage >= activityTotalPages || loadingActivity}
                      onClick={() => setActivityPage((p) => Math.min(activityTotalPages, p + 1))}
                      className="btn-ghost"
                      style={{ padding: '6px 12px', fontSize: 12, opacity: activityPage >= activityTotalPages ? 0.45 : 1 }}
                    >
                      Next
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ══ MODAL 1: CUSTOMIZE ACCESS & CUSTOM NO. OF DAYS ═══════════════════ */}
        {editingUser && (
          <div
            onClick={() => setEditingUser(null)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0, 0, 0, 0.78)',
              backdropFilter: 'blur(8px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1000,
              padding: 12,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="tf-card-pad"
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--bg-border)',
                borderRadius: 20,
                maxWidth: 520,
                width: '100%',
                maxHeight: '90vh',
                overflowY: 'auto',
                boxShadow: '0 24px 60px rgba(0,0,0,0.6)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <h3 style={{ fontFamily: 'Fraunces, serif', fontSize: 21, color: 'var(--text-primary)', margin: 0 }}>
                  Customize User Access
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                >
                  <X size={18} />
                </button>
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: 13, fontFamily: 'Outfit, sans-serif', margin: '0 0 20px' }}>
                Grant custom plan access & exact duration for <strong>{editingUser.name}</strong> ({editingUser.email}).
              </p>

              {/* Step 1: Plan Tier */}
              <div style={{ marginBottom: 18 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  1. Plan Tier
                </label>
                <div className="tf-grid-3" style={{ gap: 8 }}>
                  {[
                    { id: 'free', name: 'Free Trial', price: '₹0' },
                    { id: 'standard', name: 'Standard', price: '₹2,000/mo' },
                    { id: 'pro', name: 'Pro Plan', price: '₹3,000/mo' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setCustomPlan(p.id as 'free' | 'standard' | 'pro')}
                      style={{
                        padding: '10px 10px',
                        borderRadius: 10,
                        border: customPlan === p.id ? '2px solid var(--accent-primary)' : '1px solid rgba(255,255,255,0.1)',
                        background: customPlan === p.id ? 'rgba(129, 140, 248, 0.14)' : 'rgba(255,255,255,0.02)',
                        color: 'var(--text-primary)',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{p.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--accent-primary)', marginTop: 2 }}>{p.price}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 2: Access Mode / Status */}
              <div style={{ marginBottom: 18 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  2. Access Status
                </label>
                <div className="tf-grid-2" style={{ gap: 8 }}>
                  {[
                    { id: 'active', label: 'Active Subscription' },
                    { id: 'trialing', label: 'Trialing Access' },
                    { id: 'lifetime', label: '👑 Lifetime VIP (No Expiry)' },
                    { id: 'expired', label: 'Force Expire Now' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setCustomStatus(s.id as typeof customStatus)}
                      style={{
                        padding: '9px 12px',
                        borderRadius: 10,
                        border: customStatus === s.id ? '2px solid #fbbf24' : '1px solid rgba(255,255,255,0.1)',
                        background: customStatus === s.id ? 'rgba(251, 191, 36, 0.12)' : 'rgba(255,255,255,0.02)',
                        color: customStatus === s.id ? '#fbbf24' : 'var(--text-secondary)',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 3: Custom No. of Days */}
              {customStatus !== 'lifetime' && customStatus !== 'expired' && (
                <div style={{ marginBottom: 18, padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    3. Custom Duration (Number of Days)
                  </label>

                  {/* Calculation Mode */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                    <button
                      type="button"
                      onClick={() => setCustomMode('set_from_now')}
                      style={{
                        flex: '1 1 160px',
                        padding: '7px 10px',
                        borderRadius: 8,
                        border: customMode === 'set_from_now' ? '1px solid var(--accent-primary)' : '1px solid rgba(255,255,255,0.1)',
                        background: customMode === 'set_from_now' ? 'rgba(129,140,248,0.15)' : 'transparent',
                        color: customMode === 'set_from_now' ? '#fff' : 'var(--text-muted)',
                        fontSize: 12,
                        cursor: 'pointer',
                      }}
                    >
                      Set N days from today
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomMode('add_days')}
                      style={{
                        flex: '1 1 160px',
                        padding: '7px 10px',
                        borderRadius: 8,
                        border: customMode === 'add_days' ? '1px solid var(--accent-primary)' : '1px solid rgba(255,255,255,0.1)',
                        background: customMode === 'add_days' ? 'rgba(129,140,248,0.15)' : 'transparent',
                        color: customMode === 'add_days' ? '#fff' : 'var(--text-muted)',
                        fontSize: 12,
                        cursor: 'pointer',
                      }}
                    >
                      Add N days to current expiry
                    </button>
                  </div>

                  {/* Quick Presets */}
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                    {[7, 14, 30, 45, 60, 90, 180, 365].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCustomDays(preset)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: 6,
                          border: customDays === preset ? '1px solid #fbbf24' : '1px solid rgba(255,255,255,0.1)',
                          background: customDays === preset ? 'rgba(251,191,36,0.18)' : 'rgba(255,255,255,0.03)',
                          color: customDays === preset ? '#fbbf24' : 'var(--text-secondary)',
                          fontSize: 11,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {preset}d
                      </button>
                    ))}
                  </div>

                  {/* Custom Numeric Input */}
                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                    <input
                      type="number"
                      min={1}
                      max={36500}
                      value={customDays}
                      onChange={(e) => setCustomDays(Math.max(1, parseInt(e.target.value || '1', 10)))}
                      style={{
                        width: 110,
                        padding: '9px 12px',
                        borderRadius: 8,
                        border: '1px solid rgba(255,255,255,0.15)',
                        background: 'rgba(0,0,0,0.35)',
                        color: 'var(--text-primary)',
                        fontSize: 14,
                        fontWeight: 600,
                      }}
                    />
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      days → Expires on <strong style={{ color: '#4ade80' }}>{customExpiryPreview}</strong>
                    </span>
                  </div>
                </div>
              )}

              {/* Optional Admin Note */}
              <div style={{ marginBottom: 22 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                  Admin Note (optional audit reason)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Custom 45-day enterprise trial / Partner grant"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: 8,
                    border: '1px solid rgba(255,255,255,0.12)',
                    background: 'rgba(255,255,255,0.03)',
                    color: 'var(--text-primary)',
                    fontSize: 13,
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  style={{
                    background: 'none',
                    border: '1px solid rgba(255, 255, 255, 0.15)',
                    borderRadius: 8,
                    padding: '9px 16px',
                    color: 'var(--text-muted)',
                    fontSize: 13,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApplyCustomAccess}
                  disabled={actionLoading !== null}
                  style={{
                    background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                    border: 'none',
                    borderRadius: 8,
                    padding: '9px 20px',
                    color: '#fff',
                    fontWeight: 600,
                    fontSize: 13,
                    cursor: 'pointer',
                  }}
                >
                  Apply Access Update
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ══ MODAL 2: FULL USER ACCOUNT VIEW (SUPER ADMIN) ═════════════════════ */}
        {(viewingUserDetails || loadingUserDetails) && (
          <div
            onClick={() => !loadingUserDetails && setViewingUserDetails(null)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0, 0, 0, 0.8)',
              backdropFilter: 'blur(8px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 990,
              padding: 12,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="tf-card-pad"
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--bg-border)',
                borderRadius: 22,
                maxWidth: 880,
                width: '100%',
                maxHeight: '90vh',
                overflowY: 'auto',
                boxShadow: '0 25px 70px rgba(0,0,0,0.7)',
              }}
            >
              {loadingUserDetails || !viewingUserDetails ? (
                <div style={{ padding: 60, textAlign: 'center', color: 'var(--text-secondary)' }}>
                  Loading complete user account profile…
                </div>
              ) : (
                <>
                  {/* Header */}
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, marginBottom: 22, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 14, flex: '1 1 220px', minWidth: 0 }}>
                      <div style={{
                        width: 56,
                        height: 56,
                        borderRadius: '50%',
                        flexShrink: 0,
                        background: viewingUserDetails.user.isSuperAdmin
                          ? 'linear-gradient(135deg, #fbbf24, #d97706)'
                          : 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 22,
                        fontWeight: 700,
                        color: '#fff',
                        overflow: 'hidden',
                      }}>
                        {viewingUserDetails.user.avatar ? (
                          <img src={viewingUserDetails.user.avatar} alt={viewingUserDetails.user.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          viewingUserDetails.user.name[0]?.toUpperCase()
                        )}
                      </div>
                      <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <h2 style={{ fontFamily: 'Fraunces, serif', fontSize: 'clamp(19px, 3vw, 22px)', color: 'var(--text-primary)', margin: 0 }}>
                            {viewingUserDetails.user.name}
                          </h2>
                          {viewingUserDetails.user.isSuperAdmin && (
                            <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 10, background: 'rgba(251,191,36,0.2)', color: '#fbbf24', fontWeight: 700 }}>
                              SUPER ADMIN
                            </span>
                          )}
                          <span style={{
                            fontSize: 10,
                            padding: '2px 8px',
                            borderRadius: 10,
                            background: viewingUserDetails.user.isActive !== false ? 'rgba(74,222,128,0.15)' : 'rgba(239,68,68,0.18)',
                            color: viewingUserDetails.user.isActive !== false ? '#4ade80' : '#f87171',
                            fontWeight: 700,
                          }}>
                            {viewingUserDetails.user.isActive !== false ? 'ACTIVE' : 'SUSPENDED'}
                          </span>
                        </div>
                        <div style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 2, overflowWrap: 'anywhere' }}>{viewingUserDetails.user.email}</div>
                        <div style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 4 }}>
                          Joined {new Date(viewingUserDetails.user.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                          {' • '}Privacy: <strong>{viewingUserDetails.user.projectAddPrivacy || 'anyone'}</strong>
                          {viewingUserDetails.user.lastLogin && (
                            <> • Last Login: {new Date(viewingUserDetails.user.lastLogin).toLocaleString('en-IN')}</>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setViewingUserDetails(null)}
                      style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, padding: 6, color: 'var(--text-muted)', cursor: 'pointer' }}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  {/* Quick Root Actions */}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20, padding: 12, borderRadius: 12, background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
                    <button
                      type="button"
                      onClick={() => handleImpersonateUser(viewingUserDetails.user._id, viewingUserDetails.user.name)}
                      style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid rgba(56,189,248,0.35)', background: 'rgba(56,189,248,0.14)', color: '#38bdf8', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      <Eye size={13} /> Open Live View as User
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = viewingUserDetails.user._id;
                        const targetName = viewingUserDetails.user.name;
                        setViewingUserDetails(null);
                        setActivityUserFilter({ id: targetId, label: targetName });
                        setActivityPage(1);
                        setActiveTab('activity');
                      }}
                      style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid rgba(56,189,248,0.28)', background: 'rgba(56,189,248,0.08)', color: '#7dd3fc', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      <Activity size={13} /> API Activity & IPs
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const match = users.find((u) => u._id === viewingUserDetails.user._id);
                        if (match) {
                          openCustomizeAccess(match);
                        } else {
                          openCustomizeAccess({
                            _id: viewingUserDetails.user._id,
                            name: viewingUserDetails.user.name,
                            email: viewingUserDetails.user.email,
                            avatar: viewingUserDetails.user.avatar,
                            isActive: viewingUserDetails.user.isActive !== false,
                            isSuperAdmin: Boolean(viewingUserDetails.user.isSuperAdmin),
                            isClockedIn: Boolean(viewingUserDetails.user.isClockedIn),
                            createdAt: viewingUserDetails.user.createdAt,
                            subscription: viewingUserDetails.subscription,
                            ownedProjectsCount: viewingUserDetails.projects.owned.length,
                            memberProjectsCount: viewingUserDetails.projects.memberships.length,
                          });
                        }
                      }}
                      style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid rgba(129,140,248,0.35)', background: 'rgba(129,140,248,0.14)', color: '#a5b4fc', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      <SlidersHorizontal size={13} /> Customize Access / Custom Days
                    </button>
                    {!viewingUserDetails.subscription.isLifetime && (
                      <button
                        type="button"
                        onClick={() => handleGrantLifetime({
                          _id: viewingUserDetails.user._id,
                          name: viewingUserDetails.user.name,
                          email: viewingUserDetails.user.email,
                          avatar: viewingUserDetails.user.avatar,
                          isActive: viewingUserDetails.user.isActive !== false,
                          isSuperAdmin: Boolean(viewingUserDetails.user.isSuperAdmin),
                          isClockedIn: Boolean(viewingUserDetails.user.isClockedIn),
                          createdAt: viewingUserDetails.user.createdAt,
                          subscription: viewingUserDetails.subscription,
                          ownedProjectsCount: viewingUserDetails.projects.owned.length,
                          memberProjectsCount: viewingUserDetails.projects.memberships.length,
                        })}
                        style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid rgba(251,191,36,0.35)', background: 'rgba(251,191,36,0.12)', color: '#fbbf24', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                      >
                        <Crown size={13} /> Grant VIP Lifetime
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggleUserStatus({
                        _id: viewingUserDetails.user._id,
                        name: viewingUserDetails.user.name,
                        email: viewingUserDetails.user.email,
                        avatar: viewingUserDetails.user.avatar,
                        isActive: viewingUserDetails.user.isActive !== false,
                        isSuperAdmin: Boolean(viewingUserDetails.user.isSuperAdmin),
                        isClockedIn: Boolean(viewingUserDetails.user.isClockedIn),
                        createdAt: viewingUserDetails.user.createdAt,
                        subscription: viewingUserDetails.subscription,
                        ownedProjectsCount: viewingUserDetails.projects.owned.length,
                        memberProjectsCount: viewingUserDetails.projects.memberships.length,
                      })}
                      style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.04)', color: 'var(--text-primary)', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      {viewingUserDetails.user.isActive !== false ? <Ban size={13} /> : <UserCheck size={13} />}
                      {viewingUserDetails.user.isActive !== false ? 'Suspend Account' : 'Activate Account'}
                    </button>
                    {viewingUserDetails.user._id !== user?._id && (
                      <button
                        type="button"
                        onClick={() => handleDeleteUser({
                          _id: viewingUserDetails.user._id,
                          name: viewingUserDetails.user.name,
                          email: viewingUserDetails.user.email,
                          avatar: viewingUserDetails.user.avatar,
                          isActive: viewingUserDetails.user.isActive !== false,
                          isSuperAdmin: Boolean(viewingUserDetails.user.isSuperAdmin),
                          isClockedIn: Boolean(viewingUserDetails.user.isClockedIn),
                          createdAt: viewingUserDetails.user.createdAt,
                          subscription: viewingUserDetails.subscription,
                          ownedProjectsCount: viewingUserDetails.projects.owned.length,
                          memberProjectsCount: viewingUserDetails.projects.memberships.length,
                        })}
                        style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.1)', color: '#f87171', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                      >
                        <Trash2 size={13} /> Delete User Forever
                      </button>
                    )}
                  </div>

                  {/* Modal Sub-Tabs */}
                  <div className="tf-tabs-bar" style={{ marginBottom: 18 }}>
                    {[
                      { id: 'overview', label: 'Subscription & Billing', icon: Sparkles },
                      { id: 'projects', label: `Projects (${viewingUserDetails.projects.memberships.length})`, icon: Briefcase },
                      { id: 'tasks', label: `Tasks (${viewingUserDetails.tasks.breakdown.total || 0})`, icon: CheckSquare },
                      { id: 'attendance', label: `Attendance & Meetings`, icon: Clock },
                    ].map((t) => {
                      const Icon = t.icon;
                      const active = userDetailTab === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setUserDetailTab(t.id as typeof userDetailTab)}
                          style={{
                            background: 'none',
                            border: 'none',
                            borderBottom: active ? '2px solid #fbbf24' : '2px solid transparent',
                            padding: '8px 12px',
                            color: active ? '#fbbf24' : 'var(--text-secondary)',
                            fontSize: 13,
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          <Icon size={14} /> {t.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* SUB-TAB 1: Subscription & History */}
                  {userDetailTab === 'overview' && (
                    <div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: 12, marginBottom: 20 }}>
                        <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Current Plan</div>
                          <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginTop: 4 }}>
                            {viewingUserDetails.subscription.plan.toUpperCase()} {viewingUserDetails.subscription.isLifetime ? '(VIP)' : ''}
                          </div>
                        </div>
                        <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Status</div>
                          <div style={{ marginTop: 4 }}>{getSubBadge(viewingUserDetails.subscription)}</div>
                        </div>
                        <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Access Ends</div>
                          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginTop: 4 }}>
                            {viewingUserDetails.subscription.isLifetime
                              ? 'Never'
                              : viewingUserDetails.subscription.currentPeriodEnd
                              ? new Date(viewingUserDetails.subscription.currentPeriodEnd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                              : '—'}
                          </div>
                        </div>
                        <div style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Days Remaining</div>
                          <div style={{ fontSize: 16, fontWeight: 700, color: '#4ade80', marginTop: 4 }}>
                            {viewingUserDetails.subscription.isLifetime ? 'Unlimited' : `${viewingUserDetails.subscription.daysRemaining} days`}
                          </div>
                        </div>
                      </div>

                      <h4 style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 10px' }}>
                        Payment & Admin Override History
                      </h4>
                      {(!viewingUserDetails.subscription.history || viewingUserDetails.subscription.history.length === 0) ? (
                        <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '16px 0' }}>No payment or access override history yet.</div>
                      ) : (
                        <div className="tf-scroll-x">
                          <table style={{ width: '100%', minWidth: 520, borderCollapse: 'collapse', fontSize: 12 }}>
                            <thead>
                              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--text-muted)', textAlign: 'left' }}>
                                <th style={{ padding: '8px 10px' }}>Date</th>
                                <th style={{ padding: '8px 10px' }}>Description / Plan</th>
                                <th style={{ padding: '8px 10px' }}>Amount</th>
                                <th style={{ padding: '8px 10px' }}>Source</th>
                                <th style={{ padding: '8px 10px' }}>ID</th>
                              </tr>
                            </thead>
                            <tbody>
                              {[...viewingUserDetails.subscription.history].reverse().map((h, i) => (
                                <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                                  <td style={{ padding: '8px 10px', color: 'var(--text-secondary)' }}>{new Date(h.paidAt).toLocaleDateString('en-IN')}</td>
                                  <td style={{ padding: '8px 10px', color: 'var(--text-primary)' }}>{h.plan}</td>
                                  <td style={{ padding: '8px 10px', color: '#4ade80' }}>₹{h.amount}</td>
                                  <td style={{ padding: '8px 10px', color: 'var(--text-muted)' }}>{h.gateway || h.method || 'Razorpay'}</td>
                                  <td style={{ padding: '8px 10px', color: 'var(--text-muted)', fontFamily: 'DM Mono, monospace' }}>{h.paymentId || '—'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* SUB-TAB 2: Projects & Roles */}
                  {userDetailTab === 'projects' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {viewingUserDetails.projects.memberships.length === 0 ? (
                        <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '20px 0' }}>User does not belong to any projects yet.</div>
                      ) : (
                        viewingUserDetails.projects.memberships.map((m) => (
                          <div key={m._id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, padding: '12px 16px', borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <div style={{ width: 10, height: 10, borderRadius: 3, background: m.project.color || 'var(--accent-primary)' }} />
                              <div>
                                <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: 14 }}>{m.project.name}</div>
                                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                  Role: <strong style={{ color: m.role === 'admin' ? '#fbbf24' : 'var(--text-secondary)' }}>{m.role.toUpperCase()}</strong>
                                  {' • '}Status: {m.project.status}
                                  {m.project.isDeleted && ' • (IN TRASH)'}
                                </div>
                              </div>
                            </div>
                            {!m.project.isDeleted && (
                              <Link
                                href={`/projects/${m.project._id}`}
                                style={{ fontSize: 12, color: '#a5b4fc', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                              >
                                Open Workspace <ExternalLink size={12} />
                              </Link>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {/* SUB-TAB 3: Tasks */}
                  {userDetailTab === 'tasks' && (
                    <div>
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
                        {Object.entries(viewingUserDetails.tasks.breakdown).map(([k, v]) => (
                          <div key={k} style={{ padding: '8px 14px', borderRadius: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', fontSize: 12 }}>
                            <span style={{ color: 'var(--text-muted)', textTransform: 'capitalize' }}>{k.replace('_', ' ')}: </span>
                            <strong style={{ color: 'var(--text-primary)' }}>{v}</strong>
                          </div>
                        ))}
                        <div style={{ padding: '8px 14px', borderRadius: 10, background: 'rgba(129,140,248,0.1)', border: '1px solid rgba(129,140,248,0.25)', fontSize: 12 }}>
                          <span style={{ color: '#a5b4fc' }}>Tasks Created: </span>
                          <strong style={{ color: '#fff' }}>{viewingUserDetails.tasks.createdCount}</strong>
                        </div>
                      </div>

                      {viewingUserDetails.tasks.recentAssigned.length === 0 ? (
                        <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>No assigned tasks.</div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {viewingUserDetails.tasks.recentAssigned.map((t) => (
                            <div key={t._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '10px 14px', borderRadius: 10, background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', fontSize: 13 }}>
                              <div>
                                <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{t.title}</div>
                                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                  {t.project?.name || 'Project'} • Priority: {t.priority}
                                </div>
                              </div>
                              <span style={{ fontSize: 11, padding: '3px 8px', borderRadius: 8, background: 'rgba(255,255,255,0.06)', color: 'var(--text-secondary)', textTransform: 'capitalize' }}>
                                {t.status.replace('_', ' ')}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* SUB-TAB 4: Attendance & Meetings */}
                  {userDetailTab === 'attendance' && (
                    <div>
                      <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
                        <div style={{ padding: '10px 16px', borderRadius: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', fontSize: 12 }}>
                          Current Shift: <strong style={{ color: viewingUserDetails.user.isClockedIn ? '#4ade80' : 'var(--text-muted)' }}>{viewingUserDetails.user.isClockedIn ? 'Clocked In' : 'Clocked Out'}</strong>
                        </div>
                        <div style={{ padding: '10px 16px', borderRadius: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', fontSize: 12 }}>
                          Recent Shifts: <strong style={{ color: 'var(--text-primary)' }}>{viewingUserDetails.attendance.totalLogs}</strong>
                        </div>
                        <div style={{ padding: '10px 16px', borderRadius: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', fontSize: 12 }}>
                          Logged Time: <strong style={{ color: '#38bdf8' }}>{Math.round(viewingUserDetails.attendance.totalWorkedMinutes / 60)}h {viewingUserDetails.attendance.totalWorkedMinutes % 60}m</strong>
                        </div>
                      </div>

                      <h4 style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 8px' }}>Recent Attendance Logs</h4>
                      {viewingUserDetails.attendance.logs.length === 0 ? (
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>No attendance logs recorded.</div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 18 }}>
                          {viewingUserDetails.attendance.logs.slice(0, 8).map((log) => (
                            <div key={log._id} style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, padding: '8px 12px', borderRadius: 8, background: 'rgba(255,255,255,0.02)', fontSize: 12 }}>
                              <span style={{ color: 'var(--text-secondary)' }}>
                                {new Date(log.clockIn).toLocaleString('en-IN')} → {new Date(log.clockOut).toLocaleTimeString('en-IN')}
                                {(log.clockInIp || log.clockOutIp) && (
                                  <span style={{ marginLeft: 8, fontFamily: 'DM Mono, monospace', color: '#38bdf8', fontSize: 11 }}>
                                    [{log.clockInIp || '—'} → {log.clockOutIp || '—'}]
                                  </span>
                                )}
                              </span>
                              <span style={{ color: '#4ade80', fontWeight: 600 }}>{log.durationMinutes} min</span>
                            </div>
                          ))}
                        </div>
                      )}

                      <h4 style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 8px' }}>Meetings ({viewingUserDetails.meetings.length})</h4>
                      {viewingUserDetails.meetings.length === 0 ? (
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>No meetings found.</div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {viewingUserDetails.meetings.slice(0, 6).map((mt) => (
                            <div key={mt._id} style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, padding: '8px 12px', borderRadius: 8, background: 'rgba(255,255,255,0.02)', fontSize: 12 }}>
                              <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{mt.title}</span>
                              <span style={{ color: 'var(--text-muted)' }}>{new Date(mt.startTime).toLocaleDateString('en-IN')} • {mt.status}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </main>

      {/* ══ Super Admin Action Confirmation Card ══ */}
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
