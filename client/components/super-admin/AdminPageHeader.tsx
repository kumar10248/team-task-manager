'use client';
import { RefreshCw, Crown } from 'lucide-react';
import { ReactNode } from 'react';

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
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 16,
        marginBottom: 28,
        paddingBottom: 20,
        borderBottom: '1px solid rgba(255, 255, 255, 0.06)',
      }}
    >
      <div style={{ minWidth: 0, flex: '1 1 280px' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 10.5,
            fontWeight: 700,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: '#fbbf24',
            marginBottom: 6,
          }}
        >
          <Crown size={12} /> Admin Console • {section}
        </div>
        <h1
          style={{
            fontFamily: 'Fraunces, serif',
            fontSize: 'clamp(22px, 3.2vw, 28px)',
            fontWeight: 500,
            color: 'var(--text-primary)',
            margin: 0,
            lineHeight: 1.2,
          }}
        >
          {title}
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 13.5, margin: '6px 0 0', lineHeight: 1.5 }}>
          {description}
        </p>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        {actions}
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="btn-ghost"
            style={{
              padding: '9px 16px',
              fontSize: 13,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
