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
 * Resolves both the authoritative server-observed IP (trusted proxy req.ip / socket)
 * and the optional client-reported IP (body.ip / X-Client-IP header) separately,
 * preventing clients from spoofing authoritative audit/attendance logs.
 */
function resolveIpPair(req, explicitClientIp = null) {
  const serverIp = sanitizeIp(
    req.ip ||
      req.socket?.remoteAddress ||
      req.headers?.['x-forwarded-for'] ||
      req.headers?.['x-real-ip'] ||
      req.headers?.['cf-connecting-ip']
  );

  const clientReportedIp = sanitizeIp(
    explicitClientIp ?? req.body?.ip ?? req.headers?.['x-client-ip']
  );

  return {
    serverIp: serverIp || null,
    clientReportedIp: clientReportedIp || null,
  };
}

/**
 * Backwards-compatible helper returning the authoritative server IP (falling back
 * to clientReportedIp only if serverIp is unavailable).
 */
function resolveClientIp(req, explicitClientIp = null) {
  const { serverIp, clientReportedIp } = resolveIpPair(req, explicitClientIp);
  return serverIp || clientReportedIp || null;
}

module.exports = {
  sanitizeIp,
  resolveIpPair,
  resolveClientIp,
};
