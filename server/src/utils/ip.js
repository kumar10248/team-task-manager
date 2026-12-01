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

function parseIpv4ToBigInt(ip) {
  const clean = sanitizeIp(ip);
  if (!clean || net.isIP(clean) !== 4) return null;
  const parts = clean.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return parts.reduce((acc, octet) => (acc << 8n) + BigInt(octet), 0n);
}

function expandIpv6ToBigInt(ip) {
  const clean = sanitizeIp(ip);
  if (!clean || net.isIP(clean) !== 6) return null;

  // Handle IPv4-embedded IPv6 suffix if present
  const zoneIdx = clean.indexOf('%');
  const raw = zoneIdx >= 0 ? clean.slice(0, zoneIdx) : clean;
  const halves = raw.split('::');
  if (halves.length > 2) return null;

  const parseGroups = (seg) => {
    if (!seg) return [];
    const tokens = seg.split(':');
    const out = [];
    for (const token of tokens) {
      if (token.includes('.')) {
        const ipv4 = parseIpv4ToBigInt(token);
        if (ipv4 === null) return null;
        out.push(Number((ipv4 >> 16n) & 0xffffn));
        out.push(Number(ipv4 & 0xffffn));
      } else {
        const val = parseInt(token, 16);
        if (!Number.isInteger(val) || val < 0 || val > 0xffff) return null;
        out.push(val);
      }
    }
    return out;
  };

  const left = parseGroups(halves[0]);
  const right = halves.length === 2 ? parseGroups(halves[1]) : [];
  if (left === null || right === null) return null;

  let groups;
  if (halves.length === 2) {
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    groups = [...left, ...new Array(missing).fill(0), ...right];
  } else {
    if (left.length !== 8) return null;
    groups = left;
  }

  return groups.reduce((acc, grp) => (acc << 16n) + BigInt(grp), 0n);
}

/**
 * Validates and normalizes an IP address or CIDR range string (IPv4 or IPv6).
 */
function normalizeIpRule(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (!trimmed.includes('/')) {
    return sanitizeIp(trimmed);
  }

  const parts = trimmed.split('/');
  if (parts.length !== 2) return null;

  const baseIp = sanitizeIp(parts[0]);
  if (!baseIp) return null;
  const family = net.isIP(baseIp);
  if (!family) return null;

  if (!/^\d+$/.test(parts[1].trim())) return null;
  const prefix = Number(parts[1].trim());
  const maxPrefix = family === 4 ? 32 : 128;
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > maxPrefix) return null;

  return `${baseIp}/${prefix}`;
}

function isValidIpOrCidr(raw) {
  return normalizeIpRule(raw) !== null;
}

/**
 * Checks if `ip` satisfies an IP or CIDR rule.
 */
function isIpInCidr(ip, rule) {
  const cleanIp = sanitizeIp(ip);
  const normalizedRule = normalizeIpRule(rule);
  if (!cleanIp || !normalizedRule) return false;

  if (!normalizedRule.includes('/')) {
    return cleanIp.toLowerCase() === normalizedRule.toLowerCase();
  }

  const [baseIp, prefixStr] = normalizedRule.split('/');
  const prefix = Number(prefixStr);
  const ipFamily = net.isIP(cleanIp);
  const ruleFamily = net.isIP(baseIp);
  if (ipFamily !== ruleFamily) return false;

  const width = ipFamily === 4 ? 32 : 128;
  const ipVal = ipFamily === 4 ? parseIpv4ToBigInt(cleanIp) : expandIpv6ToBigInt(cleanIp);
  const baseVal = ipFamily === 4 ? parseIpv4ToBigInt(baseIp) : expandIpv6ToBigInt(baseIp);
  if (ipVal === null || baseVal === null) return false;

  if (prefix === 0) return true;
  const shift = BigInt(width - prefix);
  return (ipVal >> shift) === (baseVal >> shift);
}

/**
 * Evaluates whether `ip` matches any configured office IP / CIDR rule.
 * Returns { hasRules: boolean, allowed: boolean | null, matchedRule: string | null }.
 */
function evaluateIpPolicy(ip, allowedRules = []) {
  const rules = Array.isArray(allowedRules) ? allowedRules.map(normalizeIpRule).filter(Boolean) : [];
  if (rules.length === 0) {
    return { hasRules: false, allowed: null, matchedRule: null };
  }
  if (!ip) {
    return { hasRules: true, allowed: false, matchedRule: null };
  }
  for (const rule of rules) {
    if (isIpInCidr(ip, rule)) {
      return { hasRules: true, allowed: true, matchedRule: rule };
    }
  }
  return { hasRules: true, allowed: false, matchedRule: null };
}

module.exports = {
  sanitizeIp,
  resolveIpPair,
  resolveClientIp,
  normalizeIpRule,
  isValidIpOrCidr,
  isIpInCidr,
  evaluateIpPolicy,
};
