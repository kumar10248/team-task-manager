import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CircleHelp } from 'lucide-react';
import FaqList, { FaqJsonLd } from '@/components/faq/FaqList';
import { Button } from '@/components/ui/button';
import { fetchPublishedFaqs } from '@/lib/publicBlog';
import type { Faq } from '@/lib/api';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'FAQ',
  description: 'Answers to common questions about Karyoflow: pricing, free trial, team access, attendance, meetings and billing.',
  alternates: { canonical: '/faq' },
  openGraph: {
    type: 'website',
    url: '/faq',
    title: 'Karyoflow FAQ',
    description: 'Answers to common questions about Karyoflow.',
  },
};

function slug(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'general';
}

export default async function FaqPage() {
  const data = await fetchPublishedFaqs();
  const faqs = data?.faqs || [];
  const groups = new Map<string, Faq[]>();
  for (const faq of faqs) {
    const key = faq.category || 'General';
    groups.set(key, [...(groups.get(key) || []), faq]);
  }
  const showGroups = groups.size > 1;

  return (
    <div className="mx-auto max-w-3xl px-4 pt-12 sm:px-6 sm:pt-16">
      <FaqJsonLd faqs={faqs} />
      <section className="text-center">
        <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-muted">
          <CircleHelp size={13} className="text-brand" /> FAQ
        </div>
        <h1 className="m-0 text-[clamp(2.2857rem,5vw,3.4286rem)] font-semibold leading-[1.1] tracking-[-0.02em] text-heading">
          Frequently asked questions
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-[1.0714rem] leading-relaxed text-ink-muted">
          Everything you need to know about Karyoflow, from your free trial to team access.
        </p>
      </section>

      {showGroups && (
        <nav aria-label="FAQ topics" className="mt-10 flex flex-wrap justify-center gap-2">
          {Array.from(groups.keys()).map((cat) => (
            <a
              key={cat}
              href={`#${slug(cat)}`}
              className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm font-medium text-ink-muted no-underline transition-colors hover:border-brand/40 hover:text-ink"
            >
              {cat}
            </a>
          ))}
        </nav>
      )}

      {faqs.length === 0 ? (
        <div className="mt-16 rounded-[1.5714rem] border border-line bg-surface p-10 text-center">
          <div className="text-lg font-semibold text-heading">{data ? 'No questions yet' : 'FAQ is unavailable right now'}</div>
          <p className="mt-2 text-sm text-ink-muted">{data ? 'Check back soon.' : 'Please try again in a moment.'}</p>
        </div>
      ) : showGroups ? (
        Array.from(groups.entries()).map(([cat, items]) => (
          <section key={cat} id={slug(cat)} className="mt-12 scroll-mt-28">
            <h2 className="m-0 mb-4 text-[1.2857rem] font-semibold text-heading">{cat}</h2>
            <FaqList faqs={items} />
          </section>
        ))
      ) : (
        <div className="mt-10">
          <FaqList faqs={faqs} openFirst />
        </div>
      )}

      <aside className="tf-glass-panel mt-14 flex flex-col items-start gap-4 rounded-[1.5714rem] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div>
          <div className="text-[1.2857rem] font-semibold text-heading">Still have a question?</div>
          <p className="m-0 mt-1 text-sm text-ink-muted">Start a free trial and explore Karyoflow with your team.</p>
        </div>
        <Button render={<Link href="/signup" />} className="h-auto shrink-0 px-[1.4286rem] py-[0.7143rem] text-[1rem] no-underline">
          Start for free <ArrowRight size={16} />
        </Button>
      </aside>
    </div>
  );
}
