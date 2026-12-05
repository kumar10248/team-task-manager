'use client';
import React, { createContext, useContext, useEffect, useState, ReactNode, useCallback } from 'react';
import { tasksApi, notificationsApi, Task } from './api';
import { useToast } from '@/components/Toast';
import { useRealtimeEvent } from './realtime-context';

export const DEFAULT_FOCUS_MINUTES = 60;

export interface ActiveTimerData {
  taskId: string;
  projectId: string;
  taskTitle: string;
  startTime: number; // Date.now() timestamp
  projectName?: string;
  /** Focus mode end (ms timestamp); notifications are held until then. */
  focusUntil?: number | null;
}

export interface TimerContextValue {
  activeTimer: ActiveTimerData | null;
  elapsedSeconds: number;
  isTimerRunning: boolean;
  startTimer: (task: { _id: string; title: string; projectId?: string }, projectId: string, projectName?: string) => void;
  stopAndLog: (customMinutes?: number, description?: string) => Promise<boolean>;
  cancelTimer: () => void;
  formatStopwatch: (seconds: number) => string;
  /** Ms timestamp focus mode ends, or null when not focusing. */
  focusUntil: number | null;
  /** Start focus again, or push the current end time out by `minutes`. */
  extendFocus: (minutes?: number) => Promise<void>;
  endFocus: () => Promise<void>;
}

const STORAGE_KEY = 'taskforge_active_timer';

export function formatStopwatch(totalSec: number): string {
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${hrs > 0 ? `${hrs.toString().padStart(2, '0')}:` : ''}${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

const TimerContext = createContext<TimerContextValue | null>(null);

export function TimerProvider({ children }: { children: ReactNode }) {
  const [activeTimer, setActiveTimer] = useState<ActiveTimerData | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: ActiveTimerData = JSON.parse(saved);
        if (parsed.taskId && parsed.startTime) {
          return parsed;
        }
      }
    } catch (err) {
      console.error('Failed to restore active timer from localStorage:', err);
    }
    return null;
  });
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(() => {
    if (!activeTimer) return 0;
    return Math.max(0, Math.floor((Date.now() - activeTimer.startTime) / 1000));
  });
  const toast = useToast();

  const persist = (timer: ActiveTimerData | null) => {
    try {
      if (timer) localStorage.setItem(STORAGE_KEY, JSON.stringify(timer));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {}
  };

  const setFocusUntil = useCallback((focusUntil: number | null) => {
    setActiveTimer((prev) => {
      if (!prev) return prev;
      const next = { ...prev, focusUntil };
      persist(next);
      return next;
    });
  }, []);

  const beginFocus = useCallback(async (minutes: number, taskId?: string) => {
    try {
      const res = await notificationsApi.startFocus({ minutes, taskId });
      if (res.success) setFocusUntil(new Date(res.focusUntil).getTime());
    } catch {
      // Focus mode is a nice-to-have; the timer keeps working without it.
    }
  }, [setFocusUntil]);

  const releaseFocus = useCallback(async () => {
    try {
      await notificationsApi.stopFocus();
    } catch {}
  }, []);

  // Anything held during focus arrives as one batch (explicit stop or expiry).
  useRealtimeEvent('notifications:released', (payload) => {
    const count = Number(payload.count) || 0;
    const mentions = Number(payload.mentions) || 0;
    if (count > 0) {
      toast(
        `While you were focusing: ${count} notification${count === 1 ? '' : 's'}${mentions ? ` (${mentions} mention${mentions === 1 ? '' : 's'})` : ''} 🎧`,
        'success',
      );
    }
  });

  // Timer tick effect based on wall clock time
  useEffect(() => {
    if (!activeTimer) return;

    const initialSync = setTimeout(() => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - activeTimer.startTime) / 1000)));
    }, 0);

    const interval = setInterval(() => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - activeTimer.startTime) / 1000)));
    }, 1000);

    return () => {
      clearTimeout(initialSync);
      clearInterval(interval);
    };
  }, [activeTimer]);

  const startTimer = useCallback((
    task: { _id: string; title: string; projectId?: string },
    projectId: string,
    projectName?: string
  ) => {
    const targetPid = task.projectId || projectId;
    const newTimer: ActiveTimerData = {
      taskId: task._id,
      projectId: targetPid,
      taskTitle: task.title,
      startTime: Date.now(),
      projectName,
    };
    setActiveTimer(newTimer);
    setElapsedSeconds(0);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newTimer));
    } catch (err) {
      console.error('Failed to save timer to localStorage:', err);
    }
    toast(`Timer started for "${task.title}" — focus mode on 🎧`, 'success');
    void beginFocus(DEFAULT_FOCUS_MINUTES, task._id);
  }, [toast, beginFocus]);

  const stopAndLog = useCallback(async (customMinutes?: number, description?: string): Promise<boolean> => {
    if (!activeTimer) return false;

    const currentElapsed = Math.max(1, Math.floor((Date.now() - activeTimer.startTime) / 1000));
    const mins = typeof customMinutes === 'number' && customMinutes > 0
      ? customMinutes
      : Math.max(1, Math.round(currentElapsed / 60));

    const note = description || `Timer session (${formatStopwatch(currentElapsed)})`;

    try {
      const res = await tasksApi.logTime(activeTimer.projectId, activeTimer.taskId, {
        minutes: mins,
        description: note,
      });

      if (res.success) {
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        const timeStr = h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
        toast(`Logged ${timeStr} to "${activeTimer.taskTitle}"! ⏱️`, 'success');

        // Dispatch custom event for real-time local state update
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('taskforge:timelogged', {
            detail: {
              taskId: activeTimer.taskId,
              projectId: activeTimer.projectId,
              minutes: mins,
              updatedTask: res.task,
            }
          }));
        }

        setActiveTimer(null);
        setElapsedSeconds(0);
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {}
        void releaseFocus();
        return true;
      }
      return false;
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to log timer', 'error');
      return false;
    }
  }, [activeTimer, toast, releaseFocus]);

  const cancelTimer = useCallback(() => {
    if (!activeTimer) return;
    setActiveTimer(null);
    setElapsedSeconds(0);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
    toast('Timer cancelled');
    void releaseFocus();
  }, [activeTimer, toast, releaseFocus]);

  const extendFocus = useCallback(async (minutes = 30) => {
    if (!activeTimer) return;
    const now = Date.now();
    const base = activeTimer.focusUntil && activeTimer.focusUntil > now ? activeTimer.focusUntil : now;
    const total = Math.round((base - now) / 60000) + minutes;
    await beginFocus(total, activeTimer.taskId);
  }, [activeTimer, beginFocus]);

  const endFocus = useCallback(async () => {
    setFocusUntil(null);
    await releaseFocus();
  }, [setFocusUntil, releaseFocus]);

  // "Now" derived from the ticking stopwatch so focus expiry re-renders every second.
  const tickNow = activeTimer ? activeTimer.startTime + elapsedSeconds * 1000 : 0;
  const focusUntil = activeTimer?.focusUntil && activeTimer.focusUntil > tickNow ? activeTimer.focusUntil : null;

  return (
    <TimerContext.Provider
      value={{
        activeTimer,
        elapsedSeconds,
        isTimerRunning: Boolean(activeTimer),
        startTimer,
        stopAndLog,
        cancelTimer,
        formatStopwatch,
        focusUntil,
        extendFocus,
        endFocus,
      }}
    >
      {children}
    </TimerContext.Provider>
  );
}

export function useTimer(): TimerContextValue {
  const ctx = useContext(TimerContext);
  if (!ctx) {
    throw new Error('useTimer must be used within a TimerProvider');
  }
  return ctx;
}
