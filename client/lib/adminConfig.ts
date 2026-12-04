export const SUPER_ADMIN_EMAIL = (
  process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAIL || ''
)
  .trim()
  .toLowerCase();

export function isAuthorizedSuperAdminEmail(email?: string | null): boolean {
  if (!SUPER_ADMIN_EMAIL || !email) return false;
  return email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

export function isAuthorizedSuperAdminAccount(
  user?: { email?: string | null; isSuperAdmin?: boolean } | null
): boolean {
  if (!user?.isSuperAdmin) return false;
  return SUPER_ADMIN_EMAIL ? isAuthorizedSuperAdminEmail(user.email) : true;
}
