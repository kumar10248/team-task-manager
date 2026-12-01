const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

/**
 * Strict authentication limiter (login, signup)
 * 15 minutes window, max 10 requests per IP
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts from this IP. Please try again after 15 minutes.',
  },
});

/**
 * Per-account failed login rate limiter (defends against rotating-IP bursts in memory;
 * persistent DB-backed exponential backoff lockout runs in auth.controller.login).
 */
const accountLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (email) {
      return `acct:${email}`;
    }
    return ipKeyGenerator(req.ip || '127.0.0.1');
  },
  message: {
    success: false,
    message: 'Too many failed login attempts for this account. Please wait and try again shortly.',
  },
});

/**
 * Password reset limiter (forgot-password, reset-password)
 * 15 minutes window, max 5 attempts per IP
 */
const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many password reset requests from this IP. Please try again after 15 minutes.',
  },
});

/**
 * Public intake form limiter (unauthenticated client tickets)
 * 1 minute window, max 5 requests per IP
 */
const publicIntakeLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many ticket inquiries submitted from your network. Please slow down and try again shortly.',
  },
});

/**
 * Global API rate limiter
 * 1 minute window, max 180 requests per IP
 */
const globalApiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests from this IP. Please slow down.',
  },
});

module.exports = {
  authLimiter,
  accountLoginLimiter,
  passwordResetLimiter,
  publicIntakeLimiter,
  globalApiLimiter,
};
