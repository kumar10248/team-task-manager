import type { Metadata } from 'next';
import AdminLoginClient from '@/components/pages/AdminLoginClient';

export const metadata: Metadata = { title: 'Admin sign in' };

export const dynamic = 'force-dynamic';

export default async function AdminLoginPage() {
  return <AdminLoginClient />;
}
