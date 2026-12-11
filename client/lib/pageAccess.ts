import { getAdminHomeRoute, isAdminPanelAccount, isAuthorizedSuperAdminAccount } from './adminConfig';
import type { AccessScope, AppPageKey, User } from './api';

export interface AppPageOption {
  key: AppPageKey;
  label: string;
  href: string;
  description: string;
}

export const ALL_APP_PAGES: AppPageOption[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    href: '/dashboard',
    description: 'Overview metrics, analytics & recent activity',
  },
  {
    key: 'projects',
    label: 'Projects',
    href: '/projects',
    description: 'Workspaces, boards, tasks, docs, discussions & modules',
  },
  {
    key: 'tasks',
    label: 'My Tasks',
    href: '/tasks',
    description: 'Assigned tasks tracker across projects',
  },
  {
    key: 'attendance',
    label: 'Attendance',
    href: '/attendance',
    description: 'Clock In/Out, shift logs & office IP policy',
  },
  {
    key: 'meetings',
    label: 'Meetings',
    href: '/meetings',
    description: 'Scheduled meetings & WebRTC video rooms',
  },
  {
    key: 'billing',
    label: 'Billing',
    href: '/billing',
    description: 'Subscription plans, invoices & upgrades',
  },
  {
    key: 'settings',
    label: 'Settings',
    href: '/settings',
    description: 'Profile, notifications, password & privacy settings',
  },
];

export const ALL_PAGE_KEYS: AppPageKey[] = ALL_APP_PAGES.map((p) => p.key);

export function getPageKeyForPath(pathname: string | null | undefined): AppPageKey | null {
  const path = (pathname || '').split('?')[0];
  if (path === '/dashboard' || path.startsWith('/dashboard/')) return 'dashboard';
  if (path === '/projects' || path.startsWith('/projects/')) return 'projects';
  if (path === '/tasks' || path.startsWith('/tasks/')) return 'tasks';
  if (path === '/attendance' || path.startsWith('/attendance/')) return 'attendance';
  if (path === '/meetings' || path.startsWith('/meetings/') || path.startsWith('/room/')) return 'meetings';
  if (path === '/billing' || path.startsWith('/billing/')) return 'billing';
  if (path === '/settings' || path.startsWith('/settings/')) return 'settings';
  return null;
}

export function getUserAllowedPages(
  user?: Pick<User, 'email' | 'isSuperAdmin' | 'accessScope' | 'allowedPages'> | null
): AppPageKey[] {
  if (!user) return [];
  if (user.isSuperAdmin || isAuthorizedSuperAdminAccount(user)) return [...ALL_PAGE_KEYS];
  if ((user.accessScope as AccessScope | undefined) !== 'custom') return [...ALL_PAGE_KEYS];
  const validSet = new Set<AppPageKey>(ALL_PAGE_KEYS);
  return Array.isArray(user.allowedPages)
    ? Array.from(new Set(user.allowedPages.filter((p): p is AppPageKey => validSet.has(p))))
    : [];
}

export function hasPageAccess(
  user: Pick<User, 'email' | 'isSuperAdmin' | 'accessScope' | 'allowedPages'> | null | undefined,
  pageKey: AppPageKey | null | undefined
): boolean {
  if (!pageKey) return true;
  if (!user) return false;
  if (user.isSuperAdmin || isAuthorizedSuperAdminAccount(user)) return true;
  if (user.accessScope !== 'custom') return true;
  return getUserAllowedPages(user).includes(pageKey);
}

export function hasManualPageGrant(
  user: Pick<User, 'accessScope' | 'pageAccessOverride'> | null | undefined
): boolean {
  if (!user) return false;
  return user.accessScope === 'custom' || user.pageAccessOverride === true;
}

export function getDefaultHomeRoute(
  user: Pick<User, 'email' | 'isSuperAdmin' | 'isAdmin' | 'adminPermissions' | 'accessScope' | 'allowedPages'> | null | undefined
): string {
  if (!user) return '/login';
  if (isAdminPanelAccount(user)) return getAdminHomeRoute(user) || '/admin';
  const allowed = getUserAllowedPages(user);
  const firstPage = ALL_APP_PAGES.find((p) => allowed.includes(p.key));
  return firstPage ? firstPage.href : '/dashboard';
}
