import type { Metadata } from 'next';
import { Suspense } from 'react';
import PublicRoomClient from '@/components/pages/PublicRoomClient';

export const metadata: Metadata = {
  title: 'Meeting room',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function PublicRoomPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await params;
  return (
    <Suspense fallback={<div style={{ minHeight: '100vh', background: 'var(--color-navy)' }} />}>
      <PublicRoomClient />
    </Suspense>
  );
}
