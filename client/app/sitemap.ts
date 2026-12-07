import type { MetadataRoute } from 'next';
import { getSiteUrl } from '../lib/siteUrl';

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = getSiteUrl();

  return [
    {
      url: `${siteUrl}/`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: `${siteUrl}/signup`,
      changeFrequency: 'monthly',
      priority: 0.6,
    },
  ];
}