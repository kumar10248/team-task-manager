const ALLOWED_SUPER_ADMIN_EMAIL = (
  process.env.SUPER_ADMIN_EMAIL ||
  process.env.INITIAL_SUPER_ADMIN_EMAIL ||
  'kdevashish25@gmail.com'
)
  .trim()
  .toLowerCase();

function getAllowedSuperAdminEmail() {
  return ALLOWED_SUPER_ADMIN_EMAIL;
}

function isAllowedSuperAdminEmail(email) {
  if (!email) return false;
  return String(email).trim().toLowerCase() === ALLOWED_SUPER_ADMIN_EMAIL;
}

function isAuthorizedSuperAdmin(user) {
  return Boolean(user && user.isSuperAdmin && isAllowedSuperAdminEmail(user.email));
}

module.exports = {
  getAllowedSuperAdminEmail,
  isAllowedSuperAdminEmail,
  isAuthorizedSuperAdmin,
};
