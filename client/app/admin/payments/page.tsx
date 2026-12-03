'use client';
import { useEffect, useState, useCallback } from 'react';
import { adminApi, AdminMetrics } from '@/lib/api';
import { useToast } from '@/components/Toast';
import AdminPageHeader from '@/components/super-admin/AdminPageHeader';
import PaymentsTab from '@/components/super-admin/PaymentsTab';

export default function AdminPaymentsPage() {
  const toast = useToast();
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [loading, setLoading] = useState(true);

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

  return (
    <div style={{ maxWidth: 1360, margin: '0 auto' }}>
      <AdminPageHeader
        section="Payments & Log"
        title="Payment & Override Log"
        description="Track Razorpay subscription payments alongside Super Admin lifetime and custom-day overrides."
        onRefresh={() => void loadPayments()}
        refreshing={loading}
      />

      {loading && !metrics ? (
        <div className="glass-panel" style={{ height: 260, animation: 'pulse 1.5s infinite', opacity: 0.5 }} />
      ) : (
        metrics && <PaymentsTab metrics={metrics} />
      )}
    </div>
  );
}
