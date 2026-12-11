import type { Metadata } from 'next';
import AdminBlogsClient from '@/components/pages/AdminBlogsClient';
import { serverFetch } from '@/lib/serverApi';
import type { BlogPost } from '@/lib/api';

export const metadata: Metadata = { title: 'Admin blog' };

export const dynamic = 'force-dynamic';

export default async function AdminBlogsPage() {
  const res = await serverFetch<{
    success: boolean;
    posts: BlogPost[];
    counts: { all: number; published: number; draft: number };
  }>('/admin/blogs');
  return <AdminBlogsClient initialPosts={res?.posts || null} initialCounts={res?.counts || null} />;
}
