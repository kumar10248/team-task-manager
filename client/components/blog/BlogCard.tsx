import Link from 'next/link';
import type { BlogPost } from '@/lib/api';
import { formatBlogDate } from '@/lib/publicBlog';
import { cn } from '@/lib/utils';

export default function BlogCard({ post, featured = false }: { post: BlogPost; featured?: boolean }) {
  return (
    <Link
      href={`/blog/${post.slug}`}
      className={cn(
        'tf-blog-card group flex w-full flex-col overflow-hidden rounded-[1.5714rem] no-underline',
        featured && 'md:grid md:grid-cols-[1.25fr_1fr]',
      )}
    >
      <div className={cn('tf-blog-cover relative aspect-[16/9] overflow-hidden', featured && 'md:aspect-auto md:min-h-[20rem]')}>
        {post.coverImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={post.coverImage}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div aria-hidden className="tf-blog-cover-fallback absolute inset-0 flex items-end p-5">
            <span className="text-[1.7143rem] font-semibold leading-tight tracking-tight text-white/90">{post.title}</span>
          </div>
        )}
      </div>
      <div className={cn('flex flex-1 flex-col gap-3 p-5 sm:p-6', featured && 'md:justify-center md:p-8')}>
        {post.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {post.tags.slice(0, 3).map((t) => (
              <span key={t} className="rounded-full bg-brand/10 px-2.5 py-0.5 text-xs font-medium text-brand">
                {t}
              </span>
            ))}
          </div>
        )}
        <h2
          className={cn(
            'm-0 font-semibold leading-snug tracking-tight text-heading transition-colors group-hover:text-brand',
            featured ? 'text-[1.7143rem] sm:text-[2rem]' : 'text-[1.2857rem]',
          )}
        >
          {post.title}
        </h2>
        {post.excerpt && (
          <p className={cn('m-0 text-ink-muted', featured ? 'text-[1.0714rem] leading-relaxed' : 'line-clamp-3 text-sm leading-relaxed')}>
            {post.excerpt}
          </p>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-x-2 pt-1 text-xs text-ink-muted">
          {post.authorName && <span className="font-medium text-ink">{post.authorName}</span>}
          {post.authorName && <span aria-hidden>·</span>}
          <time dateTime={post.publishedAt || undefined}>{formatBlogDate(post.publishedAt)}</time>
          <span aria-hidden>·</span>
          <span>{post.readingMinutes || 1} min read</span>
        </div>
      </div>
    </Link>
  );
}
