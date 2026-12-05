'use client';
import { RefreshCw } from 'lucide-react';
import { ReactNode } from 'react';
import { Button } from '@/components/ui/button';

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
      <div className="min-w-0 flex-1 basis-[280px]">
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
          <Button
            type="button"
            variant="outline"
            onClick={onRefresh}
            disabled={refreshing}
          >
            <RefreshCw className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
          </Button>
        )}
      </div>
    </div>
  );
}
