const { getUserAllowedPages } = require('./pageAccess');
const { normalizeAdminPermissions } = require('./adminPermissions');

/**
 * Serializes a User document (Mongoose doc or lean plain object) into a clean public JSON payload.
 * - Omits null/empty attendance timestamps, IPs, and avatars.
 * - Omits workspace page-access restrictions (`accessScope`, `allowedPages`, `pageAccessOverride`) for Super Admins.
 * - Omits `allowedPages` unless `accessScope === 'custom'`.
 */
function serializePublicUser(user, options = {}) {
  if (!user) return null;

  const isSuperAdmin = Boolean(user.isSuperAdmin);
  const scope = user.accessScope === 'custom' ? 'custom' : 'all';

  const payload = {
    _id: user._id,
    name: user.name,
    email: user.email,
    isActive: user.isActive !== false,
    createdAt: user.createdAt,
  };

  if (user.avatar) {
    payload.avatar = user.avatar;
  }

  if (isSuperAdmin) {
    payload.isSuperAdmin = true;
    if (user.isClockedIn) {
      payload.isClockedIn = true;
    }
    if (user.projectAddPrivacy && user.projectAddPrivacy !== 'anyone') {
      payload.projectAddPrivacy = user.projectAddPrivacy;
    }
  } else {
    if (user.isAdmin === true) {
      payload.isAdmin = true;
      payload.adminPermissions = normalizeAdminPermissions(user.adminPermissions);
    }
    payload.isClockedIn = Boolean(user.isClockedIn);
    payload.accessScope = scope;
    if (scope === 'custom') {
      payload.allowedPages = getUserAllowedPages(user);
    }
    if (user.pageAccessOverride) {
      payload.pageAccessOverride = true;
    }
    if (user.projectAddPrivacy && user.projectAddPrivacy !== 'anyone') {
      payload.projectAddPrivacy = user.projectAddPrivacy;
    }
  }

  if (user.focusUntil && new Date(user.focusUntil) > new Date()) payload.focusUntil = user.focusUntil;
  if (user.timezone) payload.timezone = user.timezone;
  payload.preferences = {
    emailNotifs: user.preferences?.emailNotifs !== false,
    pushNotifs: Boolean(user.preferences?.pushNotifs),
    darkMode: Boolean(user.preferences?.darkMode),
  };
  if (user.lastClockIn) payload.lastClockIn = user.lastClockIn;
  if (user.lastClockOut) payload.lastClockOut = user.lastClockOut;
  if (user.lastClockInIp) payload.lastClockInIp = user.lastClockInIp;
  if (user.lastClockInReportedIp) payload.lastClockInReportedIp = user.lastClockInReportedIp;
  if (user.lastClockOutIp) payload.lastClockOutIp = user.lastClockOutIp;
  if (user.lastClockOutReportedIp) payload.lastClockOutReportedIp = user.lastClockOutReportedIp;

  if (options.includeLastLogin && user.lastLogin) {
    payload.lastLogin = user.lastLogin;
  }
  if (options.includeUpdatedAt && user.updatedAt) {
    payload.updatedAt = user.updatedAt;
  }
  if (options.includeDeletedMeta && user.isDeleted) {
    payload.isDeleted = true;
    if (user.deletedAt) payload.deletedAt = user.deletedAt;
    if (user.deletedBy) payload.deletedBy = user.deletedBy;
  }

  return payload;
}

module.exports = {
  serializePublicUser,
};
