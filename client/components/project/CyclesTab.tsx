'use client';
import Link from 'next/link';
import { Cycle } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Plus, ArrowRight, Pencil, CheckCircle2, Calendar, Zap, Trash2 } from 'lucide-react';

interface CyclesTabProps {
  cycles: Cycle[];
  myRole: 'admin' | 'member';
  isLocked: boolean;
  nowMs: number;
  buildCycleTasksHref?: (cycleId: string) => string;
  onCreateCycle: () => void;
  onEditCycle: (cycle: Cycle) => void;
  onStartSprintNow: (cycleId: string) => void;
  onCompleteAndRollover: (cycle: Cycle) => void;
  onDeleteCycle: (cycle: Cycle) => void;
  onViewCycleTasks: (cycleId: string) => void;
}

export default function CyclesTab({
  cycles,
  myRole,
  isLocked,
  nowMs,
  buildCycleTasksHref,
  onCreateCycle,
  onEditCycle,
  onStartSprintNow,
  onCompleteAndRollover,
  onDeleteCycle,
  onViewCycleTasks,
}: CyclesTabProps) {
  return (
    <div style={{ maxWidth: 1100, ...(isLocked ? { filter: 'blur(5px)', opacity: 0.35, pointerEvents: 'none', userSelect: 'none' } : {}) }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h3 style={{ fontSize: 20, fontWeight: 600, color: 'var(--color-text)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Zap size={18} color="var(--color-primary)" />
            Sprint Cycles
          </h3>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 14, marginTop: 4 }}>
            Timeboxed sprint iterations to prioritize, track burndown velocity, and ship deliverables on schedule.
          </p>
        </div>
        {myRole === 'admin' && !isLocked && (
          <Button
            onClick={onCreateCycle}
            className="gap-2"
          >
            <Plus size={16} /> New Sprint Cycle
          </Button>
        )}
      </div>

      {/* Active Sprint Hero Card */}
      {(() => {
        const activeCycle = cycles.find((c) => c.status === 'current');
        if (!activeCycle) return null;
        const total = activeCycle.totalTasks || 0;
        const completed = activeCycle.completedTasks || 0;
        const inProgress = activeCycle.inProgressTasks || 0;
        const todo = activeCycle.todoTasks || 0;
        const pct = activeCycle.progressPct || 0;

        const startDateStr = new Date(activeCycle.startDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });
        const endDateStr = new Date(activeCycle.endDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });
        const daysRemaining = Math.ceil((new Date(activeCycle.endDate).getTime() - nowMs) / (1000 * 60 * 60 * 24));

        return (
          <Card
            className="tf-card-pad gap-0 py-0 ring-0"
            style={{
              marginBottom: 32,
              borderRadius: 12,
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 16 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                  <Badge variant="default" className="h-auto gap-1.5">
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--color-primary)' }} />
                    Current Active Sprint
                  </Badge>
                  <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                    {startDateStr} — {endDateStr}
                  </span>
                  <Badge variant={daysRemaining >= 0 ? 'neutral' : 'danger'} className="h-auto">
                    {daysRemaining > 0 ? `${daysRemaining} days remaining` : daysRemaining === 0 ? 'Ends today' : `${Math.abs(daysRemaining)} days overdue`}
                  </Badge>
                </div>
                <h4 style={{ fontSize: 20, fontWeight: 600, color: 'var(--color-text)', margin: '0 0 4px' }}>
                  {activeCycle.name}
                </h4>
                {activeCycle.description && (
                  <p style={{ fontSize: 14, color: 'var(--color-text-muted)', margin: 0, maxWidth: 680, lineHeight: 1.5 }}>
                    {activeCycle.description}
                  </p>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {buildCycleTasksHref ? (
                  <Button
                    variant="outline"
                    render={<Link href={buildCycleTasksHref(activeCycle._id)} />}
                  >
                    View on Board <ArrowRight size={13} />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onViewCycleTasks(activeCycle._id)}
                  >
                    View on Board <ArrowRight size={13} />
                  </Button>
                )}
                {myRole === 'admin' && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => onEditCycle(activeCycle)}
                    >
                      <Pencil size={13} /> Edit
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => onCompleteAndRollover(activeCycle)}
                    >
                      <CheckCircle2 size={14} color="var(--color-success)" /> Complete & Rollover
                    </Button>
                  </>
                )}
              </div>
            </div>

            {/* Burndown & Progress Section */}
            <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--color-border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8, fontSize: 12 }}>
                <span style={{ color: 'var(--color-text-muted)', fontWeight: 500 }}>
                  Sprint Progress: <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>{pct}%</strong>
                </span>
                <span style={{ color: 'var(--color-text-muted)' }}>
                  {completed} of {total} tasks completed
                </span>
              </div>

              <div style={{ height: 8, background: 'var(--color-neutral-soft)', borderRadius: 999, overflow: 'hidden', display: 'flex' }}>
                <div style={{ width: `${pct}%`, background: 'var(--color-success)', transition: 'width 0.4s ease' }} title={`Done: ${completed}`} />
                <div style={{ width: `${total > 0 ? (inProgress / total) * 100 : 0}%`, background: 'var(--color-primary)', transition: 'width 0.4s ease' }} title={`In Progress: ${inProgress}`} />
                <div style={{ width: `${total > 0 ? (todo / total) * 100 : 0}%`, background: '#CBD5E1', transition: 'width 0.4s ease' }} title={`To Do: ${todo}`} />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 16, marginTop: 12, fontSize: 12, color: 'var(--color-text-muted)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--color-success)' }} />
                  <strong>{completed}</strong> Completed
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--color-primary)' }} />
                  <strong>{inProgress}</strong> In Progress
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#CBD5E1' }} />
                  <strong>{todo}</strong> To Do
                </span>
              </div>
            </div>
          </Card>
        );
      })()}

      {/* Upcoming Cycles Section */}
      {(() => {
        const upcoming = cycles.filter((c) => c.status === 'upcoming' || c.status === 'draft');
        return (
          <div style={{ marginBottom: 32 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
              <h4 style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', margin: 0 }}>
                Upcoming Sprints ({upcoming.length})
              </h4>
            </div>

            {upcoming.length === 0 ? (
              <Card
                className="block gap-0 py-0"
                style={{
                  padding: 24,
                  textAlign: 'center',
                  borderRadius: 12,
                  color: 'var(--color-text-muted)',
                  fontSize: 14,
                }}
              >
                No upcoming sprints planned.{' '}
                {myRole === 'admin' && (
                  <Button
                    type="button"
                    variant="link"
                    onClick={onCreateCycle}
                    className="h-auto p-0 text-[length:inherit]"
                  >
                    Plan next sprint
                  </Button>
                )}
              </Card>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: 16 }}>
                {upcoming.map((c) => {
                  const start = new Date(c.startDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
                  const end = new Date(c.endDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });
                  return (
                    <Card
                      key={c._id}
                      className="gap-0 py-0"
                      style={{
                        padding: 16,
                        borderRadius: 12,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        transition: 'all 0.2s',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                          <Badge variant="neutral" className="h-auto capitalize">
                            {c.status}
                          </Badge>
                          <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                            {c.totalTasks || 0} tasks
                          </span>
                        </div>
                        <h5 style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', margin: '0 0 4px' }}>
                          {c.name}
                        </h5>
                        <p style={{ fontSize: 12, color: 'var(--color-text-muted)', margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 4 }}>
                          <Calendar size={12} /> {start} — {end}
                        </p>
                        {c.description && (
                          <p style={{ fontSize: 14, color: 'var(--color-text-muted)', margin: '0 0 12px', lineHeight: 1.5 }}>
                            {c.description}
                          </p>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, paddingTop: 12, borderTop: '1px solid var(--color-border)' }}>
                        {buildCycleTasksHref ? (
                          <Link
                            href={buildCycleTasksHref(c._id)}
                            style={{ textDecoration: 'none', color: 'var(--color-primary)', fontSize: 12, fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                          >
                            View tasks <ArrowRight size={12} />
                          </Link>
                        ) : (
                          <Button
                            type="button"
                            variant="link"
                            size="xs"
                            onClick={() => onViewCycleTasks(c._id)}
                            className="h-auto px-0 text-xs text-brand"
                          >
                            View tasks <ArrowRight size={12} />
                          </Button>
                        )}
                        {myRole === 'admin' && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => onStartSprintNow(c._id)}
                              title="Start sprint now"
                              className="text-xs"
                            >
                              <Zap size={12} /> Start
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => onEditCycle(c)}
                              className="text-muted-foreground hover:text-foreground"
                              title="Edit sprint"
                            >
                              <Pencil size={13} />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => onDeleteCycle(c)}
                              className="text-muted-foreground hover:bg-danger-soft hover:text-danger"
                              title="Delete sprint"
                            >
                              <Trash2 size={13} />
                            </Button>
                          </div>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* Completed Sprints Section */}
      {(() => {
        const completedCycles = cycles.filter((c) => c.status === 'completed');
        if (completedCycles.length === 0) return null;
        return (
          <div style={{ marginBottom: 32 }}>
            <h4 style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', marginBottom: 16 }}>
              Past Completed Sprints ({completedCycles.length})
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {completedCycles.map((c) => {
                const start = new Date(c.startDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
                const end = new Date(c.endDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });
                const pct = c.progressPct || 0;
                return (
                  <Card
                    key={c._id}
                    className="gap-0 py-0"
                    style={{
                      padding: '12px 16px',
                      borderRadius: 12,
                      flexDirection: 'row',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 16,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <CheckCircle2 size={18} color="var(--color-success)" />
                      <div>
                        <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>
                          {c.name}
                        </span>
                        <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 2 }}>
                          {start} — {end} • {c.completedTasks || 0} of {c.totalTasks || 0} tasks done ({pct}%)
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                      <Progress
                        value={pct}
                        className="w-[7.1429rem] gap-0 [&_[data-slot=progress-indicator]]:bg-success [&_[data-slot=progress-track]]:h-1.5 [&_[data-slot=progress-track]]:bg-[var(--color-neutral-soft)]"
                      />
                      {buildCycleTasksHref ? (
                        <Button
                          variant="outline"
                          size="sm"
                          render={<Link href={buildCycleTasksHref(c._id)} />}
                        >
                          View tasks
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onViewCycleTasks(c._id)}
                        >
                          View tasks
                        </Button>
                      )}
                      {myRole === 'admin' && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => onDeleteCycle(c)}
                          className="text-muted-foreground hover:bg-danger-soft hover:text-danger"
                          title="Delete cycle"
                        >
                          <Trash2 size={13} />
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* No cycles at all empty state */}
      {cycles.length === 0 && (
        <Card
          className="tf-card-pad block gap-0 py-0"
          style={{
            textAlign: 'center',
            borderRadius: 12,
            maxWidth: 500,
            margin: '32px auto',
          }}
        >
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 12,
              background: 'var(--color-primary-soft)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
            }}
          >
            <Zap size={24} color="var(--color-primary)" />
          </div>
          <h4 style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', margin: '0 0 8px' }}>
            No Sprint Cycles Yet
          </h4>
          <p style={{ fontSize: 14, color: 'var(--color-text-muted)', lineHeight: 1.5, margin: '0 0 24px' }}>
            Organize your team work into timeboxed sprint cycles (1 week, 2 weeks, or custom) to track deliverables, calculate team velocity, and prevent sprint creep.
          </p>
          {myRole === 'admin' && !isLocked && (
            <Button
              type="button"
              variant="outline"
              onClick={onCreateCycle}
              className="gap-2"
            >
              <Plus size={15} /> Create First Sprint Cycle
            </Button>
          )}
        </Card>
      )}
    </div>
  );
}
