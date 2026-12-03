import IntakeClient from '@/components/pages/IntakeClient';

export const dynamic = 'force-dynamic';

export default async function IntakePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await params;
  return <IntakeClient />;
}
