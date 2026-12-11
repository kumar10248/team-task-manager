const jwt = require('jsonwebtoken');
const ApiActivityLog = require('../models/ApiActivityLog');
const { resolveIpPair } = require('../utils/ip');
const { classifyApiActivity } = require('../utils/activityClassifier');
const { emitToSuperAdmins } = require('../utils/realtime');
const { JWT_SECRET } = require('../config/jwt');

const isSensitiveKey = (key) =>
  /(password|token|secret|signature|authorization|cookie)/i.test(key) ||
  /^(otp|pin|cvv|code|pass|passcode)$/i.test(key);
const MAX_DEPTH = 5;
const MAX_KEYS = 40;
const MAX_ARRAY_ITEMS = 20;
const MAX_STRING_LENGTH = 500;
const MAX_SERIALIZED_CHARS = 8192;

/**
 * Recursively sanitizes and bounds request/response JSON values before persistence.
 */
function sanitizePayloadValue(value, depth = 0, seen = new WeakSet()) {
  if (value === undefined) return undefined;
  if (value === null || typeof value === 'boolean' || typeof value === 'number') {
    return value;
  }
  if (typeof value === 'string') {
    if (/^data:[^;]+;base64,/i.test(value)) {
      return '[base64 data omitted]';
    }
    return value.length > MAX_STRING_LENGTH
      ? `${value.slice(0, MAX_STRING_LENGTH)}… [truncated]`
      : value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'bigint') {
    return value.toString();
  }
  if (typeof value !== 'object') {
    return String(value).slice(0, MAX_STRING_LENGTH);
  }
  if (Buffer.isBuffer(value)) {
    return `[Buffer ${value.length} bytes]`;
  }
  if (seen.has(value)) {
    return '[Circular]';
  }
  if (depth >= MAX_DEPTH) {
    return Array.isArray(value) ? `[Array(${value.length})]` : '[Object]';
  }

  seen.add(value);
  try {
    if (Array.isArray(value)) {
      const sliced = value.slice(0, MAX_ARRAY_ITEMS).map((item) => sanitizePayloadValue(item, depth + 1, seen));
      if (value.length > MAX_ARRAY_ITEMS) {
        sliced.push(`… +${value.length - MAX_ARRAY_ITEMS} more items`);
      }
      return sliced;
    }

    // Handle Mongoose documents / BSON ObjectIds cleanly
    if (typeof value.toHexString === 'function') {
      return value.toHexString();
    }
    const plain = typeof value.toJSON === 'function' ? value.toJSON() : value;
    if (!plain || typeof plain !== 'object') {
      return sanitizePayloadValue(plain, depth + 1, seen);
    }

    const entries = Object.entries(plain);
    const out = {};
    const limit = Math.min(entries.length, MAX_KEYS);
    for (let i = 0; i < limit; i += 1) {
      const [key, val] = entries[i];
      if (isSensitiveKey(key)) {
        out[key] = '[redacted]';
      } else {
        const sanitized = sanitizePayloadValue(val, depth + 1, seen);
        if (sanitized !== undefined) {
          out[key] = sanitized;
        }
      }
    }
    if (entries.length > MAX_KEYS) {
      out._truncatedKeys = entries.length - MAX_KEYS;
    }
    return out;
  } finally {
    seen.delete(value);
  }
}

function finalizeBoundedPayload(value) {
  if (value === undefined || value === null) return null;
  try {
    const sanitized = sanitizePayloadValue(value);
    if (sanitized === undefined || sanitized === null) return null;
    const json = JSON.stringify(sanitized);
    if (json && json.length > MAX_SERIALIZED_CHARS) {
      return {
        _truncated: true,
        originalBytes: json.length,
        preview: `${json.slice(0, 3500)}…`,
      };
    }
    return sanitized;
  } catch {
    return null;
  }
}

function buildRequestPayload(req) {
  const hasQuery = req.query && typeof req.query === 'object' && Object.keys(req.query).length > 0;
  const hasBody = req.body && typeof req.body === 'object'
    ? (Array.isArray(req.body) ? req.body.length > 0 : Object.keys(req.body).length > 0)
    : Boolean(req.body);

  if (!hasQuery && !hasBody) return null;
  if (hasQuery && hasBody) {
    return finalizeBoundedPayload({ query: req.query, body: req.body });
  }
  if (hasBody) {
    return finalizeBoundedPayload(req.body);
  }
  return finalizeBoundedPayload({ query: req.query });
}

/**
 * Strips sensitive query parameters (e.g. token) from logged URL paths.
 */
// Secrets that live in the path itself (not the query string).
const PATH_SECRET_PATTERNS = [
  // Public client ticket-status links: the token is the only credential.
  [/^(\/api\/intake\/status\/)[^/?]+/, '$1[redacted]'],
];

function sanitizeLoggedPath(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '/';
  for (const [pattern, replacement] of PATH_SECRET_PATTERNS) {
    rawUrl = rawUrl.replace(pattern, replacement);
  }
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

  // Capture JSON response body & message if returned
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    try {
      res.locals.activityResponse = finalizeBoundedPayload(body);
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

      const sanitizedPath = sanitizeLoggedPath(rawPath);
      const { category, actionLabel } = classifyApiActivity(req.method, sanitizedPath);

      const isSelfNotificationNoise = /^\/api\/(admin\/(notifications|activity)|events)/i.test(sanitizedPath);
      const shouldNotifyAdmin =
        !isSelfNotificationNoise &&
        (category === 'AUTH' || category === 'CREATE' || category === 'UPDATE' || category === 'DELETE');

      ApiActivityLog.create({
        user: userId,
        userName,
        userEmail,
        method: req.method,
        category,
        actionLabel,
        path: sanitizedPath,
        statusCode: res.statusCode,
        ip: serverIp,
        serverIp,
        clientReportedIp,
        userAgent: typeof userAgentHeader === 'string' ? userAgentHeader.slice(0, 240) : null,
        durationMs,
        outcomeMessage: res.locals.activityNote || res.locals.activityMessage || null,
        requestPayload: buildRequestPayload(req),
        responsePayload: res.locals.activityResponse !== undefined ? res.locals.activityResponse : null,
        impersonatedBy: impersonator?._id || null,
      })
        .then((created) => {
          if (shouldNotifyAdmin && created) {
            emitToSuperAdmins('admin:activity', {
              _id: String(created._id),
              category,
              actionLabel,
              method: req.method,
              path: sanitizedPath,
              statusCode: res.statusCode,
              userName,
              userEmail,
              outcomeMessage: created.outcomeMessage || null,
              createdAt: created.createdAt || new Date().toISOString(),
            });
          }
        })
        .catch((err) => {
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
  sanitizeLoggedPath,
};
