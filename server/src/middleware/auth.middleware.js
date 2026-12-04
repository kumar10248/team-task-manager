const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { JWT_SECRET } = require('../config/jwt');
const { isAuthorizedSuperAdmin, isAllowedSuperAdminEmail } = require('../utils/superAdmin');
const { hasPageAccess } = require('../utils/pageAccess');

/**
 * protect — verifies JWT and attaches req.user.
 * Supports token in Authorization header (Bearer) or cookie.
 */
exports.protect = async (req, res, next) => {
  try {
    let token;

    if (req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies?.token) {
      token = req.cookies.token;
    } else if (
      typeof req.query?.token === 'string' &&
      (req.originalUrl || req.url || '').startsWith('/api/events')
    ) {
      token = req.query.token;
    }

    if (!token || token === 'null' || token === 'undefined' || token === 'Bearer') {
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    if (!decoded || !decoded.id) {
      return res.status(401).json({ success: false, message: 'Invalid token' });
    }

    // Verify Super Admin impersonation claim if present
    let impersonator = null;
    if (decoded.impersonatedBy) {
      impersonator = await User.findById(decoded.impersonatedBy);
      if (!impersonator || !impersonator.isActive || !isAuthorizedSuperAdmin(impersonator)) {
        return res.status(401).json({
          success: false,
          message: 'Impersonation session expired or unauthorized.',
        });
      }
    }

    const user = await User.findById(decoded.id).setOptions({ includeDeleted: true });

    if (!user) {
      return res.status(401).json({ success: false, message: 'User no longer exists' });
    }

    if (!impersonator) {
      if (user.isDeleted) {
        return res.status(403).json({
          success: false,
          message: 'This account has been deleted. Only a Super Admin can restore it.',
        });
      }
      if (!user.isActive) {
        return res.status(403).json({ success: false, message: 'Account is deactivated' });
      }
      if (user.isSuperAdmin && !isAllowedSuperAdminEmail(user.email)) {
        return res.status(403).json({
          success: false,
          message:
            'Access denied: This Super Admin account is not authorized by the current SUPER_ADMIN_EMAIL setting and cannot access workspace sessions as a regular user.',
        });
      }
    }

    req.user = user;
    if (impersonator) {
      req.impersonator = impersonator;
    }
    next();
  } catch (err) {
    console.error('[auth.middleware.protect] Auth failed:', err.message);
    if (
      err.name === 'JsonWebTokenError' ||
      err.name === 'CastError' ||
      err.name === 'NotBeforeError' ||
      err.message?.includes('jwt')
    ) {
      return res.status(401).json({ success: false, message: 'Invalid token' });
    }
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Token expired, please log in again' });
    }
    return res.status(401).json({ success: false, message: err.message || 'Authentication error' });
  }
};

/**
 * optionalAuth — attaches req.user if a valid token is present, but doesn't block if absent
 */
exports.optionalAuth = async (req, res, next) => {
  try {
    let token;
    if (req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies?.token) {
      token = req.cookies.token;
    } else if (
      typeof req.query?.token === 'string' &&
      (req.originalUrl || req.url || '').startsWith('/api/events')
    ) {
      token = req.query.token;
    }
    if (token && token !== 'null' && token !== 'undefined' && token !== 'Bearer') {
      const decoded = jwt.verify(token, JWT_SECRET);
      if (decoded && decoded.id) {
        const user = await User.findById(decoded.id);
        if (user && user.isActive && !user.isDeleted) {
          req.user = user;
        }
      }
    }
  } catch {}
  next();
};

/**
 * requirePageAccess — ensures req.user has access to at least one of the specified page keys.
 */
exports.requirePageAccess = (...pageKeys) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Not authenticated' });
  }
  if (req.user.isSuperAdmin || isAuthorizedSuperAdmin(req.user)) {
    return next();
  }
  const allowed = pageKeys.some((key) => hasPageAccess(req.user, key));
  if (!allowed) {
    return res.status(403).json({
      success: false,
      code: 'PAGE_ACCESS_DENIED',
      message: 'You do not have permission to access this module. Contact your administrator.',
    });
  }
  return next();
};
