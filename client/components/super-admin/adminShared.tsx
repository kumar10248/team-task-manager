import { AccessScope, AdminUser, TrashItemType } from '@/lib/api';
import { getSubscriptionDisplayMeta } from '@/lib/subscriptionMeta';
import { Badge } from '@/components/ui/badge';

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
        <Badge variant="outline" className="border-amber-400/25 bg-amber-400/15 font-semibold text-amber-400">
          Trialing ({sub.daysRemaining}d left)
        </Badge>
      );
    }
    if (sub.status === 'expired' || sub.status === 'cancelled' || !isNotExpired) {
      return (
        <Badge variant="destructive" className="border border-red-400/30 bg-red-400/15 font-semibold text-red-400">
          Expired
        </Badge>
      );
    }
    return (
      <Badge variant="outline" className="border-sky-400/30 bg-sky-400/15 font-semibold text-sky-400">
        Page-Wise Only
      </Badge>
    );
  }
  if (meta.isLifetime) {
    return (
      <Badge variant="outline" className="gap-1 border-amber-400/40 bg-amber-400/20 font-bold text-amber-400">
        👑 Lifetime VIP (Admin)
      </Badge>
    );
  }
  const isNotExpired = !sub.currentPeriodEnd || new Date(sub.currentPeriodEnd) > new Date();
  if ((meta.isCustomGrant || meta.isManualGrant) && sub.status !== 'expired' && sub.status !== 'cancelled' && isNotExpired) {
    const daysLabel = meta.customDays || sub.daysRemaining || 0;
    return (
      <Badge variant="outline" className="border-indigo-400/35 bg-indigo-400/15 font-semibold text-indigo-200">
        Custom ({daysLabel}d) • Super Admin
      </Badge>
    );
  }
  if (sub.status === 'active' && isNotExpired) {
    return (
      <Badge variant="outline" className="border-emerald-400/30 bg-emerald-400/15 font-semibold text-emerald-400">
        Active • {sub.plan.toUpperCase()}
      </Badge>
    );
  }
  if (sub.status === 'trialing' && isNotExpired) {
    return (
      <Badge variant="outline" className="border-amber-400/25 bg-amber-400/15 font-semibold text-amber-400">
        Trialing ({sub.daysRemaining}d left)
      </Badge>
    );
  }
  return (
    <Badge variant="destructive" className="border border-red-400/30 bg-red-400/15 font-semibold text-red-400">
      Expired
    </Badge>
  );
}
