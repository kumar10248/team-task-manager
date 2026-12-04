'use client';
import { useEffect, useState, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  adminApi,
  AdminMetrics,
  AdminUser,
  AccessScope,
  AppPageKey,
  AdminPaymentsResponse,
  AdminPaymentGatewayFilter,
  AdminPaymentTransaction,
} from '@/lib/api';
import { getUserAllowedPages } from '@/lib/pageAccess';
import { buildUrlWithParams, pushWithLoader } from '@/lib/urlNav';
import { useToast } from '@/components/Toast';
import AdminPageHeader from '@/components/super-admin/AdminPageHeader';
import PaymentsTab from '@/components/super-admin/PaymentsTab';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Download } from 'lucide-react';

const PageAccessModal = dynamic(() => import('@/components/super-admin/PageAccessModal'));

const PAYMENTS_PAGE_SIZE = 50; // keep in sync with app/admin/payments/page.tsx

function parseGateway(value: string | null | undefined): AdminPaymentGatewayFilter {
  return value === 'razorpay' || value === 'admin' ? value : 'all';
}

export default function AdminPaymentsClient({
  initialMetrics = null,
  initialPayments = null,
  initialSearch = '',
  initialGateway = 'all',
  initialPage = 1,
}: {
  initialMetrics?: AdminMetrics | null;
  initialPayments?: AdminPaymentsResponse | null;
  initialSearch?: string;
  initialGateway?: AdminPaymentGatewayFilter;
  initialPage?: number;
} = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  // The URL is the source of truth for filters, so they survive refresh / back / share.
  const urlSearch = searchParams?.get('search') ?? initialSearch;
  const gateway = parseGateway(searchParams?.get('gateway') ?? initialGateway);
  const page = Math.max(1, Number(searchParams?.get('page') || initialPage || 1));
  const filterKey = `${urlSearch}|${gateway}|${page}`;

  const [metrics, setMetrics] = useState<AdminMetrics | null>(initialMetrics);
  const [loadingMetrics, setLoadingMetrics] = useState(!initialMetrics);
  const [payments, setPayments] = useState<AdminPaymentsResponse | null>(initialPayments);
  const [loadingPayments, setLoadingPayments] = useState(!initialPayments);
  const [searchInput, setSearchInput] = useState(urlSearch);
  const [exporting, setExporting] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const initialHydratedKeyRef = useRef<string | null>(initialPayments ? filterKey : null);

  const updateUrl = useCallback(
    (updates: Record<string, string | number | null | undefined>) => {
      pushWithLoader(router, buildUrlWithParams('/admin/payments', searchParams?.toString() || '', updates));
    },
    [router, searchParams]
  );

  // Debounce typing → URL → server query.
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === urlSearch.trim()) return;
    const timer = setTimeout(() => updateUrl({ search: trimmed || null, page: null }), 350);
    return () => clearTimeout(timer);
  }, [searchInput, urlSearch, updateUrl]);

  const loadMetrics = useCallback(async () => {
    setLoadingMetrics(true);
    try {
      const res = await adminApi.getMetrics();
      if (res.success) setMetrics(res.metrics);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load payment summary', 'error');
    } finally {
      setLoadingMetrics(false);
    }
  }, [toast]);

  const loadPayments = useCallback(async () => {
    setLoadingPayments(true);
    try {
      const res = await adminApi.getPayments({ search: urlSearch, gateway, page, limit: PAYMENTS_PAGE_SIZE });
      if (res.success) setPayments(res);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load payment log', 'error');
    } finally {
      setLoadingPayments(false);
    }
  }, [urlSearch, gateway, page, toast]);

  useEffect(() => {
    if (initialMetrics) return;
    const timer = setTimeout(() => void loadMetrics(), 0);
    return () => clearTimeout(timer);
  }, [initialMetrics, loadMetrics]);

  useEffect(() => {
    // Skip the first fetch when the server already rendered this exact filter combination.
    if (initialHydratedKeyRef.current === filterKey) return;
    initialHydratedKeyRef.current = null;
    const timer = setTimeout(() => void loadPayments(), 0);
    return () => clearTimeout(timer);
  }, [filterKey, loadPayments]);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadMetrics(), loadPayments()]);
  }, [loadMetrics, loadPayments]);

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

  const handleApplyAccess = async (payload: { accessScope: AccessScope; allowedPages: AppPageKey[] }) => {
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

  // Exports every row matching the current search + gateway filter (not just the visible page).
  const exportPaymentsCSV = async () => {
    setExporting(true);
    let txs: AdminPaymentTransaction[] = [];
    try {
      const res = await adminApi.getPayments({ search: urlSearch, gateway, export: true });
      txs = res.success ? res.transactions : [];
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to export payment log', 'error');
      setExporting(false);
      return;
    }
    setExporting(false);
    if (txs.length === 0) return;

    const headers = ['Date', 'User Name', 'User Email', 'Plan / Action', 'Amount (INR)', 'Gateway', 'Method', 'Payment / Grant ID', 'Order ID', 'Access Scope'];
    const escapeCSV = (val: string | number | null | undefined) => {
      const s = String(val ?? '');
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = txs.map((tx) =>
      [
        escapeCSV(new Date(tx.paidAt).toLocaleString('en-IN')),
        escapeCSV(tx.userName || 'User'),
        escapeCSV(tx.userEmail || '—'),
        escapeCSV(tx.plan),
        escapeCSV(tx.amount ?? 0),
        escapeCSV(tx.gateway || 'Razorpay'),
        escapeCSV(tx.method || 'UPI'),
        escapeCSV(tx.paymentId || '—'),
        escapeCSV(tx.orderId || '—'),
        escapeCSV(tx.userAccessScope === 'custom' ? `Custom (${tx.userAllowedPages?.length ?? 0})` : 'Everything'),
      ].join(',')
    );

    const csv = '﻿' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `payment_override_log_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1360px]">
      <AdminPageHeader
        section="Payments & Log"
        title="Payment & Override Log"
        description="Track Razorpay revenue, review Super Admin subscription grants, and configure post-payment page access."
        onRefresh={() => void refreshAll()}
        refreshing={loadingMetrics || loadingPayments}
        actions={
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={() => void exportPaymentsCSV()}
            disabled={exporting || (payments?.totalCount ?? 0) === 0}
            className="px-4"
          >
            <Download className="size-3.5" /> {exporting ? 'Exporting…' : 'Export CSV'}
          </Button>
        }
      />

      {!metrics || !payments ? (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-[108px] rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-[320px] rounded-2xl" />
        </div>
      ) : (
        <PaymentsTab
          metrics={metrics}
          payments={payments}
          loading={loadingPayments}
          filterKey={filterKey}
          search={searchInput}
          gateway={gateway}
          onSearchChange={setSearchInput}
          onGatewayChange={(next) => updateUrl({ gateway: next === 'all' ? null : next, page: null })}
          onPageChange={(next) => updateUrl({ page: next <= 1 ? null : next })}
          onResetFilters={() => {
            setSearchInput('');
            updateUrl({ search: null, gateway: null, page: null });
          }}
          actionLoading={actionLoading}
          onManageUserAccess={(uid) => void handleOpenUserAccess(uid)}
        />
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
