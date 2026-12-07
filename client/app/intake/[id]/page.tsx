import type { Metadata } from 'next';
import IntakeClient from '@/components/pages/IntakeClient';

export const metadata: Metadata = {
  title: 'Client intake',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function IntakePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await params;
  return <IntakeClient />;
}
