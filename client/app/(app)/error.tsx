'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { AlertTriangle, RotateCcw, LayoutDashboard } from 'lucide-react';

export default function AppRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[AppRouteError]', error);
  }, [error]);

  return (
    <div
      style={{
        minHeight: '80vh',
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        background: 'var(--color-bg)',
      }}
    >
      <div
        className="glass-panel"
        style={{
          maxWidth: 480,
          width: '100%',
          padding: 32,
          textAlign: 'center',
        }}
      >
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: 12,
            background: 'var(--color-danger-bg)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
          }}
        >
          <AlertTriangle size={24} color="var(--color-danger)" />
        </div>

        <h2
          style={{
            fontSize: 20,
            fontWeight: 600,
            color: 'var(--color-text)',
            marginBottom: 8,
          }}
        >
          Something went wrong
        </h2>

        <p
          style={{
            fontSize: 14,
            color: 'var(--color-text-muted)',
            lineHeight: 1.5,
            marginBottom: 24,
            wordBreak: 'break-word',
          }}
        >
          {error?.message || 'An unexpected error occurred while loading this page.'}
        </p>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Button type="button" size="lg" onClick={() => reset()} className="gap-2">
            <RotateCcw size={14} /> Try Again
          </Button>

          <Button variant="outline" size="lg" render={<Link href="/dashboard" />} className="gap-2">
            <LayoutDashboard size={14} /> Dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}
