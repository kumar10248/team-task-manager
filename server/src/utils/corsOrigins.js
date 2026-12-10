/**
 * Parses and normalizes allowed CORS origins from environment variables
 * (`CLIENT_URL`, `SITE_URL`, `CORS_ALLOWED_ORIGINS`), handling bare hostnames,
 * quotes, trailing slashes/paths, and apex <-> www variants cleanly.
 */

const LOOPBACK_RE = /^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i;

function normalizeOriginCandidate(raw) {
  if (!raw || typeof raw !== 'string') return [];
  const cleaned = raw.trim().replace(/^['"]+|['"]+$/g, '').replace(/\/+$/, '');
  if (!cleaned) return [];

  const withProtocol = /^https?:\/\//i.test(cleaned)
    ? cleaned
    : `${LOOPBACK_RE.test(cleaned) ? 'http' : 'https'}://${cleaned}`;

  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return [];
    const results = [parsed.origin.toLowerCase()];

    // Support both apex and www variants cleanly (e.g. karyoflow.com <-> www.karyoflow.com)
    const host = parsed.hostname.toLowerCase();
    const portSuffix = parsed.port ? `:${parsed.port}` : '';
    if (host.startsWith('www.') && host.split('.').length >= 3) {
      results.push(`${parsed.protocol}//${host.slice(4)}${portSuffix}`);
    } else if (!LOOPBACK_RE.test(host) && host.split('.').length === 2) {
      results.push(`${parsed.protocol}//www.${host}${portSuffix}`);
    }

    return results;
  } catch {
    return [];
  }
}

function getAllowedOrigins(env = process.env) {
  const rawTokens = [
    env.CLIENT_URL || '',
    env.SITE_URL || '',
    ...(env.CORS_ALLOWED_ORIGINS || '').split(/[\s,;]+/),
  ];

  const allowed = new Set();
  for (const token of rawTokens) {
    for (const origin of normalizeOriginCandidate(token)) {
      allowed.add(origin);
    }
  }
  return Array.from(allowed);
}

function isOriginAllowed(origin, env = process.env) {
  if (!origin) return true;
  const cleaned = String(origin).trim().replace(/\/+$/, '').toLowerCase();
  if (!cleaned) return true;

  const allowed = getAllowedOrigins(env);
  if (allowed.includes(cleaned)) return true;

  if (env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleaned)) {
    return true;
  }

  return false;
}

module.exports = {
  normalizeOriginCandidate,
  getAllowedOrigins,
  isOriginAllowed,
};
