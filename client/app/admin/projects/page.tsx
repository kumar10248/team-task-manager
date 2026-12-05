import type { Metadata } from 'next';
import AdminProjectsClient from '@/components/pages/AdminProjectsClient';
import { serverFetch } from '@/lib/serverApi';
import type { AdminProject } from '@/lib/api';

export const metadata: Metadata = { title: 'Admin projects' };

export const dynamic = 'force-dynamic';

export default async function AdminProjectsPage() {
  const res = await serverFetch<{ success: boolean; projects: AdminProject[] }>('/admin/projects');
  return <AdminProjectsClient initialProjects={res?.projects || null} />;
}
