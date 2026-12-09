import type { Metadata } from 'next';
import { Suspense } from 'react';
import SettingsClient from '@/components/pages/SettingsClient';

export const metadata: Metadata = { title: 'Settings' };

export const dynamic = 'force-dynamic';

type SettingsTab = 'profile' | 'privacy' | 'preferences' | 'security' | 'danger';
const VALID_TABS: SettingsTab[] = ['profile', 'privacy', 'preferences', 'security', 'danger'];

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const sp = await searchParams;
  const initialTab: SettingsTab =
    sp.tab && VALID_TABS.includes(sp.tab as SettingsTab) ? (sp.tab as SettingsTab) : 'profile';

  return (
    <Suspense fallback={<div style={{ padding: 40, color: 'var(--text-muted)' }}>Loading settings…</div>}>
      <SettingsClient initialTab={initialTab} />
    </Suspense>
  );
}
