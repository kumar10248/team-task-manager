export const ENERGY_LEVELS = [
  { value: 1, label: 'Drained', icon: '🪫' },
  { value: 2, label: 'Low', icon: '🔋' },
  { value: 3, label: 'Okay', icon: '🔋🔋' },
  { value: 4, label: 'Good', icon: '🔋🔋🔋' },
  { value: 5, label: 'Charged', icon: '⚡' },
] as const;

/** Today's calendar day in the browser's time zone, YYYY-MM-DD. */
export function localDayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function energyLabel(value: number | null | undefined): string {
  if (value == null) return '—';
  const rounded = Math.min(5, Math.max(1, Math.round(value)));
  return ENERGY_LEVELS[rounded - 1].label;
}
