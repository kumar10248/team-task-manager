const User = require('../models/User');
const { isAuthorizedSuperAdmin } = require('../utils/superAdmin');
const { isAdminPanelUser, hasAdminPermission } = require('../utils/adminPermissions');

/**
 * requireSuperAdmin middleware
 * Verifies that the authenticated user has isSuperAdmin === true.
 */
exports.requireSuperAdmin = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    if (isAuthorizedSuperAdmin(req.user)) {
      return next();
    }

    return res.status(403).json({
      success: false,
      message: 'Access denied: Super Admin privileges required',
    });
  } catch (err) {
    console.error('requireSuperAdmin middleware error:', err);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

/**
 * requireAdminPanel — lets in Super Admins and staff Admin accounts.
 * Per-page / per-action checks are done by requireAdminPermission.
 */
exports.requireAdminPanel = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Authentication required' });
  }
  if (isAdminPanelUser(req.user)) {
    return next();
  }
  return res.status(403).json({
    success: false,
    message: 'Access denied: admin privileges required',
  });
};

/**
 * requireAdminPermission('users', 'delete') — Super Admins always pass;
 * staff Admins need that action granted on that admin page.
 */
exports.requireAdminPermission = (section, action = 'read') => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Authentication required' });
  }
  if (hasAdminPermission(req.user, section, action)) {
    return next();
  }
  return res.status(403).json({
    success: false,
    code: 'ADMIN_PERMISSION_DENIED',
    message: `You do not have permission to ${action} on this admin page. Contact your Super Admin.`,
  });
};

/**
 * protectStaffTarget — staff Admins may never act on Super Admin or other Admin
 * accounts through the user-management routes (only the Super Admin can).
 */
exports.protectStaffTarget = async (req, res, next) => {
  try {
    if (isAuthorizedSuperAdmin(req.user)) return next();
    const target = await User.findById(req.params.id)
      .setOptions({ includeDeleted: true })
      .select('isSuperAdmin isAdmin')
      .lean();
    if (target && (target.isSuperAdmin === true || target.isAdmin === true)) {
      return res.status(403).json({
        success: false,
        message: 'Only the Super Admin can manage admin accounts.',
      });
    }
    return next();
  } catch (err) {
    if (err.name === 'CastError') {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    console.error('protectStaffTarget middleware error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};
