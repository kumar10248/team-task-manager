export function isAuthorizedSuperAdminAccount(
  user?: { email?: string | null; isSuperAdmin?: boolean } | null
): boolean {
  return Boolean(user?.isSuperAdmin);
}
