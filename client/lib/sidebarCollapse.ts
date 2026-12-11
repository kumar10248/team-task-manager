'use client';
import { useCallback, useState, useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (typeof window === 'undefined') {
    return () => {
      listeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith('karyoflow:')) {
      listener();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function readSidebarCollapsed(storageKey: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(storageKey) === '1';
  } catch {
    return false;
  }
}

export function writeSidebarCollapsed(storageKey: string, collapsed: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, collapsed ? '1' : '0');
  } catch {}
  notifyListeners();
}

function getServerSnapshot(): boolean {
  return false;
}

/**
 * Reads persisted collapse state synchronously on client renders so switching
 * routes never flashes the sidebar expanded before re-collapsing. Width
 * transitions are enabled only after an explicit toggle interaction.
 */
export function usePersistedSidebarCollapse(storageKey: string) {
  const collapsed = useSyncExternalStore(
    subscribe,
    () => readSidebarCollapsed(storageKey),
    getServerSnapshot,
  );
  const [animateWidth, setAnimateWidth] = useState(false);

  const toggleCollapsed = useCallback(() => {
    const next = !readSidebarCollapsed(storageKey);
    setAnimateWidth(true);
    writeSidebarCollapsed(storageKey, next);
  }, [storageKey]);

  return { collapsed, animateWidth, toggleCollapsed };
}
