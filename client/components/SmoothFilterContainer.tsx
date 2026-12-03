'use client';
import React, { useEffect, useLayoutEffect, useRef } from 'react';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface SmoothFilterContainerProps {
  /** Key representing active filter/tab/page values. Changing it triggers a smooth reveal. */
  filterKey: string;
  /** When true, smoothly dims current results and displays a sleek top progress shimmer until data resolves. */
  loading?: boolean;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Wraps a filtered data region (table, grid, list, summary) — keep filter inputs/selects outside so focus stays intact.
 * Uses CSS dim state during async fetches and synchronous pre-paint Web Animations on settled updates
 * so new data enters smoothly without sudden pops, 1-frame flashes, or child DOM remounts.
 */
export default function SmoothFilterContainer({
  filterKey,
  loading = false,
  children,
  className = '',
  style,
}: SmoothFilterContainerProps) {
  const contentRef = useRef<HTMLDivElement | null>(null);
  const animRef = useRef<Animation | null>(null);
  const mountedRef = useRef(false);
  const prevLoadingRef = useRef(loading);
  const lastSettledKeyRef = useRef(filterKey);

  useIsomorphicLayoutEffect(() => {
    const wasLoading = prevLoadingRef.current;
    prevLoadingRef.current = loading;

    if (!mountedRef.current) {
      mountedRef.current = true;
      if (!loading) {
        lastSettledKeyRef.current = filterKey;
      }
      return;
    }

    if (loading) {
      return;
    }

    const keyChanged = lastSettledKeyRef.current !== filterKey;
    const finishedLoading = wasLoading && !loading;

    if (!keyChanged && !finishedLoading) {
      return;
    }

    lastSettledKeyRef.current = filterKey;

    const el = contentRef.current;
    if (!el || typeof el.animate !== 'function') return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (animRef.current) {
      animRef.current.cancel();
      animRef.current = null;
    }

    if (prefersReducedMotion) {
      animRef.current = el.animate(
        [{ opacity: 0.65 }, { opacity: 1 }],
        { duration: 150, easing: 'ease-out', fill: 'none' }
      );
      return;
    }

    animRef.current = el.animate(
      [
        { opacity: 0.38, transform: 'translateY(6px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      {
        duration: 280,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        fill: 'none',
      }
    );
  }, [filterKey, loading]);

  return (
    <div
      className={`tf-filter-stage ${loading ? 'is-loading' : ''} ${className}`.trim()}
      style={style}
      aria-busy={loading || undefined}
    >
      {loading && (
        <div className="tf-filter-progress-track" aria-hidden="true">
          <div className="tf-filter-progress-bar" />
        </div>
      )}
      <div ref={contentRef}>{children}</div>
    </div>
  );
}
