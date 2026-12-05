import type { Metadata } from 'next';
import TicketStatusClient from '@/components/pages/TicketStatusClient';

export const metadata: Metadata = {
  title: 'Request status',
  // Status links are private to the client who holds them.
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function TicketStatusPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <TicketStatusClient token={token} />;
}
