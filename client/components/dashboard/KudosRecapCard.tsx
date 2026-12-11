'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Copy, HandHeart } from 'lucide-react';
import { kudosApi } from '@/lib/api';
import type { Kudos, KudosRecap } from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { useToast } from '@/components/Toast';

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(month: string) {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

const TYPE_LABEL: Record<Kudos['targetType'], string> = { task: 'finished task', comment: 'comment', doc: 'doc' };

function kudosHref(k: Kudos) {
  const pid = typeof k.project === 'string' ? k.project : k.project?._id;
  if (!pid) return null;
  if (k.targetType === 'doc' && k.doc) return `/projects/${pid}?tab=docs&doc=${k.doc}`;
  return `/projects/${pid}?tab=board`;
}

function recapText(recap: KudosRecap, name: string) {
  const lines = [
    `Kudos recap — ${name}, ${monthLabel(recap.month)}`,
    `${recap.receivedCount} kudos received from ${recap.uniqueGivers} teammate${recap.uniqueGivers === 1 ? '' : 's'}; ${recap.givenCount} given.`,
    `By type: ${recap.byType.task} finished tasks, ${recap.byType.comment} comments, ${recap.byType.doc} docs.`,
    '',
    ...recap.received.map(
      (k) =>
        `• ${new Date(k.createdAt).toLocaleDateString()} — ${k.from?.name || 'Someone'} for ${TYPE_LABEL[k.targetType]} "${k.targetTitle}"${
          k.message ? `: “${k.message}”` : ''
        }`,
    ),
  ];
  return lines.join('\n');
}

export default function KudosRecapCard({ currentUserId, currentUserName }: { currentUserId: string; currentUserName: string }) {
  const toast = useToast();
  const [month, setMonth] = useState(currentMonth);
  const [viewUser, setViewUser] = useState<{ _id: string; name: string }>({ _id: currentUserId, name: currentUserName });
  const [recap, setRecap] = useState<KudosRecap | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    kudosApi
      .recap({ month, ...(viewUser._id !== currentUserId ? { user: viewUser._id } : {}) })
      .then((res) => { if (!cancelled) { setRecap(res.recap); setFailed(false); } })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [month, viewUser._id, currentUserId]);

  if (failed && !recap) return null;

  const isSelf = viewUser._id === currentUserId;
  const isFuture = month >= currentMonth();

  const copyRecap = async () => {
    if (!recap) return;
    try {
      await navigator.clipboard.writeText(recapText(recap, viewUser.name));
      toast('Recap copied — paste it into an appraisal or 1:1 doc', 'success');
    } catch {
      toast('Could not copy to clipboard', 'error');
    }
  };

  return (
    <Card className="mt-6 border-border bg-surface shadow-[var(--shadow-card)]">
      <CardContent className="p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary/8">
              <HandHeart size={16} color="var(--color-primary)" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Kudos {isSelf ? '' : `· ${viewUser.name}`}
              </h2>
              <p className="text-xs text-muted-foreground">Recognition tied to finished tasks, comments and docs</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {!isSelf && (
              <Button size="xs" variant="ghost" onClick={() => setViewUser({ _id: currentUserId, name: currentUserName })}>
                Back to mine
              </Button>
            )}
            <Button size="icon-xs" variant="outline" onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label="Previous month">
              <ChevronLeft size={14} />
            </Button>
            <span className="min-w-[7.8571rem] text-center text-xs font-medium text-foreground">{monthLabel(month)}</span>
            <Button size="icon-xs" variant="outline" disabled={isFuture} onClick={() => setMonth((m) => shiftMonth(m, 1))} aria-label="Next month">
              <ChevronRight size={14} />
            </Button>
            <Button size="xs" variant="outline" disabled={!recap || recap.receivedCount === 0} onClick={() => void copyRecap()} title="Copy a text recap for appraisals">
              <Copy size={12} /> Copy recap
            </Button>
          </div>
        </div>

        {!recap ? (
          <div className="h-24 animate-pulse rounded-lg bg-muted" />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_280px]">
            <div>
              <div className="mb-4 grid grid-cols-3 gap-3">
                {[
                  { label: 'Received', value: recap.receivedCount },
                  { label: 'From teammates', value: recap.uniqueGivers },
                  { label: 'Given', value: recap.givenCount },
                ].map((s) => (
                  <div key={s.label} className="rounded-lg border border-border p-3">
                    <div className="text-xl font-semibold text-foreground">{s.value}</div>
                    <div className="text-xs text-muted-foreground">{s.label}</div>
                  </div>
                ))}
              </div>

              {recap.received.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No kudos {isSelf ? 'for you ' : ''}in {monthLabel(month)} yet. Give some on a finished task, a helpful comment or a doc.
                </p>
              ) : (
                <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto">
                  {recap.received.map((k) => {
                    const href = kudosHref(k);
                    return (
                      <li key={k._id} className="flex items-start gap-3 rounded-lg border border-border p-3">
                        <Avatar className="size-7">
                          {k.from?.avatar && <AvatarImage src={k.from.avatar} alt={k.from.name} />}
                          <AvatarFallback className="bg-brand text-xs font-semibold text-white">
                            {k.from?.name?.[0]?.toUpperCase() || '?'}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1 text-sm">
                          <div className="text-foreground">
                            <strong className="font-medium">{k.from?.name || 'Someone'}</strong> 👏 for {TYPE_LABEL[k.targetType]}{' '}
                            {href ? (
                              <Link href={href} className="text-brand hover:underline">“{k.targetTitle}”</Link>
                            ) : (
                              <span>“{k.targetTitle}”</span>
                            )}
                          </div>
                          {k.message && <div className="mt-0.5 text-xs italic text-muted-foreground">“{k.message}”</div>}
                          <div className="mt-0.5 text-[0.7857rem] text-muted-foreground">
                            {new Date(k.createdAt).toLocaleDateString()}
                            {typeof k.project === 'object' && k.project?.name ? ` · ${k.project.name}` : ''}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {recap.team && recap.team.length > 0 && (
              <div>
                <div className="mb-2 text-xs font-medium text-muted-foreground">Team this month (projects you admin)</div>
                <ul className="flex flex-col gap-1">
                  {recap.team.map((t) => (
                    <li key={t.user._id}>
                      <button
                        type="button"
                        onClick={() => setViewUser({ _id: t.user._id, name: t.user.name })}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                        style={{ background: t.user._id === viewUser._id ? 'var(--color-primary-soft)' : undefined }}
                      >
                        <Avatar className="size-6">
                          {t.user.avatar && <AvatarImage src={t.user.avatar} alt={t.user.name} />}
                          <AvatarFallback className="bg-brand text-[0.7143rem] font-semibold text-white">
                            {t.user.name?.[0]?.toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="flex-1 truncate text-foreground">{t.user.name}</span>
                        <span className="text-xs text-muted-foreground">👏 {t.received}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
