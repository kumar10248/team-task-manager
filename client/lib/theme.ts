export const DARK_MODE_STORAGE_KEY = 'karyoflow:darkMode';

/** Read the cached dark mode preference from localStorage, or null if unset. */
export function readStoredDarkMode(): boolean | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(DARK_MODE_STORAGE_KEY);
    if (val === '1') return true;
    if (val === '0') return false;
  } catch {
    // Ignore storage restrictions
  }
  return null;
}

/** Toggle the `dark` class on <html> and optionally persist to localStorage. */
export function applyDarkMode(isDark: boolean, persist = true): void {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', isDark);
  }
  if (persist && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DARK_MODE_STORAGE_KEY, isDark ? '1' : '0');
    } catch {
      // Ignore storage restrictions
    }
  }
}

/** Remove any cached dark mode preference from localStorage. */
export function clearStoredDarkMode(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(DARK_MODE_STORAGE_KEY);
  } catch {
    // Ignore storage restrictions
  }
}
