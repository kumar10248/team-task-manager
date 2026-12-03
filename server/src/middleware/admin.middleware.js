const { isAuthorizedSuperAdmin } = require('../utils/superAdmin');

/**
 * requireSuperAdmin middleware
 * Verifies that the authenticated user has isSuperAdmin === true and matches the designated Super Admin email.
 * Enforces strict authorization without dynamic runtime promotion side-effects.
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
