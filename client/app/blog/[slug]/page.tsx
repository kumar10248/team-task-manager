import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import BlogCard from '@/components/blog/BlogCard';
import BlogMarkdown from '@/components/blog/BlogMarkdown';
import { Button } from '@/components/ui/button';
import { fetchPublishedPost, formatBlogDate } from '@/lib/publicBlog';
import { getSiteUrl } from '@/lib/siteUrl';

export const revalidate = 60;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = await fetchPublishedPost(slug);
  if (!data?.post) return { title: 'Post not found', robots: { index: false } };
  const { post } = data;
  const title = post.metaTitle || post.title;
  const description = post.metaDescription || post.excerpt || undefined;
  return {
    title,
    description,
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: {
      type: 'article',
      url: `/blog/${post.slug}`,
      title,
      description,
      publishedTime: post.publishedAt || undefined,
      modifiedTime: post.updatedAt || undefined,
      authors: post.authorName ? [post.authorName] : undefined,
      tags: post.tags,
      images: post.coverImage ? [{ url: post.coverImage }] : undefined,
    },
    twitter: {
      card: post.coverImage ? 'summary_large_image' : 'summary',
      title,
      description,
      images: post.coverImage ? [post.coverImage] : undefined,
    },
  };
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const data = await fetchPublishedPost(slug);
  if (!data?.post) notFound();
  const { post, related } = data;

  const siteUrl = getSiteUrl();
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.metaDescription || post.excerpt || undefined,
    image: post.coverImage || undefined,
    datePublished: post.publishedAt || undefined,
    dateModified: post.updatedAt || post.publishedAt || undefined,
    author: post.authorName ? { '@type': 'Person', name: post.authorName } : { '@type': 'Organization', name: 'Karyoflow' },
    publisher: { '@type': 'Organization', name: 'Karyoflow', url: siteUrl },
    mainEntityOfPage: `${siteUrl}/blog/${post.slug}`,
    keywords: post.tags.join(', ') || undefined,
  };

  return (
    <article className="px-4 pt-10 sm:px-6 sm:pt-14">
      <script
        type="application/ld+json"
        // Escape "<" so post text can never close the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />

      <header className="mx-auto max-w-3xl">
        <Link href="/blog" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted no-underline hover:text-ink">
          <ArrowLeft size={14} /> All posts
        </Link>
        {post.tags.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-1.5">
            {post.tags.map((t) => (
              <Link
                key={t}
                href={`/blog?tag=${encodeURIComponent(t)}`}
                className="rounded-full bg-brand/10 px-2.5 py-0.5 text-xs font-medium text-brand no-underline hover:bg-brand/15"
              >
                {t}
              </Link>
            ))}
          </div>
        )}
        <h1 className="m-0 mt-4 text-[clamp(2rem,4.5vw,3.1429rem)] font-semibold leading-[1.12] tracking-[-0.02em] text-heading">
          {post.title}
        </h1>
        {post.excerpt && <p className="mt-4 text-[1.1429rem] leading-relaxed text-ink-muted">{post.excerpt}</p>}
        <div className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line pb-6 text-sm text-ink-muted">
          {post.authorName && <span className="font-medium text-ink">{post.authorName}</span>}
          {post.authorName && <span aria-hidden>·</span>}
          <time dateTime={post.publishedAt || undefined}>{formatBlogDate(post.publishedAt)}</time>
          <span aria-hidden>·</span>
          <span>{post.readingMinutes || 1} min read</span>
        </div>
      </header>

      {post.coverImage && (
        <div className="mx-auto mt-8 max-w-4xl overflow-hidden rounded-[1.5714rem] border border-line">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={post.coverImage} alt="" className="aspect-[16/9] w-full object-cover" />
        </div>
      )}

      <BlogMarkdown content={post.content || ''} className="mx-auto mt-10 max-w-3xl" />

      <aside className="tf-glass-panel mx-auto mt-14 flex max-w-3xl flex-col items-start gap-4 rounded-[1.5714rem] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div>
          <div className="text-[1.2857rem] font-semibold text-heading">Run your team on Karyoflow</div>
          <p className="m-0 mt-1 text-sm text-ink-muted">Projects, tasks, meetings and attendance in one workspace.</p>
        </div>
        <Button render={<Link href="/signup" />} className="h-auto shrink-0 px-[1.4286rem] py-[0.7143rem] text-[1rem] no-underline">
          Start for free <ArrowRight size={16} />
        </Button>
      </aside>

      {related.length > 0 && (
        <section className="mx-auto mt-16 max-w-6xl">
          <h2 className="m-0 mb-6 text-[1.4286rem] font-semibold text-heading">Keep reading</h2>
          <div className="grid gap-5 sm:gap-6 md:grid-cols-2 lg:grid-cols-3">
            {related.map((p) => (
              <div key={p._id} className="flex">
                <BlogCard post={p} />
              </div>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
