import { ReactNode } from 'react';
import { getServerSession } from '@/lib/serverApi';
import AdminShellClient from '@/components/pages/AdminShellClient';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession();
  return <AdminShellClient initialSession={session}>{children}</AdminShellClient>;
}
