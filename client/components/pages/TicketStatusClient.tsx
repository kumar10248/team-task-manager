'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, CalendarClock, Check, Radar, XCircle } from 'lucide-react';
import { intakeApi } from '@/lib/api';
import type { PublicTicketStage, PublicTicketStatus } from '@/lib/api';
import RefreshButton from '@/components/RefreshButton';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Spinner } from '@/components/ui/spinner';

const STAGE_LABELS: Record<PublicTicketStage, { title: string; detail: string }> = {
  received: { title: 'Received', detail: 'Your request is in the team’s queue.' },
  reviewed: { title: 'Reviewed', detail: 'The team has looked at your request.' },
  in_progress: { title: 'In progress', detail: 'Someone is actively working on it.' },
  done: { title: 'Done', detail: 'The work is complete.' },
};

const CATEGORY_LABELS: Record<string, string> = {
  feature_request: 'Feature request',
  bug_report: 'Bug report',
  inquiry: 'Inquiry',
  support: 'Support',
};

function formatDate(iso: string | null) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function headline(s: PublicTicketStatus) {
  if (s.outcome === 'declined') return 'This request was not accepted';
  if (s.outcome === 'canceled') return 'This request was closed';
  if (s.stage === 'done') return 'Your request is complete 🎉';
  if (s.stage === 'in_progress') return 'Your request is being worked on';
  if (s.stage === 'reviewed') return 'Accepted — scheduled for work';
  return 'Waiting for review';
}

export default function TicketStatusClient({ token }: { token: string }) {
  const [status, setStatus] = useState<PublicTicketStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchStatus = (onDone?: () => void) =>
    intakeApi
      .getPublicStatus(token)
      .then((res) => { setStatus(res.status); setError(null); })
      .catch((err) => setError(err instanceof Error ? err.message : 'Status link not found'))
      .finally(() => onDone?.());

  const load = () => {
    setRefreshing(true);
    void fetchStatus(() => setRefreshing(false));
  };

  useEffect(() => {
    void fetchStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (error && !status) {
    return (
      <div className="min-h-screen bg-page flex items-center justify-center p-4">
        <Card className="max-w-[31.4286rem] w-full text-center">
          <CardContent className="py-10 space-y-3">
            <AlertCircle className="w-8 h-8 text-danger mx-auto" />
            <h1 className="text-lg font-semibold text-ink">Status link not found</h1>
            <p className="text-sm text-ink-muted">This link may be mistyped, or the request was removed.</p>
            <Button variant="outline" render={<Link href="/" />}>Go to Karyoflow</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!status) {
    return (
      <div className="min-h-screen bg-page flex items-center justify-center">
        <Spinner />
      </div>
    );
  }

  const currentIndex = status.stages.indexOf(status.stage);
  const closed = Boolean(status.outcome);

  return (
    <div className="min-h-screen bg-page px-4 py-12 flex flex-col items-center">
      <div className="max-w-[42.8571rem] w-full mb-6 text-center">
        <Badge variant="default" className="mb-3 gap-1.5 px-2.5 text-xs font-medium">
          <Radar className="w-3.5 h-3.5" /> Request tracker
        </Badge>
        <div className="text-sm text-ink-muted">{status.project.name}</div>
        <h1 className="text-2xl font-semibold text-heading mt-1">{headline(status)}</h1>
      </div>

      <Card className="max-w-[42.8571rem] w-full shadow-[var(--shadow-card)]">
        <CardContent className="p-6 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="text-xs text-ink-muted">
                #{status.ticket.reference} · {CATEGORY_LABELS[status.ticket.category] || status.ticket.category}
              </div>
              <h2 className="text-base font-semibold text-ink mt-1 break-words">{status.ticket.title}</h2>
              <div className="text-xs text-ink-muted mt-1">Submitted {formatDate(status.ticket.submittedAt)}</div>
            </div>
            <RefreshButton
              iconOnly
              variant="ghost"
              size="icon"
              onRefresh={load}
              refreshing={refreshing}
            />
          </div>

          {/* Timeline */}
          <ol className="space-y-0">
            {status.stages.map((stage, i) => {
              const reached = i <= currentIndex;
              const isCurrent = i === currentIndex;
              const isClosedHere = closed && isCurrent;
              const isLast = i === status.stages.length - 1;
              const dim = closed && i > currentIndex;
              return (
                <li key={stage} className="flex gap-3" style={{ opacity: dim ? 0.35 : 1 }}>
                  <div className="flex flex-col items-center">
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
                      style={{
                        background: isClosedHere
                          ? 'var(--color-danger-soft)'
                          : reached
                          ? 'var(--color-primary)'
                          : 'var(--color-muted)',
                        color: isClosedHere ? 'var(--color-danger-text)' : reached ? '#fff' : 'var(--color-muted-foreground)',
                      }}
                    >
                      {isClosedHere ? <XCircle className="w-4 h-4" /> : reached ? <Check className="w-4 h-4" /> : <span className="text-xs">{i + 1}</span>}
                    </div>
                    {!isLast && (
                      <div className="w-0.5 flex-1 min-h-6" style={{ background: i < currentIndex ? 'var(--color-primary)' : 'var(--color-border)' }} />
                    )}
                  </div>
                  <div className="pb-5">
                    <div className={`text-sm ${isCurrent ? 'font-semibold text-ink' : 'text-ink-muted'}`}>
                      {STAGE_LABELS[stage].title}
                      {stage === 'received' && <span className="font-normal text-ink-muted"> · {formatDate(status.ticket.submittedAt)}</span>}
                      {stage === 'reviewed' && status.ticket.reviewedAt && reached && (
                        <span className="font-normal text-ink-muted"> · {formatDate(status.ticket.reviewedAt)}</span>
                      )}
                      {stage === 'done' && status.completedAt && (
                        <span className="font-normal text-ink-muted"> · {formatDate(status.completedAt)}</span>
                      )}
                    </div>
                    {isCurrent && !closed && <div className="text-xs text-ink-muted mt-0.5">{STAGE_LABELS[stage].detail}</div>}
                    {isClosedHere && status.outcome === 'declined' && (
                      <div className="text-xs mt-1" style={{ color: 'var(--color-danger-text)' }}>
                        {status.declineReason ? `Reason: ${status.declineReason}` : 'The team decided not to take this on.'}
                      </div>
                    )}
                    {isClosedHere && status.outcome === 'canceled' && (
                      <div className="text-xs mt-1" style={{ color: 'var(--color-danger-text)' }}>The team closed this work item.</div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>

          {(status.progress || status.expectedBy) && !closed && (
            <div className="rounded-lg border border-line p-4 space-y-3">
              {status.progress && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-ink-muted">
                    <span>Steps completed</span>
                    <span>{status.progress.completed} / {status.progress.total}</span>
                  </div>
                  <Progress value={(status.progress.completed / status.progress.total) * 100} />
                </div>
              )}
              {status.expectedBy && (
                <div className="flex items-center gap-2 text-sm text-ink">
                  <CalendarClock className="w-4 h-4 text-brand" />
                  Expected by <strong className="font-medium">{formatDate(status.expectedBy)}</strong>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <p className="text-xs text-ink-muted mt-6">Keep this link private: anyone who has it can see this page.</p>
    </div>
  );
}
