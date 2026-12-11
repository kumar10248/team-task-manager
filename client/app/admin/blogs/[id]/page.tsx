import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import AdminBlogEditorClient from '@/components/pages/AdminBlogEditorClient';
import { serverFetch } from '@/lib/serverApi';
import type { BlogPost } from '@/lib/api';

export const metadata: Metadata = { title: 'Edit blog post' };

export const dynamic = 'force-dynamic';

export default async function EditBlogPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const res = await serverFetch<{ success: boolean; post: BlogPost }>(`/admin/blogs/${encodeURIComponent(id)}`);
  if (!res?.post) notFound();
  // key: remount the editor with fresh values after a save + router.refresh()
  return <AdminBlogEditorClient key={`${res.post._id}-${res.post.updatedAt}`} post={res.post} />;
}
