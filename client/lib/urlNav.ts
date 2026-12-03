'use client';
import type { AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime';

export function startTopLoader(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('tf:toploader-start'));
  }
}

export function stopTopLoader(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('tf:toploader-done'));
  }
}

export function buildUrlWithParams(
  pathname: string,
  currentParams: URLSearchParams | string | Record<string, string | undefined>,
  updates: Record<string, string | number | null | undefined>
): string {
  const sp =
    typeof currentParams === 'string'
      ? new URLSearchParams(currentParams)
      : currentParams instanceof URLSearchParams
        ? new URLSearchParams(currentParams.toString())
        : new URLSearchParams(
            Object.entries(currentParams).filter(([, v]) => v !== undefined) as Array<[string, string]>
          );

  Object.entries(updates).forEach(([key, val]) => {
    if (val === undefined || val === null || String(val).trim() === '') {
      sp.delete(key);
    } else {
      sp.set(key, String(val));
    }
  });

  const qs = sp.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

export function pushWithLoader(router: AppRouterInstance, href: string): void {
  if (typeof window !== 'undefined') {
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== href) {
      startTopLoader();
    }
  }
  router.push(href);
}
