import type { Metadata } from 'next';
import AdminBlogEditorClient from '@/components/pages/AdminBlogEditorClient';

export const metadata: Metadata = { title: 'New blog post' };

export default function NewBlogPostPage() {
  return <AdminBlogEditorClient />;
}
