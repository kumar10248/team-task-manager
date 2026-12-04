/**
 * Checks whether the given user has Super Admin privileges stored in MongoDB (`User.isSuperAdmin`).
 */
function isAuthorizedSuperAdmin(user) {
  return Boolean(user && user.isSuperAdmin === true);
}

module.exports = {
  isAuthorizedSuperAdmin,
};
