'use client';
import { AdminMetrics } from '@/lib/api';

interface PaymentsTabProps {
  metrics: AdminMetrics;
}

export default function PaymentsTab({ metrics }: PaymentsTabProps) {
  return (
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
  );
}
