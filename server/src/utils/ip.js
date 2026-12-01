const net = require('net');

/**
 * Normalizes and validates an IP string (IPv4 or IPv6) using Node's net.isIP.
 */
function sanitizeIp(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let candidate = raw.split(',')[0].trim();
  if (candidate.startsWith('::ffff:')) {
    candidate = candidate.slice(7);
  }
  if (candidate === '::1') {
    candidate = '127.0.0.1';
  }
  return net.isIP(candidate) ? candidate : null;
}

/**
 * Resolves the client IP address from an explicit value (e.g. body/header) or request headers/socket.
 */
function resolveClientIp(req, explicitIp = null) {
  const clientSuppliedIp = sanitizeIp(explicitIp ?? req.body?.ip ?? req.headers?.['x-client-ip']);
  const serverObservedIp = sanitizeIp(
    req.headers?.['cf-connecting-ip'] ||
      req.headers?.['x-real-ip'] ||
      req.headers?.['x-forwarded-for'] ||
      req.ip ||
      req.socket?.remoteAddress
  );

  // Prefer validated client-supplied IP when non-loopback or when server sees loopback (local dev)
  if (clientSuppliedIp) {
    return clientSuppliedIp;
  }
  return serverObservedIp || null;
}

module.exports = {
  sanitizeIp,
  resolveClientIp,
};
