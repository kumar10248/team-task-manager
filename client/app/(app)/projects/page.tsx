import type { Metadata } from 'next';
import { Suspense } from 'react';
import ProjectsClient from '@/components/pages/ProjectsClient';
import { serverFetch } from '@/lib/serverApi';
import type { Project, ProjectInvitation } from '@/lib/api';

export const metadata: Metadata = { title: 'Projects' };

export const dynamic = 'force-dynamic';

type StatusTab = 'active' | 'archived' | 'completed' | 'all';
const VALID_STATUS: StatusTab[] = ['active', 'archived', 'completed', 'all'];

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const sp = await searchParams;
  const initialStatusTab: StatusTab =
    sp.status && VALID_STATUS.includes(sp.status as StatusTab)
      ? (sp.status as StatusTab)
      : 'active';

  const [projRes, invRes, sentRes] = await Promise.all([
    serverFetch<{ success: boolean; projects: Array<Project & { myRole?: 'admin' | 'member' }> }>('/projects'),
    serverFetch<{ success: boolean; invitations: ProjectInvitation[] }>('/projects/invitations'),
    serverFetch<{ success: boolean; invitations: ProjectInvitation[] }>('/projects/sent-invitations'),
  ]);

  const initialProjects = projRes?.projects
    ? projRes.projects.map((p) => ({
        ...p,
        status: p.status ?? ('active' as const),
        myRole: (p.myRole ?? 'member') as 'admin' | 'member',
        taskStats: p.taskStats ?? { total: 0, done: 0 },
      }))
    : null;

  return (
    <Suspense fallback={<div style={{ padding: 40, color: 'var(--text-muted)' }}>Loading projects…</div>}>
      <ProjectsClient
        initialProjects={initialProjects}
        initialInvitations={invRes?.invitations || null}
        initialSentInvitations={sentRes?.invitations || null}
        initialStatusTab={initialStatusTab}
      />
    </Suspense>
  );
}
