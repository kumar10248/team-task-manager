'use client';

import { ComponentProps, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatRefreshedAgo } from '@/lib/format';
import { cn } from '@/lib/utils';

type RefreshButtonProps = {
  onRefresh: () => void;
  refreshing?: boolean;
  iconOnly?: boolean;
  label?: string;
  className?: string;
  title?: string;
  variant?: ComponentProps<typeof Button>['variant'];
  size?: ComponentProps<typeof Button>['size'];
};

export default function RefreshButton({
  onRefresh,
  refreshing = false,
  iconOnly = false,
  label = 'Refresh',
  className,
  title,
  variant = 'outline',
  size = 'default',
}: RefreshButtonProps) {
  const [lastRefreshedAt, setLastRefreshedAt] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number>(0);
  const wasRefreshingRef = useRef(refreshing);

  useEffect(() => {
    const initial = Date.now();
    queueMicrotask(() => {
      setLastRefreshedAt(initial);
      setNowMs(initial);
    });
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (wasRefreshingRef.current && !refreshing) {
      const doneAt = Date.now();
      queueMicrotask(() => {
        setLastRefreshedAt(doneAt);
        setNowMs(doneAt);
      });
    }
    wasRefreshingRef.current = refreshing;
  }, [refreshing]);

  const handleClick = () => {
    const clickedAt = Date.now();
    setLastRefreshedAt(clickedAt);
    setNowMs(clickedAt);
    onRefresh();
  };

  const agoLabel = lastRefreshedAt !== null ? formatRefreshedAgo(lastRefreshedAt, nowMs) : '';
  const resolvedTitle = title || (agoLabel ? `${label} (updated ${agoLabel})` : label);

  if (iconOnly) {
    return (
      <div className="inline-flex items-center gap-1.5">
        {!refreshing && agoLabel && (
          <span className="text-xs text-muted-foreground">{agoLabel}</span>
        )}
        <Button
          type="button"
          variant={variant}
          size={size}
          onClick={handleClick}
          disabled={refreshing}
          title={resolvedTitle}
          aria-label={resolvedTitle}
          className={className}
        >
          <RefreshCw className={cn('size-4', refreshing && 'animate-spin')} />
        </Button>
      </div>
    );
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={handleClick}
      disabled={refreshing}
      title={resolvedTitle}
      className={cn('gap-2', className)}
    >
      <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} />
      <span>{refreshing ? 'Refreshing…' : label}</span>
      {!refreshing && agoLabel && (
        <span className="text-xs font-normal text-muted-foreground">
          · {agoLabel}
        </span>
      )}
    </Button>
  );
}
