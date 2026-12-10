/**
 * Deadline display that respects who the deadline is for.
 * Date-only deadlines are calendar days (shown without shifting across zones);
 * timed deadlines are exact instants set in a specific zone.
 */

export interface DueLike {
  dueDate?: string | null;
  dueTime?: string | null;
  dueTimezone?: string | null;
  status?: string;
}

export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function isTimedDue(t: DueLike): boolean {
  return Boolean(t.dueDate && t.dueTime && t.dueTimezone);
}

/** Short zone label at a given moment, e.g. "IST", "EST", "GMT+5:30". */
export function tzShortName(tz: string, at: Date = new Date()): string {
  try {
    const part = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' })
      .formatToParts(at)
      .find((p) => p.type === 'timeZoneName');
    return part?.value || tz;
  } catch {
    return tz;
  }
}

/** YYYY-MM-DD of an instant in a zone. */
export function dayInZone(iso: string | Date, tz: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}

/** Calendar day (YYYY-MM-DD) a deadline falls on, as the form should show it. */
export function dueDayKey(t: DueLike): string {
  if (!t.dueDate) return '';
  if (isTimedDue(t)) return dayInZone(t.dueDate, t.dueTimezone as string);
  return t.dueDate.slice(0, 10);
}

/**
 * Moment a task becomes overdue. Timed: the exact instant.
 * Date-only: the end of that calendar day in the viewer's zone.
 */
export function dueInstantMs(t: DueLike): number | null {
  if (!t.dueDate) return null;
  if (isTimedDue(t)) return new Date(t.dueDate).getTime();
  const [y, m, d] = t.dueDate.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
}

export function isDueOverdue(t: DueLike, now: number = Date.now()): boolean {
  if (t.status === 'done' || t.status === 'canceled') return false;
  const at = dueInstantMs(t);
  return at !== null && now > at;
}

function fmtTime(date: Date, tz: string) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

function fmtDay(date: Date, tz: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    day: 'numeric',
    month: 'short',
  }).format(date);
}

/**
 * Human text for a deadline.
 * - short: compact label for cards ("8 Dec" / "8 Dec, 5:00 PM IST")
 * - detail: adds the viewer's local equivalent when zones differ
 */
export function formatDue(t: DueLike, viewerTz: string = browserTimeZone()): { short: string; detail: string } {
  if (!t.dueDate) return { short: '—', detail: '' };
  if (!isTimedDue(t)) {
    const [y, m, d] = t.dueDate.slice(0, 10).split('-').map(Number);
    const label = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(Date.UTC(y, m - 1, d)));
    return { short: label, detail: `Due ${label} (end of day)` };
  }
  const at = new Date(t.dueDate);
  const tz = t.dueTimezone as string;
  const theirs = `${fmtDay(at, tz)}, ${fmtTime(at, tz)} ${tzShortName(tz, at)}`;
  const sameZone = tzShortName(tz, at) === tzShortName(viewerTz, at) && fmtTime(at, tz) === fmtTime(at, viewerTz);
  if (sameZone) return { short: theirs, detail: `Due ${theirs}` };
  const mine = `${fmtDay(at, viewerTz) !== fmtDay(at, tz) ? `${fmtDay(at, viewerTz)}, ` : ''}${fmtTime(at, viewerTz)}`;
  return { short: theirs, detail: `Due ${theirs} · ${mine} your time` };
}

/** Zones worth offering in the deadline picker: assignees' first, then the viewer's, then UTC. */
export function zoneChoices(assigneeZones: (string | null | undefined)[], viewerTz: string = browserTimeZone()): string[] {
  return [...new Set([...assigneeZones.filter((z): z is string => Boolean(z)), viewerTz, 'UTC'])];
}
