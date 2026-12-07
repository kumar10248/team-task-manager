const DEFAULT_SITE_URL = 'https://karyoflow.kumardevashish.in';

/**
 * Resolves the canonical public origin for metadata, robots.txt, and sitemap.xml.
 * Uses NEXT_PUBLIC_SITE_URL when set, otherwise a non-loopback NEXT_PUBLIC_CLIENT_URL
 * in production (or the configured URL in development), falling back to https://karyoflow.kumardevashish.in.
 */
export function getSiteUrl(): string {
  const candidates = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.SITE_URL,
    process.env.NEXT_PUBLIC_CLIENT_URL,
  ];

  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
      const isLoopback =
        parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname === '0.0.0.0';
      if (isLoopback && process.env.NODE_ENV === 'production' && !process.env.NEXT_PUBLIC_SITE_URL) {
        continue;
      }
      return parsed.origin;
    } catch {
      continue;
    }
  }

  return DEFAULT_SITE_URL;
}
