import type { Metadata } from 'next';
import AdminFaqsClient from '@/components/pages/AdminFaqsClient';
import { serverFetch } from '@/lib/serverApi';
import type { Faq } from '@/lib/api';

export const metadata: Metadata = { title: 'Admin FAQ' };

export const dynamic = 'force-dynamic';

export default async function AdminFaqsPage() {
  const res = await serverFetch<{
    success: boolean;
    faqs: Faq[];
    counts: { all: number; published: number; draft: number };
  }>('/admin/faqs');
  return <AdminFaqsClient initialFaqs={res?.faqs || null} initialCounts={res?.counts || null} />;
}
