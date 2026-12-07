import type { Metadata } from 'next';
import { ReactNode } from 'react';
import { getServerSession } from '@/lib/serverApi';
import AppShellClient from '@/components/pages/AppShellClient';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession();
  return <AppShellClient initialSession={session}>{children}</AppShellClient>;
}
