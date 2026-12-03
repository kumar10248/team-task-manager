const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { JWT_SECRET } = require('../config/jwt');
const { isAuthorizedSuperAdmin } = require('../utils/superAdmin');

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
