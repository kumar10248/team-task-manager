import type { Metadata } from 'next';
import Link from 'next/link';
import { Newspaper } from 'lucide-react';
import BlogCard from '@/components/blog/BlogCard';
import { fetchPublishedPosts } from '@/lib/publicBlog';
import { cn } from '@/lib/utils';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Blog',
  description: 'Ideas, guides and product updates from the Karyoflow team on running projects, tasks and teams better.',
  alternates: { canonical: '/blog' },
  openGraph: {
    type: 'website',
    url: '/blog',
    title: 'Karyoflow Blog',
    description: 'Ideas, guides and product updates from the Karyoflow team.',
  },
};

function pageHref(page: number, tag?: string) {
  const qs = new URLSearchParams();
  if (tag) qs.set('tag', tag);
  if (page > 1) qs.set('page', String(page));
  const s = qs.toString();
  return `/blog${s ? `?${s}` : ''}`;
}

export default async function BlogIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; tag?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const tag = (sp.tag || '').trim().toLowerCase();
  const data = await fetchPublishedPosts({ page, tag: tag || undefined, limit: 12 });
  const posts = data?.posts || [];
  const tags = data?.tags || [];
  const totalPages = data?.totalPages || 1;
  const showFeatured = page === 1 && !tag && posts.length > 2;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <section className="mx-auto max-w-3xl text-center">
        <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-muted">
          <Newspaper size={13} className="text-brand" /> Karyoflow Blog
        </div>
        <h1 className="m-0 text-[clamp(2.2857rem,5vw,3.4286rem)] font-semibold leading-[1.1] tracking-[-0.02em] text-heading">
          Ideas for teams that ship
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-[1.0714rem] leading-relaxed text-ink-muted">
          Guides, playbooks and product news on planning work, running projects and keeping teams in sync.
        </p>
      </section>

      {tags.length > 0 && (
        <nav aria-label="Filter by topic" className="mt-10 flex flex-wrap justify-center gap-2">
          {['', ...tags].map((t) => (
            <Link
              key={t || 'all'}
              href={pageHref(1, t || undefined)}
              aria-current={tag === t ? 'page' : undefined}
              className={cn(
                'rounded-full border px-3.5 py-1.5 text-sm font-medium no-underline transition-colors',
                tag === t
                  ? 'border-transparent bg-brand text-white'
                  : 'border-line bg-surface text-ink-muted hover:border-brand/40 hover:text-ink',
              )}
            >
              {t ? `#${t}` : 'All posts'}
            </Link>
          ))}
        </nav>
      )}

      {posts.length === 0 ? (
        <div className="mx-auto mt-16 max-w-md rounded-[1.5714rem] border border-line bg-surface p-10 text-center">
          <div className="text-lg font-semibold text-heading">{data ? 'No posts yet' : 'Blog is unavailable right now'}</div>
          <p className="mt-2 text-sm text-ink-muted">
            {data
              ? tag
                ? 'Nothing is tagged with this topic yet.'
                : 'Our first articles are on the way. Check back soon.'
              : 'Please try again in a moment.'}
          </p>
          {tag && (
            <Link href="/blog" className="mt-4 inline-block text-sm font-medium text-brand">
              See all posts →
            </Link>
          )}
        </div>
      ) : (
        <div className="mt-10 grid gap-5 sm:gap-6 md:grid-cols-2 lg:grid-cols-3">
          {posts.map((post, i) => (
            <div key={post._id} className={cn('flex', showFeatured && i === 0 && 'md:col-span-2 lg:col-span-3')}>
              <BlogCard post={post} featured={showFeatured && i === 0} />
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <nav aria-label="Pagination" className="mt-12 flex items-center justify-center gap-3 text-sm">
          {page > 1 ? (
            <Link href={pageHref(page - 1, tag || undefined)} className="rounded-full border border-line bg-surface px-4 py-2 font-medium text-ink no-underline hover:border-brand/40">
              ← Newer
            </Link>
          ) : null}
          <span className="text-ink-muted">
            Page {page} of {totalPages}
          </span>
          {page < totalPages ? (
            <Link href={pageHref(page + 1, tag || undefined)} className="rounded-full border border-line bg-surface px-4 py-2 font-medium text-ink no-underline hover:border-brand/40">
              Older →
            </Link>
          ) : null}
        </nav>
      )}
    </div>
  );
}
