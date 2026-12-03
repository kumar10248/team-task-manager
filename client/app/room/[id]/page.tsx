import { Suspense } from 'react';
import PublicRoomClient from '@/components/pages/PublicRoomClient';

export const dynamic = 'force-dynamic';

export default async function PublicRoomPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await params;
  return (
    <Suspense fallback={<div style={{ minHeight: '100vh', background: '#050507' }} />}>
      <PublicRoomClient />
    </Suspense>
  );
}
