/**
 * Formats an ISO date string into a friendly relative time label.
 * e.g. "just now", "5m ago", "2h ago", "yesterday", "3d ago", or formatted date.
 */
export function formatTimeAgo(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return '';
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (isNaN(date.getTime())) return '';

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHour < 24) return `${diffHour}h ago`;
  if (diffDay === 1) return 'yesterday';
  if (diffDay < 7) return `${diffDay}d ago`;

  return date.toLocaleDateString('en-IN', {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

/**
 * Formats a timestamp for Refresh buttons, showing "just now" under 60s
 * and "1 min ago" / "X mins ago" thereafter.
 */
export function formatRefreshedAgo(
  dateInput: number | string | Date | null | undefined,
  nowMs: number = Date.now(),
): string {
  if (dateInput === null || dateInput === undefined) return '';
  const dateMs =
    typeof dateInput === 'number'
      ? dateInput
      : (typeof dateInput === 'string' ? new Date(dateInput) : dateInput).getTime();
  if (Number.isNaN(dateMs)) return '';

  const diffSec = Math.max(0, Math.floor((nowMs - dateMs) / 1000));
  if (diffSec < 60) return 'just now';

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin === 1) return '1 min ago';
  if (diffMin < 60) return `${diffMin} mins ago`;

  const diffHour = Math.floor(diffMin / 60);
  if (diffHour === 1) return '1 hr ago';
  if (diffHour < 24) return `${diffHour} hrs ago`;

  return formatTimeAgo(new Date(dateMs));
}
