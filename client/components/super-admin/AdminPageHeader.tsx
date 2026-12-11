'use client';
import { ReactNode } from 'react';
import RefreshButton from '@/components/RefreshButton';

interface AdminPageHeaderProps {
  section: string;
  title: string;
  description: string;
  onRefresh?: () => void;
  refreshing?: boolean;
  actions?: ReactNode;
}

export default function AdminPageHeader({
  section,
  title,
  description,
  onRefresh,
  refreshing = false,
  actions,
}: AdminPageHeaderProps) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
      <div className="min-w-0 flex-1 basis-[20rem]">
        <div className="mb-1 text-xs font-medium text-ink-muted">
          Admin Console • {section}
        </div>
        <h1 className="tf-page-title">
          {title}
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          {description}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {actions}
        {onRefresh && (
          <RefreshButton onRefresh={onRefresh} refreshing={refreshing} />
        )}
      </div>
    </div>
  );
}
