'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/**
 * Global Next.js TopLoader progress bar.
 * Starts automatically on internal <Link> clicks, popstate history transitions,
 * and programmatic URL changes (`tf:toploader-start`), and finishes cleanly
 * when the route/query settles.
 */
export default function TopLoader() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams?.toString() || ''}`;

  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const trickleTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const finishTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevRouteKeyRef = useRef<string>(routeKey);
  const isRunningRef = useRef<boolean>(false);

  const clearTimers = useCallback(() => {
    if (trickleTimerRef.current) {
      clearInterval(trickleTimerRef.current);
      trickleTimerRef.current = null;
    }
    if (finishTimerRef.current) {
      clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  const finish = useCallback(() => {
    if (!isRunningRef.current) return;
    isRunningRef.current = false;
    if (trickleTimerRef.current) {
      clearInterval(trickleTimerRef.current);
      trickleTimerRef.current = null;
    }
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    setProgress(100);
    finishTimerRef.current = setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 220);
  }, []);

  const start = useCallback(() => {
    clearTimers();
    isRunningRef.current = true;
    setVisible(true);
    setProgress(18);

    trickleTimerRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 90) return prev;
        const step = prev < 50 ? 12 : prev < 75 ? 6 : 2;
        return Math.min(90, prev + step);
      });
    }, 150);

    // Safety fallback in case navigation is aborted or ends on the same URL
    safetyTimerRef.current = setTimeout(() => {
      finish();
    }, 6000);
  }, [clearTimers, finish]);

  useEffect(() => {
    if (prevRouteKeyRef.current !== routeKey) {
      prevRouteKeyRef.current = routeKey;
      const timer = setTimeout(() => finish(), 0);
      return () => clearTimeout(timer);
    }
  }, [routeKey, finish]);

  useEffect(() => {
    const onStartEvent = () => start();
    const onDoneEvent = () => finish();

    const onDocumentClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download')) return;

      const rawHref = anchor.getAttribute('href');
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
        return;
      }

      try {
        const dest = new URL(anchor.href, window.location.href);
        if (dest.origin !== window.location.origin) return;
        const destKey = `${dest.pathname}${dest.search}`;
        const curKey = `${window.location.pathname}${window.location.search}`;
        if (destKey !== curKey) {
          start();
        }
      } catch {
        // Ignore malformed URLs
      }
    };

    const onPopState = () => start();

    window.addEventListener('tf:toploader-start', onStartEvent);
    window.addEventListener('tf:toploader-done', onDoneEvent);
    window.addEventListener('popstate', onPopState);
    document.addEventListener('click', onDocumentClick, true);

    return () => {
      window.removeEventListener('tf:toploader-start', onStartEvent);
      window.removeEventListener('tf:toploader-done', onDoneEvent);
      window.removeEventListener('popstate', onPopState);
      document.removeEventListener('click', onDocumentClick, true);
      clearTimers();
    };
  }, [start, finish, clearTimers]);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        height: 3,
        zIndex: 99999,
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          height: '100%',
          width: `${progress}%`,
          background: 'linear-gradient(90deg, #6366f1, #a855f7, #38bdf8)',
          boxShadow: '0 0 12px rgba(129, 140, 248, 0.85), 0 0 4px rgba(56, 189, 248, 0.9)',
          transition: progress === 100 ? 'width 160ms ease-out, opacity 200ms ease' : 'width 180ms ease-out',
          opacity: visible ? 1 : 0,
        }}
      />
    </div>
  );
}
