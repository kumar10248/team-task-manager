import type { MetadataRoute } from 'next';
import { getSiteUrl } from '../lib/siteUrl';
import { fetchPublishedPosts } from '../lib/publicBlog';

export const revalidate = 3600;

async function blogEntries(siteUrl: string): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [];
  for (let page = 1; page <= 20; page += 1) {
    const data = await fetchPublishedPosts({ page, limit: 50 });
    if (!data?.posts?.length) break;
    for (const post of data.posts) {
      entries.push({
        url: `${siteUrl}/blog/${post.slug}`,
        lastModified: post.publishedAt ? new Date(post.publishedAt) : undefined,
        changeFrequency: 'monthly',
        priority: 0.7,
      });
    }
    if (page >= data.totalPages) break;
  }
  return entries;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();

  return [
    {
      url: `${siteUrl}/`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: `${siteUrl}/blog`,
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${siteUrl}/faq`,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${siteUrl}/signup`,
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    ...(await blogEntries(siteUrl)),
  ];
}
