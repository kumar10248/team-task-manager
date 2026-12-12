import type { MetadataRoute } from 'next';
import { getSiteUrl } from '../lib/siteUrl';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/blog', '/faq', '/login', '/signup'],
        disallow: [
          '/api/',
          '/admin',
          '/admin/',
          '/super-admin',
          '/dashboard',
          '/projects',
          '/tasks',
          '/meetings',
          '/attendance',
          '/billing',
          '/settings',
          '/forgot-password',
          '/room/',
          '/intake/',
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
