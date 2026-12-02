'use client';
import { useEffect } from 'react';
import Link from 'next/link';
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
        background: 'var(--bg-base)',
      }}
    >
      <div
        className="glass-panel"
        style={{
          maxWidth: 480,
          width: '100%',
          padding: '32px 28px',
          textAlign: 'center',
          border: '1px solid rgba(239, 68, 68, 0.28)',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.5)',
        }}
      >
        <div
          style={{
            width: 52,
            height: 52,
            borderRadius: 14,
            background: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 18px',
          }}
        >
          <AlertTriangle size={24} color="#f87171" />
        </div>

        <h2
          style={{
            fontFamily: 'Fraunces, serif',
            fontSize: 22,
            fontWeight: 500,
            color: 'var(--text-primary)',
            marginBottom: 8,
          }}
        >
          Something went wrong
        </h2>

        <p
          style={{
            fontSize: 13.5,
            color: 'var(--text-secondary)',
            lineHeight: 1.55,
            marginBottom: 22,
            wordBreak: 'break-word',
          }}
        >
          {error?.message || 'An unexpected error occurred while loading this page.'}
        </p>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => reset()}
            className="btn-primary"
            style={{ padding: '9px 18px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 7 }}
          >
            <RotateCcw size={14} /> Try Again
          </button>

          <Link
            href="/dashboard"
            className="btn-ghost"
            style={{
              padding: '9px 18px',
              fontSize: 13,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              textDecoration: 'none',
            }}
          >
            <LayoutDashboard size={14} /> Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
