'use client';
import { useEffect, useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { adminApi, AdminMetrics, AdminUser, AccessScope, AppPageKey } from '@/lib/api';
import { getUserAllowedPages } from '@/lib/pageAccess';
import { useToast } from '@/components/Toast';
import AdminPageHeader from '@/components/super-admin/AdminPageHeader';
import PaymentsTab from '@/components/super-admin/PaymentsTab';

const PageAccessModal = dynamic(() => import('@/components/super-admin/PageAccessModal'));

export default function AdminPaymentsClient({
  initialMetrics = null,
}: {
  initialMetrics?: AdminMetrics | null;
} = {}) {
  const toast = useToast();
  const [metrics, setMetrics] = useState<AdminMetrics | null>(initialMetrics);
  const [loading, setLoading] = useState(!initialMetrics);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getMetrics();
      if (res.success) setMetrics(res.metrics);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load payment log', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadPayments();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadPayments]);

  const handleOpenUserAccess = async (userId: string) => {
    setActionLoading(userId);
    try {
      const res = await adminApi.getUserDetails(userId);
      if (res.success && res.account) {
        const d = res.account;
        setEditingUser({
          _id: d.user._id,
          name: d.user.name,
          email: d.user.email,
          avatar: d.user.avatar,
          isActive: d.user.isActive !== false,
          isSuperAdmin: Boolean(d.user.isSuperAdmin),
          accessScope: d.user.accessScope === 'custom' ? 'custom' : 'all',
          allowedPages: getUserAllowedPages(d.user),
          isClockedIn: Boolean(d.user.isClockedIn),
          createdAt: d.user.createdAt,
          subscription: d.subscription,
          ownedProjectsCount: d.projects.owned.length,
          memberProjectsCount: d.projects.memberships.length,
        });
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load user access details', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleApplyAccess = async (payload: {
    accessScope: AccessScope;
    allowedPages: AppPageKey[];
  }) => {
    if (!editingUser) return;
    setActionLoading(editingUser._id);
    try {
      const res = await adminApi.updatePageAccess(editingUser._id, payload);
      if (res.success) {
        toast(res.message || `Updated page access for ${editingUser.name}`, 'success');
        setEditingUser(null);
        await loadPayments();
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update page access', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div style={{ maxWidth: 1360, margin: '0 auto' }}>
      <AdminPageHeader
        section="Payments & Log"
        title="Payment & Override Log"
        description="Track Razorpay payments and immediately grant Everything or Page-Wise module access after payment."
        onRefresh={() => void loadPayments()}
        refreshing={loading}
      />

      {loading && !metrics ? (
        <div className="glass-panel" style={{ height: 260, animation: 'pulse 1.5s infinite', opacity: 0.5 }} />
      ) : (
        metrics && (
          <PaymentsTab
            metrics={metrics}
            actionLoading={actionLoading}
            onManageUserAccess={(uid) => void handleOpenUserAccess(uid)}
          />
        )
      )}

      {editingUser && (
        <PageAccessModal
          user={editingUser}
          actionLoading={actionLoading}
          onClose={() => setEditingUser(null)}
          onApply={handleApplyAccess}
        />
      )}
    </div>
  );
}
