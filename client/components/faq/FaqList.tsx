import { ChevronDown } from 'lucide-react';
import BlogMarkdown from '@/components/blog/BlogMarkdown';
import type { Faq } from '@/lib/api';

/**
 * FAQ accordion built on native <details>: no JavaScript needed, keyboard
 * accessible, and every answer stays in the HTML for search engines.
 */
export default function FaqList({ faqs, openFirst = false }: { faqs: Faq[]; openFirst?: boolean }) {
  return (
    <div className="tf-faq-list flex flex-col gap-3">
      {faqs.map((faq, i) => (
        <details key={faq._id} className="tf-faq-item group rounded-[1.2857rem]" open={openFirst && i === 0}>
          <summary className="flex cursor-pointer list-none items-start justify-between gap-4 px-5 py-4 text-left sm:px-6 sm:py-5">
            <span className="text-[1.0714rem] font-semibold leading-snug text-heading">{faq.question}</span>
            <span
              aria-hidden
              className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink-muted transition-transform duration-200 group-open:rotate-180"
            >
              <ChevronDown size={15} />
            </span>
          </summary>
          <div className="px-5 pb-5 sm:px-6">
            <BlogMarkdown content={faq.answer} className="tf-faq-answer" />
          </div>
        </details>
      ))}
    </div>
  );
}

/** schema.org FAQPage data for search engines and AI answer tools. */
export function FaqJsonLd({ faqs }: { faqs: Faq[] }) {
  if (!faqs.length) return null;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };
  return (
    <script
      type="application/ld+json"
      // Escape "<" so FAQ text can never close the script tag.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}
