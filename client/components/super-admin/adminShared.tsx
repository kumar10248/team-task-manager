import { AccessScope, AdminUser, TrashItemType } from '@/lib/api';
import { getSubscriptionDisplayMeta } from '@/lib/subscriptionMeta';

export const TRASH_TYPE_LABELS: Record<TrashItemType, { label: string; color: string; bg: string }> = {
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

export function getSubBadge(sub: AdminUser['subscription'], accessScope?: AccessScope | null) {
  const meta = getSubscriptionDisplayMeta(sub, accessScope);
  if (meta.isPageWiseOnly) {
    const isNotExpired = !sub.currentPeriodEnd || new Date(sub.currentPeriodEnd) > new Date();
    if (sub.status === 'trialing' && isNotExpired) {
      return (
        <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: 'rgba(251, 191, 36, 0.12)', color: '#fbbf24', border: '1px solid rgba(251, 191, 36, 0.25)' }}>
          Trialing ({sub.daysRemaining}d left)
        </span>
      );
    }
    if (sub.status === 'expired' || sub.status === 'cancelled' || !isNotExpired) {
      return (
        <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: 'rgba(248, 113, 113, 0.15)', color: '#f87171', border: '1px solid rgba(248, 113, 113, 0.3)' }}>
          Expired
        </span>
      );
    }
    return (
      <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: 'rgba(56, 189, 248, 0.12)', color: '#38bdf8', border: '1px solid rgba(56, 189, 248, 0.3)' }}>
        Page-Wise Only
      </span>
    );
  }
  if (meta.isLifetime) {
    return (
      <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700, background: 'rgba(251, 191, 36, 0.2)', color: '#fbbf24', border: '1px solid rgba(251, 191, 36, 0.4)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        👑 Lifetime VIP (Admin)
      </span>
    );
  }
  const isNotExpired = !sub.currentPeriodEnd || new Date(sub.currentPeriodEnd) > new Date();
  if ((meta.isCustomGrant || meta.isManualGrant) && sub.status !== 'expired' && sub.status !== 'cancelled' && isNotExpired) {
    const daysLabel = meta.customDays || sub.daysRemaining || 0;
    return (
      <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: 'rgba(129, 140, 248, 0.16)', color: '#c7d2fe', border: '1px solid rgba(129, 140, 248, 0.35)' }}>
        Custom ({daysLabel}d) • Super Admin
      </span>
    );
  }
  if (sub.status === 'active' && isNotExpired) {
    return (
      <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: 'rgba(74, 222, 128, 0.15)', color: '#4ade80', border: '1px solid rgba(74, 222, 128, 0.3)' }}>
        Active • {sub.plan.toUpperCase()}
      </span>
    );
  }
  if (sub.status === 'trialing' && isNotExpired) {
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
}
