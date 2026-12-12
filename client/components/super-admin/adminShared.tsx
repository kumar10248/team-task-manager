import { AccessScope, AdminUser, TrashItemType } from '@/lib/api';
import { getSubscriptionDisplayMeta } from '@/lib/subscriptionMeta';
import { Badge } from '@/components/ui/badge';

export const TRASH_TYPE_LABELS: Record<TrashItemType, { label: string; color: string; bg: string }> = {
  project: { label: 'Project', color: 'var(--color-primary)', bg: 'var(--color-primary-soft)' },
  task: { label: 'Task', color: 'var(--color-primary)', bg: 'var(--color-primary-soft)' },
  comment: { label: 'Comment', color: 'var(--color-neutral-text)', bg: 'var(--color-neutral-soft)' },
  meeting: { label: 'Meeting', color: 'var(--color-primary)', bg: 'var(--color-primary-soft)' },
  cycle: { label: 'Sprint Cycle', color: 'var(--color-neutral-text)', bg: 'var(--color-neutral-soft)' },
  module: { label: 'Module', color: 'var(--color-neutral-text)', bg: 'var(--color-neutral-soft)' },
  doc: { label: 'Document', color: 'var(--color-neutral-text)', bg: 'var(--color-neutral-soft)' },
  ticket: { label: 'Intake Ticket', color: 'var(--color-warning-text)', bg: 'var(--color-warning-bg)' },
  user: { label: 'User Account', color: 'var(--color-danger-text)', bg: 'var(--color-danger-bg)' },
  member: { label: 'Removed Member', color: 'var(--color-neutral-text)', bg: 'var(--color-neutral-soft)' },
  invitation: { label: 'Invitation', color: 'var(--color-neutral-text)', bg: 'var(--color-neutral-soft)' },
  blog: { label: 'Blog Post', color: 'var(--color-primary)', bg: 'var(--color-primary-soft)' },
  faq: { label: 'FAQ', color: 'var(--color-primary)', bg: 'var(--color-primary-soft)' },
};

export function getSubBadge(sub: AdminUser['subscription'], accessScope?: AccessScope | null) {
  const meta = getSubscriptionDisplayMeta(sub, accessScope);
  if (meta.isPageWiseOnly) {
    const isNotExpired = !sub.currentPeriodEnd || new Date(sub.currentPeriodEnd) > new Date();
    if (sub.status === 'trialing' && isNotExpired) {
      return (
        <Badge variant="warning">
          Trialing ({sub.daysRemaining}d left)
        </Badge>
      );
    }
    if (sub.status === 'expired' || sub.status === 'cancelled' || !isNotExpired) {
      return (
        <Badge variant="danger">
          Expired
        </Badge>
      );
    }
    return (
      <Badge variant="default">
        Page-Wise Only
      </Badge>
    );
  }
  if (meta.isLifetime) {
    return (
      <Badge variant="default">
        👑 Lifetime VIP (Admin)
      </Badge>
    );
  }
  const isNotExpired = !sub.currentPeriodEnd || new Date(sub.currentPeriodEnd) > new Date();
  if ((meta.isCustomGrant || meta.isManualGrant) && sub.status !== 'expired' && sub.status !== 'cancelled' && isNotExpired) {
    const daysLabel = meta.customDays || sub.daysRemaining || 0;
    return (
      <Badge variant="default">
        Custom ({daysLabel}d) • Super Admin
      </Badge>
    );
  }
  if (sub.status === 'active' && isNotExpired) {
    return (
      <Badge variant="success">
        Active • {sub.plan.toUpperCase()}
      </Badge>
    );
  }
  if (sub.status === 'trialing' && isNotExpired) {
    return (
      <Badge variant="warning">
        Trialing ({sub.daysRemaining}d left)
      </Badge>
    );
  }
  return (
    <Badge variant="danger">
      Expired
    </Badge>
  );
}
