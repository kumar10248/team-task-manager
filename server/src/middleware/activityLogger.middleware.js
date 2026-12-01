const jwt = require('jsonwebtoken');
const ApiActivityLog = require('../models/ApiActivityLog');
const { resolveIpPair } = require('../utils/ip');
const { JWT_SECRET } = require('../config/jwt');

/**
 * Strips sensitive query parameters (e.g. token) from logged URL paths.
 */
function sanitizeLoggedPath(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '/';
  try {
    const idx = rawUrl.indexOf('?');
    if (idx === -1) return rawUrl.slice(0, 300);
    const pathname = rawUrl.slice(0, idx);
    const params = new URLSearchParams(rawUrl.slice(idx + 1));
    for (const sensitiveKey of ['token', 'password', 'code', 'secret']) {
      if (params.has(sensitiveKey)) {
        params.set(sensitiveKey, '[redacted]');
      }
    }
    const qs = params.toString();
    return (qs ? `${pathname}?${qs}` : pathname).slice(0, 300);
  } catch {
    return rawUrl.slice(0, 300);
  }
}

function getSafeTokenUserId(req) {
  try {
    let token;
    if (req.headers?.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies?.token) {
      token = req.cookies.token;
    }
    if (!token || token === 'null' || token === 'undefined' || token === 'Bearer') return null;
    const decoded = jwt.verify(token, JWT_SECRET);
    return decoded?.id || null;
  } catch {
    return null;
  }
}

/**
 * Logs every /api request (including auth successes, failed logins, failed signups,
 * wrong passwords, rate limits, and 4xx/5xx responses) with client IP and latency.
 */
function apiActivityLogger(req, res, next) {
  if (req.method === 'OPTIONS') {
    return next();
  }

  const startHr = process.hrtime.bigint();
  const rawPath = req.originalUrl || req.url || '/';

  // Capture JSON response message if returned (for failure reasons / auth context)
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    try {
      if (body && typeof body === 'object' && typeof body.message === 'string' && body.message.trim()) {
        res.locals.activityMessage = body.message.trim().slice(0, 240);
      }
    } catch {
      // ignore
    }
    return originalJson(body);
  };

  res.on('finish', () => {
    try {
      const durationMs = Math.max(0, Math.round(Number(process.hrtime.bigint() - startHr) / 1e6));
      const { serverIp, clientReportedIp } = resolveIpPair(req);
      const actor = req.user || req.attemptedUser || null;
      const bodyEmail =
        typeof req.body?.email === 'string' && req.body.email.trim()
          ? req.body.email.trim().toLowerCase().slice(0, 160)
          : null;
      const bodyName =
        typeof req.body?.name === 'string' && req.body.name.trim()
          ? req.body.name.trim().slice(0, 120)
          : null;

      const userId = actor?._id || getSafeTokenUserId(req) || null;
      const userName = actor?.name || bodyName || null;
      const userEmail = actor?.email || bodyEmail || null;
      const impersonator = req.impersonator || null;
      const userAgentHeader = req.headers?.['user-agent'];

      ApiActivityLog.create({
        user: userId,
        userName,
        userEmail,
        method: req.method,
        path: sanitizeLoggedPath(rawPath),
        statusCode: res.statusCode,
        ip: serverIp,
        serverIp,
        clientReportedIp,
        userAgent: typeof userAgentHeader === 'string' ? userAgentHeader.slice(0, 240) : null,
        durationMs,
        outcomeMessage: res.locals.activityNote || res.locals.activityMessage || null,
        impersonatedBy: impersonator?._id || null,
      }).catch((err) => {
        if (process.env.NODE_ENV !== 'production') {
          console.error('[apiActivityLogger] failed to record log:', err.message);
        }
      });
    } catch {
      // Never break response flow
    }
  });

  next();
}

module.exports = {
  apiActivityLogger,
};
