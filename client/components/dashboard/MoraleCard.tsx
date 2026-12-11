'use client';

import { useEffect, useState } from 'react';
import { BatteryMedium, TrendingDown, TrendingUp } from 'lucide-react';
import { dashboardApi } from '@/lib/api';
import type { MoraleData } from '@/lib/api';
import { energyLabel } from '@/lib/energy';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const RANGES = [14, 30, 90] as const;
const CHART_H = 120;

function shortDay(day: string) {
  const d = new Date(`${day}T00:00:00`);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export default function MoraleCard() {
  const [range, setRange] = useState<(typeof RANGES)[number]>(30);
  const [data, setData] = useState<MoraleData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    dashboardApi
      .getMorale(range)
      .then((res) => { if (!cancelled) { setData(res.morale); setFailed(false); } })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [range]);

  if (failed) return null;

  const team = Boolean(data?.isTeamView);
  const hasTeamData = Boolean(data?.series.some((d) => d.average !== null));
  const hasMine = Boolean(data?.series.some((d) => d.mine !== null));
  if (data && !hasTeamData && !hasMine) {
    return (
      <Card className="mt-6 border-border bg-surface shadow-[var(--shadow-card)]">
        <CardContent className="flex items-center gap-3 p-6 text-sm text-muted-foreground">
          <BatteryMedium size={18} color="var(--color-primary)" />
          {team
            ? `Team energy appears here once at least ${data.minResponses} people answer the optional check-in on the same day.`
            : 'Your energy check-ins (asked after clock-in) will show up here as a trend.'}
        </CardContent>
      </Card>
    );
  }

  const n = data?.series.length || 1;
  const barW = 100 / n;
  const wow = data?.weekOverWeek ?? null;

  return (
    <Card className="mt-6 border-border bg-surface shadow-[var(--shadow-card)]">
      <CardContent className="p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary/8">
              <BatteryMedium size={16} color="var(--color-primary)" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">{team ? 'Team energy' : 'My energy'}</h2>
              <p className="text-xs text-muted-foreground">
                {team
                  ? `Anonymous average of daily check-ins · days with fewer than ${data?.minResponses ?? 3} answers are hidden`
                  : 'Your answers to the optional check-in at clock-in'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {team && data?.overallAverage != null && (
              <span className="text-sm text-foreground">
                Avg <strong>{data.overallAverage}</strong>/5 ({energyLabel(data.overallAverage)})
              </span>
            )}
            {team && wow != null && wow !== 0 && (
              <span
                className="inline-flex items-center gap-1 text-xs font-medium"
                style={{ color: wow > 0 ? 'var(--color-success-text)' : 'var(--color-danger-text)' }}
                title="Last 7 days compared with the 7 days before"
              >
                {wow > 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                {wow > 0 ? '+' : ''}{wow} vs last week
              </span>
            )}
            <div className="flex gap-1">
              {RANGES.map((r) => (
                <Button key={r} size="xs" variant={r === range ? 'default' : 'outline'} onClick={() => setRange(r)}>
                  {r}d
                </Button>
              ))}
            </div>
          </div>
        </div>

        {!data ? (
          <div className="h-32 animate-pulse rounded-lg bg-muted" />
        ) : (
          <>
            <div className="relative w-full" style={{ height: CHART_H }}>
              {/* 1–5 gridlines */}
              {[1, 2, 3, 4, 5].map((v) => (
                <div
                  key={v}
                  className="absolute left-0 right-0 border-t border-dashed border-border"
                  style={{ bottom: `${((v - 1) / 4) * 100}%` }}
                />
              ))}
              {data.series.map((d, i) => {
                const value = team ? d.average : d.mine;
                const left = `${i * barW}%`;
                const tip = `${shortDay(d.day)}: ${
                  team
                    ? d.average !== null
                      ? `team ${d.average}/5 from ${d.responses} answers${d.lowShare ? ` · ${Math.round(d.lowShare * 100)}% low` : ''}`
                      : d.responses > 0
                      ? `${d.responses} answer${d.responses === 1 ? '' : 's'} (hidden — too few)`
                      : 'no answers'
                    : d.mine !== null
                    ? `${d.mine}/5 (${energyLabel(d.mine)})`
                    : 'no check-in'
                }${team && d.mine !== null ? ` · you: ${d.mine}` : ''}`;
                return (
                  <div key={d.day} className="absolute bottom-0 flex h-full items-end justify-center" style={{ left, width: `${barW}%` }} title={tip}>
                    {value !== null ? (
                      <div
                        className="w-[60%] max-w-[1.2857rem] rounded-t-sm"
                        style={{
                          height: `${Math.max(((value - 1) / 4) * 100, 4)}%`,
                          background:
                            value <= 2 ? 'var(--color-danger)' : value < 3.5 ? 'var(--color-warning)' : 'var(--color-success)',
                          opacity: 0.85,
                        }}
                      />
                    ) : (
                      <div className="mb-0.5 h-1 w-1 rounded-full bg-muted-foreground/30" />
                    )}
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex justify-between text-[0.7857rem] text-muted-foreground">
              <span>{shortDay(data.series[0].day)}</span>
              <span>Charged ⚡ = 5 · Drained 🪫 = 1</span>
              <span>{shortDay(data.series[data.series.length - 1].day)}</span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
