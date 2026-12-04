'use client';
import { RefreshCw, Crown } from 'lucide-react';
import { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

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
    <div className="mb-7 flex flex-wrap items-center justify-between gap-4 border-b border-white/5 pb-5">
      <div className="min-w-0 flex-1 basis-[280px]">
        <Badge
          variant="outline"
          className="mb-2 gap-1.5 border-amber-400/25 bg-amber-400/10 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-widest text-amber-400"
        >
          <Crown className="size-3" /> Admin Console • {section}
        </Badge>
        <h1 className="font-display text-[clamp(22px,3.2vw,28px)] font-medium leading-tight text-foreground">
          {title}
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
          {description}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {actions}
        {onRefresh && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onRefresh}
            disabled={refreshing}
            className="px-4"
          >
            <RefreshCw className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
          </Button>
        )}
      </div>
    </div>
  );
}
