import type { Metadata } from 'next';
import { Suspense } from 'react';
import ProjectWorkspaceClient from '@/components/pages/ProjectWorkspaceClient';
import { serverFetch } from '@/lib/serverApi';
import type { Project, ProjectMember, Task, Cycle, Module, Doc, IntakeTicket } from '@/lib/api';

export const metadata: Metadata = { title: 'Project' };

export const dynamic = 'force-dynamic';

type TabKey = 'board' | 'list' | 'calendar' | 'graph' | 'cycles' | 'modules' | 'docs' | 'triage' | 'meetings' | 'members';
const VALID_TABS: TabKey[] = ['board', 'list', 'calendar', 'graph', 'cycles', 'modules', 'docs', 'triage', 'meetings', 'members'];

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    tab?: string;
    search?: string;
    doc?: string;
    docTag?: string;
    docSearch?: string;
    triageStatus?: string;
    triageCategory?: string;
    triageSearch?: string;
    month?: string;
  }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const initialTab: TabKey =
    sp.tab && VALID_TABS.includes(sp.tab as TabKey) ? (sp.tab as TabKey) : 'board';
  const initialSearch = sp.search || '';
  const initialDocId = sp.doc || '';
  const initialDocTag = sp.docTag || '';
  const initialDocSearch = sp.docSearch || '';
  const initialTriageStatus = sp.triageStatus || 'all';
  const initialTriageCategory = sp.triageCategory || 'all';
  const initialTriageSearch = sp.triageSearch || '';
  const initialMonth = sp.month || '';

  const [projRes, taskRes, cycRes, modRes, docRes, tktRes] = await Promise.all([
    serverFetch<{ success: boolean; project: Project; members: ProjectMember[] }>(`/projects/${id}`),
    serverFetch<{ success: boolean; tasks: Task[] }>(`/projects/${id}/tasks?limit=1000`),
    serverFetch<{ success: boolean; cycles: Cycle[] }>(`/projects/${id}/cycles`),
    serverFetch<{ success: boolean; modules: Module[] }>(`/projects/${id}/modules`),
    serverFetch<{ success: boolean; docs: Doc[] }>(`/projects/${id}/docs`),
    serverFetch<{ success: boolean; tickets: IntakeTicket[]; pendingCount: number }>(`/projects/${id}/intake`),
  ]);

  return (
    <Suspense fallback={<div style={{ padding: 40, color: 'var(--text-muted)' }}>Loading workspace…</div>}>
      <ProjectWorkspaceClient
        initialProject={projRes?.project || null}
        initialMembers={projRes?.members || null}
        initialTasks={taskRes?.tasks || null}
        initialCycles={cycRes?.cycles || null}
        initialModules={modRes?.modules || null}
        initialDocs={docRes?.docs || null}
        initialTickets={tktRes?.tickets || null}
        initialPendingTicketsCount={tktRes?.pendingCount || 0}
        initialTab={initialTab}
        initialSearch={initialSearch}
        initialDocId={initialDocId}
        initialDocTag={initialDocTag}
        initialDocSearch={initialDocSearch}
        initialTriageStatus={initialTriageStatus}
        initialTriageCategory={initialTriageCategory}
        initialTriageSearch={initialTriageSearch}
        initialMonth={initialMonth}
      />
    </Suspense>
  );
}
