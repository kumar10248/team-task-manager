const MAX_CLEAN_DEPTH = 12;
const SENSITIVE_INTERNAL_KEYS = new Set([
  '__v',
  'password',
  'resetPasswordCode',
  'resetPasswordExpires',
  'resetPasswordAttempts',
  'failedLoginAttempts',
  'lockUntil',
  'lastFailedLoginAt',
]);

/**
 * Recursively removes null/undefined properties, Mongoose internal `__v` / auth secret fields,
 * inactive `isDeleted: false` flags, and redundant admin/default user noise
 * from outgoing JSON API response payloads without adding unprojected fields.
 */
function cleanApiPayload(value, depth = 0, seen = new WeakSet()) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'object') return value;
  if (value instanceof Date) return value;
  if (Buffer.isBuffer(value)) return value;
  if (typeof value.toHexString === 'function') return value.toHexString();
  if (depth >= MAX_CLEAN_DEPTH) return value;
  if (seen.has(value)) return value;

  seen.add(value);
  try {
    if (Array.isArray(value)) {
      return value.map((item) => {
        const cleaned = cleanApiPayload(item, depth + 1, seen);
        return cleaned === undefined ? null : cleaned;
      });
    }

    // Use standard toJSON (never toPublicJSON) so partially populated subdocs keep their projection
    const plain = typeof value.toJSON === 'function' ? value.toJSON() : value;

    if (plain === undefined || plain === null || typeof plain !== 'object' || plain instanceof Date) {
      return plain;
    }

    // Normalize any serialized user-shaped object defensively
    const isAdminUserObject = plain.isSuperAdmin === true && ('email' in plain || 'name' in plain);
    const out = {};

    for (const [key, rawVal] of Object.entries(plain)) {
      if (SENSITIVE_INTERNAL_KEYS.has(key)) continue;
      if (key === 'isDeleted' && rawVal === false) continue;
      if (isAdminUserObject && (key === 'accessScope' || key === 'allowedPages' || key === 'pageAccessOverride')) {
        continue;
      }
      if (key === 'allowedPages' && plain.accessScope !== 'custom') {
        continue;
      }
      if (key === 'pageAccessOverride' && rawVal === false) {
        continue;
      }

      const cleanedVal = cleanApiPayload(rawVal, depth + 1, seen);
      if (cleanedVal !== undefined && cleanedVal !== null) {
        out[key] = cleanedVal;
      }
    }

    return out;
  } finally {
    seen.delete(value);
  }
}

/**
 * Express middleware that wraps `res.json` to emit compact, clean API payloads
 * across every API endpoint (and ensures logged response bodies stay clean too).
 */
function cleanResponseMiddleware(req, res, next) {
  const origJson = res.json.bind(res);
  res.json = (body) => {
    const cleaned = body !== undefined && body !== null ? cleanApiPayload(body) : body;
    return origJson(cleaned);
  };
  next();
}

module.exports = {
  cleanApiPayload,
  cleanResponseMiddleware,
};
