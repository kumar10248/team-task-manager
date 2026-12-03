import { ReactNode } from 'react';
import { getServerSession } from '@/lib/serverApi';
import AppShellClient from '@/components/pages/AppShellClient';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession();
  return <AppShellClient initialSession={session}>{children}</AppShellClient>;
}
