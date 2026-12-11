'use client';
import React, { useState } from 'react';
import { useTimer, formatStopwatch } from '@/lib/timer-context';
import { Clock, Square, X, ChevronRight, Check } from 'lucide-react';
import Link from 'next/link';
import ConfirmModal from '@/components/ConfirmModal';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default function ActiveTimerWidget() {
  const { activeTimer, elapsedSeconds, stopAndLog, cancelTimer, focusUntil, extendFocus, endFocus } = useTimer();
  const [showLogModal, setShowLogModal] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [customDesc, setCustomDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!activeTimer) return null;

  const currentMinutes = Math.max(1, Math.round(elapsedSeconds / 60));

  const handleStopAndLogDirect = async () => {
    setSubmitting(true);
    await stopAndLog(undefined, customDesc.trim() || undefined);
    setSubmitting(false);
    setShowLogModal(false);
    setCustomDesc('');
  };

  return (
    <>
      <div
        className="active-timer-pill animate-fade-in"
        style={{
          position: 'fixed',
          bottom: 'calc(24px + var(--tf-bottom-offset, 0px))',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 99999,
          background: 'var(--tf-glass-elevated)',
          backdropFilter: 'blur(22px) saturate(180%)',
          WebkitBackdropFilter: 'blur(22px) saturate(180%)',
          border: '1px solid var(--tf-glass-edge)',
          boxShadow: 'var(--shadow-popover)',
          borderRadius: 14,
          padding: '8px 16px',
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          maxWidth: '90vw',
        }}
      >
        {/* Pulsing indicator */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: 'var(--color-success)',
            }}
          />
          <span
            style={{
              position: 'absolute',
              width: 16,
              height: 16,
              borderRadius: '50%',
              border: '2px solid var(--color-success)',
              opacity: 0.4,
              animation: 'ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite',
            }}
          />
        </div>

        {/* Task Title & Project */}
        <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                fontSize: 12,
                fontWeight: 500,
                color: 'var(--color-text-muted)',
              }}
            >
              Tracking Time
            </span>
          </div>
          <div
            style={{
              fontSize: 14,
              fontWeight: 500,
              color: 'var(--color-text)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: 200,
            }}
            title={activeTimer.taskTitle}
          >
            {activeTimer.taskTitle}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--color-text-muted)', marginTop: 2 }}>
            {focusUntil ? (
              <>
                <span title="Comments, mentions and status updates are held until focus ends">
                  🎧 Focusing until {new Date(focusUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                </span>
                <Button type="button" variant="link" size="xs" className="h-auto p-0 text-[0.7857rem]" onClick={() => void extendFocus(30)}>
                  +30m
                </Button>
                <Button type="button" variant="link" size="xs" className="h-auto p-0 text-[0.7857rem] text-muted-foreground" onClick={() => void endFocus()}>
                  End focus
                </Button>
              </>
            ) : (
              <Button type="button" variant="link" size="xs" className="h-auto p-0 text-[0.7857rem]" onClick={() => void extendFocus(60)}>
                🎧 Focus for 1h
              </Button>
            )}
          </div>
        </div>

        {/* Stopwatch display */}
        <Badge
          variant="outline"
          className="h-auto rounded-lg border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-base font-semibold tabular-nums text-[var(--color-text)]"
        >
          {formatStopwatch(elapsedSeconds)}
        </Badge>

        {/* Stop & Log Action Button */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={submitting}
          onClick={handleStopAndLogDirect}
          className="text-[var(--color-danger)] hover:text-[var(--color-danger-text)]"
          title="Stop timer and log elapsed time to task"
        >
          <Square size={12} fill="currentColor" />
          <span>Stop & Log</span>
        </Button>

        {/* Discard button */}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={() => setShowDiscardConfirm(true)}
          className="text-[var(--color-text-muted)] hover:text-[var(--color-danger)]"
          title="Discard timer"
          aria-label="Discard timer"
        >
          <X size={14} />
        </Button>
      </div>

      {/* ══ Discard Timer Confirmation Card ══ */}
      <ConfirmModal
        isOpen={showDiscardConfirm}
        title="Discard Active Timer"
        confirmText="Discard Timer"
        variant="danger"
        iconType="trash"
        onClose={() => setShowDiscardConfirm(false)}
        onConfirm={() => {
          cancelTimer();
          setShowDiscardConfirm(false);
        }}
        message={
          <>
            Are you sure you want to discard the current running timer for{' '}
            <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>{activeTimer.taskTitle}</strong>?
            The elapsed time ({formatStopwatch(elapsedSeconds)}) will not be logged.
          </>
        }
      />
    </>
  );
}
