'use client';
import { useEffect, useState, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { useAdminCan } from '@/lib/useAdminCan';
import { adminApi, tokenHelpers, AdminUser, AdminUserFullDetails, AccessScope, AppPageKey } from '@/lib/api';
import { getDefaultHomeRoute } from '@/lib/pageAccess';
import { buildUrlWithParams, pushWithLoader } from '@/lib/urlNav';
import { useToast } from '@/components/Toast';
import ConfirmModal from '@/components/ConfirmModal';
import AdminPageHeader from '@/components/super-admin/AdminPageHeader';
import UsersTab from '@/components/super-admin/UsersTab';

const SubscriptionAccessModal = dynamic(() => import('@/components/super-admin/SubscriptionAccessModal'));
const PageAccessModal = dynamic(() => import('@/components/super-admin/PageAccessModal'));
const UserAccountModal = dynamic(() => import('@/components/super-admin/UserAccountModal'));

export default function AdminUsersClient({
  initialUsers,
  initialSearch = '',
  initialStatus = 'all',
}: {
  initialUsers?: AdminUser[] | null;
  initialSearch?: string;
  initialStatus?: string;
} = {}) {
  const { user } = useAuth();
  const can = useAdminCan();
  const isSuper = Boolean(user?.isSuperAdmin);
  const canUpdate = can('users', 'update');
  const canDelete = can('users', 'delete');
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const urlSearch = searchParams?.get('search') ?? initialSearch;
  const statusFilter = searchParams?.get('status') ?? initialStatus;
  const filterKey = `${urlSearch}|${statusFilter}`;
  const [users, setUsers] = useState<AdminUser[]>(
    (initialUsers || []).filter((u) => !u.isSuperAdmin)
  );
  const [search, setSearch] = useState(urlSearch);
  const [loading, setLoading] = useState(!initialUsers);
  const initialHydratedKeyRef = useRef<string | null>(initialUsers ? filterKey : null);

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === urlSearch.trim()) return;
    const timer = setTimeout(() => {
      pushWithLoader(
        router,
        buildUrlWithParams('/admin/users', searchParams?.toString() || '', {
          search: trimmed || null,
        })
      );
    }, 350);
    return () => clearTimeout(timer);
  }, [search, urlSearch, router, searchParams]);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const [viewingUserDetails, setViewingUserDetails] = useState<AdminUserFullDetails | null>(null);
  const [loadingUserDetails, setLoadingUserDetails] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [editingPageAccessUser, setEditingPageAccessUser] = useState<AdminUser | null>(null);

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

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getUsers({ search: urlSearch, status: statusFilter });
      if (res.success) {
        setUsers(
          (res.users || []).filter((u) => !u.isSuperAdmin)
        );
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load users', 'error');
    } finally {
      setLoading(false);
    }
  }, [urlSearch, statusFilter, toast]);

  useEffect(() => {
    if (initialHydratedKeyRef.current === filterKey) {
      return;
    }
    initialHydratedKeyRef.current = null;
    const timer = setTimeout(() => {
      void loadUsers();
    }, 0);
    return () => clearTimeout(timer);
  }, [filterKey, loadUsers]);

  const handleImpersonateUser = async (userId: string, userName: string) => {
    setActionLoading(userId);
    try {
      const res = await adminApi.impersonateUser(userId);
      if (res.success && res.token) {
        await tokenHelpers.setSession(res.token);
        toast(`Opening live view as ${userName}…`, 'success');
        window.location.href = getDefaultHomeRoute(res.user);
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
        await loadUsers();
        if (viewingUserDetails?.user._id === targetId) void openFullUserView(targetId);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update access', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleApplyPageAccess = async (payload: {
    accessScope: AccessScope;
    allowedPages: AppPageKey[];
  }) => {
    if (!editingPageAccessUser) return;
    setActionLoading(editingPageAccessUser._id);
    try {
      const res = await adminApi.updatePageAccess(editingPageAccessUser._id, payload);
      if (res.success) {
        toast(res.message || `Updated page access for ${editingPageAccessUser.name}`, 'success');
        const targetId = editingPageAccessUser._id;
        setEditingPageAccessUser(null);
        await loadUsers();
        if (viewingUserDetails?.user._id === targetId) void openFullUserView(targetId);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update page access', 'error');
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
          Grant permanent <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>LIFETIME PRO</strong> access to{' '}
          <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>{u.name}</strong> ({u.email})?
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
            await loadUsers();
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
          <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>{u.name}</strong> ({u.email})?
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
            await loadUsers();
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
          <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>{u.name}</strong> {nextState ? 'to' : 'from'} Super Admin?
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
            await loadUsers();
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
          <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>{u.name}</strong> ({u.email})?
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
            await loadUsers();
          }
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Failed to delete user', 'error');
        } finally {
          setActionLoading(null);
        }
      },
    });
  };

  return (
    <div style={{ maxWidth: 1360, margin: '0 auto' }}>
      <AdminPageHeader
        section="Users & Access"
        title={`Users & Subscriptions (${users.length})`}
        description="Search workspace accounts, inspect details, impersonate live sessions, or customize subscription access."
        onRefresh={() => void loadUsers()}
        refreshing={loading}
      />

      <UsersTab
        users={users}
        currentUserId={user?._id}
        search={search}
        statusFilter={statusFilter}
        loading={loading}
        filterKey={filterKey}
        actionLoading={actionLoading}
        onSearchChange={setSearch}
        buildStatusHref={(statusId) =>
          buildUrlWithParams('/admin/users', searchParams?.toString() || '', {
            status: statusId === 'all' ? null : statusId,
          })
        }
        onOpenUserDetails={openFullUserView}
        onImpersonate={isSuper ? handleImpersonateUser : undefined}
        onCustomizeAccess={canUpdate ? setEditingUser : undefined}
        onEditPageAccess={canUpdate ? setEditingPageAccessUser : undefined}
        onGrantLifetime={canUpdate ? handleGrantLifetime : undefined}
        onToggleUserStatus={canUpdate ? handleToggleUserStatus : undefined}
        onToggleSuperAdmin={isSuper ? handleToggleSuperAdmin : undefined}
        onDeleteUser={canDelete ? handleDeleteUser : undefined}
      />

      {editingUser && (
        <SubscriptionAccessModal
          user={editingUser}
          actionLoading={actionLoading}
          onClose={() => setEditingUser(null)}
          onApply={handleApplyCustomAccess}
        />
      )}

      {editingPageAccessUser && (
        <PageAccessModal
          user={editingPageAccessUser}
          actionLoading={actionLoading}
          onClose={() => setEditingPageAccessUser(null)}
          onApply={handleApplyPageAccess}
        />
      )}

      {(viewingUserDetails || loadingUserDetails) && (
        <UserAccountModal
          viewingUserDetails={viewingUserDetails}
          loadingUserDetails={loadingUserDetails}
          currentUserId={user?._id}
          users={users}
          onClose={() => setViewingUserDetails(null)}
          onImpersonate={isSuper ? handleImpersonateUser : undefined}
          onOpenApiActivity={!can('activity') ? undefined : (targetId, targetName) => {
            setViewingUserDetails(null);
            pushWithLoader(
              router,
              `/admin/activity?userId=${encodeURIComponent(targetId)}&userLabel=${encodeURIComponent(targetName)}`
            );
          }}
          onOpenAttendance={!can('attendance') ? undefined : (targetId) => {
            setViewingUserDetails(null);
            pushWithLoader(router, `/admin/attendance?userId=${encodeURIComponent(targetId)}`);
          }}
          onCustomizeAccess={canUpdate ? setEditingUser : undefined}
          onEditPageAccess={canUpdate ? setEditingPageAccessUser : undefined}
          onGrantLifetime={canUpdate ? handleGrantLifetime : undefined}
          onToggleUserStatus={canUpdate ? handleToggleUserStatus : undefined}
          onDeleteUser={canDelete ? handleDeleteUser : undefined}
        />
      )}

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
