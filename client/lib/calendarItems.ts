import type { Cycle, Meeting, Module, Task } from './api';
import { dueDayKey } from './timezone';

export interface CycleMilestone {
  cycle: Cycle;
  kind: 'start' | 'end' | 'single';
}

export interface ModuleMilestone {
  module: Module;
  kind: 'start' | 'target' | 'single';
}

export interface CalendarDayBuckets {
  tasksByDate: Record<string, Task[]>;
  meetingsByDate: Record<string, Meeting[]>;
  cycleMilestonesByDate: Record<string, CycleMilestone[]>;
  moduleMilestonesByDate: Record<string, ModuleMilestone[]>;
  cycleRanges: Array<{ cycle: Cycle; startKey: string; endKey: string }>;
}

/** Local YYYY-MM-DD key for a Date or timestamp string. */
export function localDayKey(value: string | Date): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Extract the calendar YYYY-MM-DD key for date-only fields (Cycles / Modules).
 * Preserves midnight-UTC dates (e.g. `2026-12-10T00:00:00.000Z`) without shifting across zones.
 */
export function calendarDateKey(value?: string | null): string {
  if (!value) return '';
  const trimmed = String(value).trim();
  const isoPrefix = /^(\d{4}-\d{2}-\d{2})(?:$|T00:00:00(?:\.000)?Z)/.exec(trimmed);
  if (isoPrefix) return isoPrefix[1];
  return localDayKey(trimmed);
}

function pushToMap<T>(map: Record<string, T[]>, key: string, item: T): void {
  if (!key) return;
  if (!map[key]) map[key] = [];
  map[key].push(item);
}

/** Group tasks, meetings, sprint cycles, and modules into per-day buckets for CalendarTab. */
export function buildCalendarDayBuckets({
  tasks,
  meetings,
  cycles = [],
  modules = [],
  cycleFilter,
  moduleFilter,
}: {
  tasks: Task[];
  meetings: Meeting[];
  cycles?: Cycle[];
  modules?: Module[];
  cycleFilter?: string;
  moduleFilter?: string;
}): CalendarDayBuckets {
  const tasksByDate: Record<string, Task[]> = {};
  for (const t of tasks) {
    const key = dueDayKey(t);
    if (key) pushToMap(tasksByDate, key, t);
  }

  const meetingsByDate: Record<string, Meeting[]> = {};
  const activeMeetings = [...meetings]
    .filter((m) => m.status !== 'cancelled' && Boolean(m.startTime))
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  for (const m of activeMeetings) {
    pushToMap(meetingsByDate, localDayKey(m.startTime), m);
  }

  const visibleCycles = cycles.filter((c) => {
    if (!cycleFilter || cycleFilter === 'all') return true;
    if (cycleFilter === 'none' || cycleFilter === 'unassigned') return false;
    return c._id === cycleFilter;
  });

  const cycleMilestonesByDate: Record<string, CycleMilestone[]> = {};
  const cycleRanges: Array<{ cycle: Cycle; startKey: string; endKey: string }> = [];
  for (const cycle of visibleCycles) {
    const startKey = calendarDateKey(cycle.startDate);
    const endKey = calendarDateKey(cycle.endDate);
    if (startKey && endKey) {
      const normalizedStart = startKey <= endKey ? startKey : endKey;
      const normalizedEnd = startKey <= endKey ? endKey : startKey;
      cycleRanges.push({ cycle, startKey: normalizedStart, endKey: normalizedEnd });
      if (normalizedStart === normalizedEnd) {
        pushToMap(cycleMilestonesByDate, normalizedStart, { cycle, kind: 'single' });
      } else {
        pushToMap(cycleMilestonesByDate, normalizedStart, { cycle, kind: 'start' });
        pushToMap(cycleMilestonesByDate, normalizedEnd, { cycle, kind: 'end' });
      }
    } else if (startKey) {
      pushToMap(cycleMilestonesByDate, startKey, { cycle, kind: 'start' });
    } else if (endKey) {
      pushToMap(cycleMilestonesByDate, endKey, { cycle, kind: 'end' });
    }
  }

  const visibleModules = modules.filter((m) => {
    if (m.status === 'canceled') return false;
    if (!moduleFilter || moduleFilter === 'all') return true;
    if (moduleFilter === 'none' || moduleFilter === 'unassigned') return false;
    return m._id === moduleFilter;
  });

  const moduleMilestonesByDate: Record<string, ModuleMilestone[]> = {};
  for (const mod of visibleModules) {
    const startKey = calendarDateKey(mod.startDate);
    const targetKey = calendarDateKey(mod.targetDate);
    if (startKey && targetKey && startKey === targetKey) {
      pushToMap(moduleMilestonesByDate, startKey, { module: mod, kind: 'single' });
    } else {
      if (startKey) pushToMap(moduleMilestonesByDate, startKey, { module: mod, kind: 'start' });
      if (targetKey) pushToMap(moduleMilestonesByDate, targetKey, { module: mod, kind: 'target' });
    }
  }

  return {
    tasksByDate,
    meetingsByDate,
    cycleMilestonesByDate,
    moduleMilestonesByDate,
    cycleRanges,
  };
}
