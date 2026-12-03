export const SUPER_ADMIN_EMAIL = (
  process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAIL || 'kdevashish25@gmail.com'
)
  .trim()
  .toLowerCase();

export function isAuthorizedSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

export function isAuthorizedSuperAdminAccount(
  user?: { email?: string | null; isSuperAdmin?: boolean } | null
): boolean {
  return Boolean(user?.isSuperAdmin && isAuthorizedSuperAdminEmail(user.email));
}
