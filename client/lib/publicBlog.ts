import type { BlogPost, Faq, PublicBlogListResponse } from './api';

const BASE_URL = (process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || '')
  .trim()
  .replace(/\/api\/?$/, '')
  .replace(/\/+$/, '');

/** Public blog pages are cached for a minute, so new posts show up quickly. */
export const BLOG_REVALIDATE_SECONDS = 60;

async function publicFetch<T>(path: string): Promise<T | null> {
  if (!BASE_URL) return null;
  try {
    const res = await fetch(`${BASE_URL}/api${path}`, {
      next: { revalidate: BLOG_REVALIDATE_SECONDS, tags: ['blog'] },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function fetchPublishedPosts(params: { page?: number; tag?: string; limit?: number } = {}) {
  const qs = new URLSearchParams();
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  if (params.tag) qs.set('tag', params.tag);
  if (params.limit) qs.set('limit', String(params.limit));
  const query = qs.toString();
  return publicFetch<PublicBlogListResponse>(`/blogs${query ? `?${query}` : ''}`);
}

export function fetchPublishedPost(slug: string) {
  return publicFetch<{ success: boolean; post: BlogPost; related: BlogPost[] }>(
    `/blogs/${encodeURIComponent(slug)}`,
  );
}

export function formatBlogDate(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

/** Published FAQs in display order; `home` returns only the landing page subset. */
export function fetchPublishedFaqs(options: { home?: boolean } = {}) {
  return publicFetch<{ success: boolean; faqs: Faq[]; categories: string[] }>(
    `/faqs${options.home ? '?home=1' : ''}`,
  );
}
