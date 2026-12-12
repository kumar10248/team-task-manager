import type { AdminAction, AdminPermissions, AdminSection } from './api';

type AdminLikeUser = {
  email?: string | null;
  isSuperAdmin?: boolean;
  isAdmin?: boolean;
  adminPermissions?: Partial<AdminPermissions> | null;
} | null | undefined;

export function isAuthorizedSuperAdminAccount(user?: AdminLikeUser): boolean {
  return Boolean(user?.isSuperAdmin);
}

/** Staff admin account created by the Super Admin (not a Super Admin itself). */
export function isStaffAdminAccount(user?: AdminLikeUser): boolean {
  return Boolean(user?.isAdmin && !user?.isSuperAdmin);
}

/** Anyone who may open the /admin panel: the Super Admin or a staff admin. */
export function isAdminPanelAccount(user?: AdminLikeUser): boolean {
  return isAuthorizedSuperAdminAccount(user) || isStaffAdminAccount(user);
}

export interface AdminSectionMeta {
  key: AdminSection;
  label: string;
  href: string;
  description: string;
  /** Actions that exist on this page (others are not offered in the permission editor). */
  actions: AdminAction[];
  /** What each action means on this page, shown in the permission editor. */
  actionHints: Partial<Record<AdminAction, string>>;
}

export const ADMIN_SECTIONS: AdminSectionMeta[] = [
  { key: 'overview', label: 'Overview', href: '/admin', description: 'Platform KPIs', actions: ['read'], actionHints: { read: 'View dashboard' } },
  {
    key: 'users', label: 'Users & Access', href: '/admin/users', description: 'Accounts & trials',
    actions: ['read', 'update', 'delete'],
    actionHints: { read: 'View users', update: 'Plans, page access, activate/deactivate', delete: 'Delete users' },
  },
  {
    key: 'attendance', label: 'Attendance', href: '/admin/attendance', description: 'Live shifts & logs',
    actions: ['read', 'update'],
    actionHints: { read: 'View shifts', update: 'Office IP policy, force clock-out' },
  },
  {
    key: 'projects', label: 'Workspaces', href: '/admin/projects', description: 'Projects & tasks',
    actions: ['read', 'delete'],
    actionHints: { read: 'View workspaces', delete: 'Delete workspaces' },
  },
  {
    key: 'trash', label: 'Trash & Recovery', href: '/admin/trash', description: 'Soft-deleted items',
    actions: ['read', 'update', 'delete'],
    actionHints: { read: 'View trash', update: 'Restore items', delete: 'Delete forever' },
  },
  { key: 'payments', label: 'Payments & Log', href: '/admin/payments', description: 'Revenue & overrides', actions: ['read'], actionHints: { read: 'View payments & invoices' } },
  { key: 'activity', label: 'API Activity & IPs', href: '/admin/activity', description: 'Live audit trail', actions: ['read'], actionHints: { read: 'View audit log & notifications' } },
  {
    key: 'blogs', label: 'Blog', href: '/admin/blogs', description: 'Public blog posts',
    actions: ['read', 'create', 'update', 'delete'],
    actionHints: { read: 'View posts', create: 'Write posts', update: 'Edit & publish', delete: 'Delete posts' },
  },
  {
    key: 'faqs', label: 'FAQ', href: '/admin/faqs', description: 'Public FAQ questions',
    actions: ['read', 'create', 'update', 'delete'],
    actionHints: { read: 'View FAQs', create: 'Add questions', update: 'Edit, publish & reorder', delete: 'Delete questions' },
  },
];

export const ADMIN_ACTIONS: AdminAction[] = ['read', 'create', 'update', 'delete'];

export const ADMIN_ACTION_LABELS: Record<AdminAction, string> = {
  read: 'View',
  create: 'Create',
  update: 'Edit',
  delete: 'Delete',
};

/** A permission map with every flag off. */
export function emptyAdminPermissions(): AdminPermissions {
  const out = {} as AdminPermissions;
  for (const section of ADMIN_SECTIONS) {
    out[section.key] = { read: false, create: false, update: false, delete: false };
  }
  return out;
}

/** Completes a partial map and enforces "any write implies read" (mirrors the server). */
export function normalizeAdminPermissions(input?: Partial<AdminPermissions> | null): AdminPermissions {
  const out = emptyAdminPermissions();
  for (const section of ADMIN_SECTIONS) {
    const raw = input?.[section.key];
    for (const action of ADMIN_ACTIONS) {
      out[section.key][action] = section.actions.includes(action) && raw?.[action] === true;
    }
    const flags = out[section.key];
    if (flags.create || flags.update || flags.delete) flags.read = true;
  }
  return out;
}

export function hasAdminPermission(user: AdminLikeUser, section: AdminSection, action: AdminAction = 'read'): boolean {
  if (!user) return false;
  if (isAuthorizedSuperAdminAccount(user)) return true;
  if (!isStaffAdminAccount(user)) return false;
  return normalizeAdminPermissions(user.adminPermissions)[section][action];
}

/** Which admin section a /admin path belongs to; `'admins'` is Super Admin only. */
export function getAdminSectionForPath(pathname: string | null | undefined): AdminSection | 'admins' | null {
  const path = (pathname || '').split('?')[0].replace(/\/+$/, '') || '/';
  if (path === '/admin') return 'overview';
  if (path === '/admin/admins' || path.startsWith('/admin/admins/')) return 'admins';
  const match = ADMIN_SECTIONS.find((s) => s.href !== '/admin' && (path === s.href || path.startsWith(`${s.href}/`)));
  return match ? match.key : null;
}

/** First admin page this account may open (staff admins may lack Overview). */
export function getAdminHomeRoute(user: AdminLikeUser): string | null {
  if (isAuthorizedSuperAdminAccount(user)) return '/admin';
  const first = ADMIN_SECTIONS.find((s) => hasAdminPermission(user, s.key, 'read'));
  return first ? first.href : null;
}
