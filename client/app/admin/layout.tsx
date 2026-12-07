import type { Metadata } from 'next';
import { ReactNode } from 'react';
import { getServerSession } from '@/lib/serverApi';
import AdminShellClient from '@/components/pages/AdminShellClient';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession();
  return <AdminShellClient initialSession={session}>{children}</AdminShellClient>;
}
