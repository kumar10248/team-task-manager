import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function DashboardSkeleton() {
  return (
    <div className="animate-fade-in tf-landing-section" style={{ padding: 32, flex: 1, minWidth: 0, width: '100%' }}>
      <div style={{ marginBottom: 32, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div className="space-y-3">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-9 w-56 max-w-full" />
        </div>
        <Skeleton className="h-10 w-32 rounded-lg" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 210px), 1fr))', gap: 16, marginBottom: 32 }}>
        {[1, 2, 3, 4].map((i) => (
          <Card key={i} className="border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)]">
            <CardContent className="flex flex-col gap-4 p-6">
              <div className="flex items-center justify-between">
                <Skeleton className="h-3.5 w-20" />
                <Skeleton className="size-9 rounded-lg" />
              </div>
              <Skeleton className="h-10 w-16" />
              <Skeleton className="h-3.5 w-24" />
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="tf-grid-2-1" style={{ marginBottom: 24 }}>
        <Card className="border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)]">
          <CardContent className="p-6">
            <div className="mb-6 flex items-center justify-between">
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-4 w-16" />
            </div>
            <div className="flex flex-col gap-4">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-20 w-full rounded-xl" />
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)]">
          <CardContent className="p-6">
            <Skeleton className="mb-6 h-6 w-32" />
            <div className="flex flex-col gap-3">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function ProjectsSkeleton() {
  return (
    <div className="animate-fade-in tf-landing-section" style={{ padding: 32, flex: 1, minWidth: 0, width: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 32 }}>
        <div className="space-y-3">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-9 w-52" />
        </div>
        <Skeleton className="h-10 w-36 rounded-lg" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: 24 }}>
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <Card key={i} className="border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)]">
            <CardContent className="flex flex-col gap-4 p-6">
              <div className="flex justify-between">
                <Skeleton className="h-5 w-36" />
                <Skeleton className="h-5 w-14 rounded-md" />
              </div>
              <Skeleton className="h-4 w-[90%]" />
              <Skeleton className="h-4 w-[60%]" />
              <Skeleton className="mt-2 h-1.5 w-full rounded-full" />
              <div className="mt-3 flex items-center justify-between">
                <Skeleton className="h-8 w-16 rounded-lg" />
                <Skeleton className="size-6 rounded" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function BoardSkeleton() {
  return (
    <div className="animate-fade-in tf-landing-section" style={{ padding: 32, flex: 1, minWidth: 0, width: '100%' }}>
      <div style={{ marginBottom: 32 }}>
        <Skeleton className="mb-3 h-4 w-24" />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <Skeleton className="h-9 w-56 max-w-full" />
          <div style={{ display: 'flex', gap: 12 }}>
            <Skeleton className="h-10 w-32 rounded-lg" />
            <Skeleton className="h-10 w-32 rounded-lg" />
          </div>
        </div>
      </div>

      <div className="tf-grid-3" style={{ gap: 24 }}>
        {['To Do', 'In Progress', 'Done'].map((col, idx) => (
          <Card key={col} className="min-h-[34.2857rem] border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)]">
            <CardContent className="p-4">
              <div className="mb-4 flex justify-between">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-6 rounded-md" />
              </div>
              <div className="flex flex-col gap-4">
                {Array.from({ length: idx === 0 ? 3 : 2 }).map((_, cardIdx) => (
                  <Skeleton key={cardIdx} className="h-28 w-full rounded-xl" />
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function TasksTableSkeleton() {
  return (
    <div className="animate-fade-in" style={{ padding: 32, flex: 1, minWidth: 0, width: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 32 }}>
        <div className="space-y-3">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-9 w-52" />
        </div>
        <Skeleton className="h-10 w-56 rounded-lg" />
      </div>

      <Card className="border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-card)]">
        <CardContent className="flex flex-col gap-4 p-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-14 w-full rounded-lg" />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
