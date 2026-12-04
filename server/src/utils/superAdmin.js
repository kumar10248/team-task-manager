function getAllowedSuperAdminEmail() {
  return (
    process.env.SUPER_ADMIN_EMAIL ||
    process.env.INITIAL_SUPER_ADMIN_EMAIL ||
    ''
  )
    .trim()
    .toLowerCase();
}

function isAllowedSuperAdminEmail(email) {
  const allowedEmail = getAllowedSuperAdminEmail();
  if (!allowedEmail || !email) return false;
  return String(email).trim().toLowerCase() === allowedEmail;
}

function isAuthorizedSuperAdmin(user) {
  return Boolean(user && user.isSuperAdmin && isAllowedSuperAdminEmail(user.email));
}

module.exports = {
  getAllowedSuperAdminEmail,
  isAllowedSuperAdminEmail,
  isAuthorizedSuperAdmin,
};
