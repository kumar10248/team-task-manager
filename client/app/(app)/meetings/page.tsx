import type { Metadata } from 'next';
import { Suspense } from 'react';
import MeetingsClient from '@/components/pages/MeetingsClient';
import { serverFetch } from '@/lib/serverApi';
import type { Meeting, Project } from '@/lib/api';

export const metadata: Metadata = { title: 'Meetings' };

export const dynamic = 'force-dynamic';

type MeetingScope = 'upcoming' | 'past' | 'all';
const VALID_SCOPES: MeetingScope[] = ['upcoming', 'past', 'all'];

export default async function MeetingsPage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string; projectId?: string; search?: string }>;
}) {
  const sp = await searchParams;
  const initialScope: MeetingScope =
    sp.scope && VALID_SCOPES.includes(sp.scope as MeetingScope)
      ? (sp.scope as MeetingScope)
      : 'upcoming';
  const initialProjectId = sp.projectId || 'all';
  const initialSearch = sp.search || '';

  const [meetRes, projRes] = await Promise.all([
    serverFetch<{ success: boolean; meetings: Meeting[] }>(`/meetings?scope=${initialScope}`),
    serverFetch<{ success: boolean; projects: Project[] }>('/projects'),
  ]);

  return (
    <Suspense fallback={<div style={{ padding: 40, color: 'var(--text-muted)' }}>Loading meetings…</div>}>
      <MeetingsClient
        initialMeetings={meetRes?.meetings || null}
        initialProjects={projRes?.projects || null}
        initialScope={initialScope}
        initialProjectId={initialProjectId}
        initialSearch={initialSearch}
      />
    </Suspense>
  );
}
