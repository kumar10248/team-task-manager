'use client';

import { useEffect, useState } from 'react';

/** "🎧 Focusing until 3:40" — rendered only while the focus window is open. */
export default function FocusBadge({ until, compact = false }: { until?: string | null; compact?: boolean }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!until) return;
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, [until]);

  if (!until) return null;
  const end = new Date(until);
  if (Number.isNaN(end.getTime()) || end.getTime() <= now) return null;

  const time = end.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return (
    <span
      title={`In focus mode until ${time}. Non-urgent notifications reach them afterwards.`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        fontSize: 11,
        fontWeight: 500,
        padding: compact ? '0 6px' : '1px 8px',
        borderRadius: 999,
        background: 'var(--color-primary-soft)',
        color: 'var(--color-primary)',
        whiteSpace: 'nowrap',
      }}
    >
      🎧 {compact ? time : `Focusing until ${time}`}
    </span>
  );
}
