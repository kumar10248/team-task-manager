'use client';

import { useEffect, useState } from 'react';
import { Flame } from 'lucide-react';
import { dashboardApi, WorkloadData, WorkloadPerson, WorkloadStatus } from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const STATUS_META: Record<WorkloadStatus, { label: string; bg: string; fg: string }> = {
  overloaded: { label: 'Overloaded', bg: 'var(--color-danger-soft)', fg: 'var(--color-danger-text)' },
  busy: { label: 'Busy', bg: 'var(--color-warning-soft)', fg: 'var(--color-warning-text)' },
  ok: { label: 'On track', bg: 'var(--color-success-soft)', fg: 'var(--color-success-text)' },
  idle: { label: 'No open work', bg: 'var(--color-muted)', fg: 'var(--color-muted-foreground)' },
};

const RANGES = [7, 14, 28] as const;

/** Cell shade: share of the person's typical day that they actually worked. */
function cellStyle(hours: number, capacity: number): React.CSSProperties {
  if (hours <= 0) return { background: 'var(--color-muted)' };
  const ratio = hours / Math.max(capacity, 1);
  if (ratio > 1.25) return { background: 'var(--color-danger)', color: '#fff' };
  const alpha = Math.min(0.2 + ratio * 0.7, 0.9);
  return {
    background: `color-mix(in srgb, var(--color-primary) ${Math.round(alpha * 100)}%, transparent)`,
    color: alpha > 0.55 ? '#fff' : 'var(--color-text)',
  };
}

function dayLabel(date: string) {
  const d = new Date(`${date}T00:00:00`);
  return {
    weekday: d.toLocaleDateString(undefined, { weekday: 'narrow' }),
    day: d.getDate(),
    isWeekend: d.getDay() === 0 || d.getDay() === 6,
    full: d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }),
  };
}

function LoadBar({ person, dueSoonDays }: { person: WorkloadPerson; dueSoonDays: number }) {
  const meta = STATUS_META[person.status];
  const pct = Math.min(person.loadRatio * 100, 100);
  return (
    <div className="flex min-w-[12.8571rem] flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <Badge variant="outline" className="border-none" style={{ background: meta.bg, color: meta.fg }}>
          {meta.label}
        </Badge>
        <span className="text-xs text-muted-foreground">
          {person.dueSoonHours}h due / {Math.round(person.dailyCapacity * 5)}h cap
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: meta.fg }} />
      </div>
      <span className="text-[0.7857rem] text-muted-foreground">
        {person.openTaskCount} open · {person.remainingHours}h left
        {person.overdueCount > 0 && <> · <span style={{ color: 'var(--color-danger-text)' }}>{person.overdueCount} overdue</span></>}
        {person.unestimatedCount > 0 && <> · {person.unestimatedCount} unestimated</>}
        {person.capacityIsDefault && <> · capacity assumed 8h/day</>}
        <span className="sr-only"> (work due within {dueSoonDays} days vs. 5 working days of typical hours)</span>
      </span>
    </div>
  );
}

export default function WorkloadHeatmap() {
  const [range, setRange] = useState<(typeof RANGES)[number]>(14);
  const [data, setData] = useState<WorkloadData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    dashboardApi
      .getWorkload(range)
      .then((res) => { if (!cancelled) { setData(res.workload); setError(false); } })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [range]);

  if (error || (data && data.people.length === 0)) return null;

  const overloaded = data?.people.filter((p) => p.status === 'overloaded').length ?? 0;

  return (
    <Card className="mt-6 border-border bg-surface shadow-[var(--shadow-card)]">
      <CardContent className="p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary/8">
              <Flame size={16} color="var(--color-primary)" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">Team Workload</h2>
              <p className="text-xs text-muted-foreground">
                Hours clocked per day, next to the work due in the next {data?.dueSoonDays ?? 7} days
                {overloaded > 0 && (
                  <span style={{ color: 'var(--color-danger-text)' }}> · {overloaded} overloaded</span>
                )}
              </p>
            </div>
          </div>
          <div className="flex gap-1">
            {RANGES.map((r) => (
              <Button key={r} size="xs" variant={r === range ? 'default' : 'outline'} onClick={() => setRange(r)}>
                {r}d
              </Button>
            ))}
          </div>
        </div>

        {!data ? (
          <div className="h-32 animate-pulse rounded-lg bg-muted" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-separate" style={{ borderSpacing: 3 }}>
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-surface pr-3 text-left text-xs font-medium text-muted-foreground">Member</th>
                  {data.days.map((date) => {
                    const l = dayLabel(date);
                    return (
                      <th key={date} className="w-8 text-center text-[0.7143rem] font-medium text-muted-foreground" title={l.full}>
                        <div style={{ opacity: l.isWeekend ? 0.5 : 1 }}>{l.weekday}</div>
                        <div>{l.day}</div>
                      </th>
                    );
                  })}
                  <th className="pl-3 text-left text-xs font-medium text-muted-foreground">Upcoming load</th>
                </tr>
              </thead>
              <tbody>
                {data.people.map((p) => (
                  <tr key={p.user._id}>
                    <td className="sticky left-0 z-10 bg-surface pr-3">
                      <div className="flex items-center gap-2">
                        <Avatar className="size-7">
                          {p.user.avatar && <AvatarImage src={p.user.avatar} alt={p.user.name} />}
                          <AvatarFallback className="bg-brand text-xs font-semibold text-white">
                            {p.user.name?.[0]?.toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="max-w-[10rem] truncate text-sm font-medium text-foreground">{p.user.name}</div>
                          <div className="text-[0.7857rem] text-muted-foreground">{p.totalWorkedHours}h worked</div>
                        </div>
                      </div>
                    </td>
                    {p.days.map((d) => (
                      <td
                        key={d.date}
                        className="h-8 w-8 rounded-md text-center text-[0.7143rem] font-medium"
                        style={cellStyle(d.workedHours, p.dailyCapacity)}
                        title={`${dayLabel(d.date).full}: ${d.workedHours}h clocked in · ${d.loggedHours}h logged on tasks`}
                      >
                        {d.workedHours > 0 ? Math.round(d.workedHours) : ''}
                      </td>
                    ))}
                    <td className="pl-3 align-middle">
                      <LoadBar person={p} dueSoonDays={data.dueSoonDays} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
