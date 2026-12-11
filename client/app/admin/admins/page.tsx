import type { Metadata } from 'next';
import AdminAdminsClient from '@/components/pages/AdminAdminsClient';
import { serverFetch } from '@/lib/serverApi';
import type { StaffAdmin } from '@/lib/api';

export const metadata: Metadata = { title: 'Admins & roles' };

export const dynamic = 'force-dynamic';

export default async function AdminAdminsPage() {
  const res = await serverFetch<{ success: boolean; admins: StaffAdmin[] }>('/admin/admins');
  return <AdminAdminsClient initialAdmins={res?.admins || null} />;
}
