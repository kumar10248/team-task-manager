'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { authApi } from '@/lib/api';
import { ENERGY_LEVELS, localDayKey } from '@/lib/energy';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/Toast';

const SKIP_KEY = 'taskforge_checkin_skipped';

/**
 * After clock-in, asks one optional question: "Energy today?".
 * Answers roll up into an anonymous team morale trend on the dashboard.
 */
export default function CheckInPrompt() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onClockIn = () => {
      const today = localDayKey();
      try {
        if (localStorage.getItem(SKIP_KEY) === today) return;
      } catch {}
      authApi
        .getCheckIn(today)
        .then((res) => { if (!res.checkIn) setOpen(true); })
        .catch(() => {});
    };
    window.addEventListener('taskforge:clockedin', onClockIn);
    return () => window.removeEventListener('taskforge:clockedin', onClockIn);
  }, []);

  if (!open) return null;

  const answer = async (energy: number) => {
    setSaving(true);
    try {
      await authApi.checkIn({ energy, day: localDayKey() });
      toast('Thanks — check-in saved', 'success');
      setOpen(false);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save check-in', 'error');
    } finally {
      setSaving(false);
    }
  };

  const skip = () => {
    try { localStorage.setItem(SKIP_KEY, localDayKey()); } catch {}
    setOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-label="Daily energy check-in"
      className="animate-fade-in"
      style={{
        position: 'fixed',
        right: 24,
        bottom: 'calc(96px + var(--tf-bottom-offset, 0px))',
        zIndex: 99998,
        width: 320,
        maxWidth: 'calc(100vw - 32px)',
        background: 'var(--tf-glass-elevated)',
        backdropFilter: 'blur(22px) saturate(180%)',
        WebkitBackdropFilter: 'blur(22px) saturate(180%)',
        border: '1px solid var(--tf-glass-edge)',
        boxShadow: 'var(--shadow-popover)',
        borderRadius: 14,
        padding: 16,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>Energy today?</div>
          <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 2 }}>
            Optional. Only shown to admins as an anonymous team average.
          </div>
        </div>
        <Button type="button" variant="ghost" size="icon-xs" onClick={skip} aria-label="Skip today">
          <X size={14} />
        </Button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6, marginTop: 12 }}>
        {ENERGY_LEVELS.map((lvl) => (
          <button
            key={lvl.value}
            type="button"
            disabled={saving}
            onClick={() => void answer(lvl.value)}
            title={lvl.label}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 4,
              padding: '8px 2px',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              background: 'var(--color-bg)',
              cursor: saving ? 'wait' : 'pointer',
              fontSize: 11,
              color: 'var(--color-text-muted)',
            }}
          >
            <span style={{ fontSize: 14, lineHeight: 1.1, minHeight: 16 }}>{lvl.icon}</span>
            {lvl.label}
          </button>
        ))}
      </div>
    </div>
  );
}
