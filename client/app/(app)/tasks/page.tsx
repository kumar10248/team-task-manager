import type { Metadata } from 'next';
import { Suspense } from 'react';
import TasksClient from '@/components/pages/TasksClient';
import { serverFetch } from '@/lib/serverApi';
import type { TaskStatus, TaskPriority } from '@/lib/api';

export const metadata: Metadata = { title: 'Tasks' };

export const dynamic = 'force-dynamic';

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; priority?: string }>;
}) {
  const sp = await searchParams;
  const res = await serverFetch<{ success: boolean; tasks: unknown[] }>('/projects/my-tasks');

  return (
    <Suspense fallback={<div style={{ padding: 40, color: 'var(--text-muted)' }}>Loading tasks…</div>}>
      <TasksClient
        initialTasks={res?.tasks || null}
        initialStatus={(sp.status as TaskStatus | undefined) || ''}
        initialPriority={(sp.priority as TaskPriority | undefined) || ''}
      />
    </Suspense>
  );
}
