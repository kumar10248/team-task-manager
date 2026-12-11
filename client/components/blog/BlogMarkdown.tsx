import ReactMarkdown from 'react-markdown';
import { cn } from '@/lib/utils';

/**
 * Renders a blog post's Markdown body. react-markdown never renders raw HTML
 * and strips unsafe URLs (javascript: etc.), so admin-written content is safe.
 */
export default function BlogMarkdown({ content, className }: { content: string; className?: string }) {
  return (
    <div className={cn('tf-blog-prose', className)}>
      <ReactMarkdown
        components={{
          a: ({ href, children }) => {
            const external = Boolean(href && /^https?:\/\//i.test(href));
            return (
              <a href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                {children}
              </a>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
