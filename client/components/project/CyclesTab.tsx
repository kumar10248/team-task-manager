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
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28, flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h3 style={{ fontFamily: 'Fraunces, serif', fontSize: 22, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
            <Zap size={22} color="#facc15" />
            Sprint Cycles
          </h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, fontFamily: 'Outfit, sans-serif', marginTop: 4 }}>
            Timeboxed sprint iterations to prioritize, track burndown velocity, and ship deliverables on schedule.
          </p>
        </div>
        {myRole === 'admin' && !isLocked && (
          <Button
            onClick={onCreateCycle}
            size="lg"
            className="gap-2 px-4 text-[13px] text-white hover:opacity-90"
            style={{ background: 'linear-gradient(135deg, #eab308, #ca8a04)' }}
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
            className="tf-card-pad gap-0 py-0 ring-0 backdrop-blur-xl"
            style={{
              marginBottom: 32,
              borderRadius: 16,
              background: 'radial-gradient(circle at top right, rgba(234, 179, 8, 0.08), rgba(255, 255, 255, 0.015))',
              border: '1px solid rgba(234, 179, 8, 0.35)',
              boxShadow: '0 12px 36px -12px rgba(234, 179, 8, 0.2)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 16 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                  <Badge
                    variant="outline"
                    className="h-auto gap-[5px]"
                    style={{
                      fontSize: 10,
                      fontFamily: 'Outfit, sans-serif',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.08em',
                      padding: '3px 9px',
                      borderRadius: 20,
                      background: 'rgba(234, 179, 8, 0.2)',
                      color: '#facc15',
                      border: '1px solid rgba(234, 179, 8, 0.4)',
                    }}
                  >
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#facc15', boxShadow: '0 0 8px #facc15' }} />
                    Current Active Sprint
                  </Badge>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif' }}>
                    {startDateStr} — {endDateStr}
                  </span>
                  <Badge
                    variant="outline"
                    className="h-auto"
                    style={{
                      fontSize: 11,
                      fontFamily: 'Outfit, sans-serif',
                      padding: '2px 8px',
                      borderRadius: 12,
                      background: daysRemaining >= 0 ? 'rgba(74, 222, 128, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                      color: daysRemaining >= 0 ? '#4ade80' : '#f87171',
                      border: `1px solid ${daysRemaining >= 0 ? 'rgba(74, 222, 128, 0.25)' : 'rgba(239, 68, 68, 0.25)'}`,
                      fontWeight: 500,
                    }}
                  >
                    {daysRemaining > 0 ? `${daysRemaining} days remaining` : daysRemaining === 0 ? 'Ends today' : `${Math.abs(daysRemaining)} days overdue`}
                  </Badge>
                </div>
                <h4 style={{ fontFamily: 'Fraunces, serif', fontSize: 22, color: 'var(--text-primary)', margin: '0 0 6px' }}>
                  {activeCycle.name}
                </h4>
                {activeCycle.description && (
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', fontFamily: 'Outfit, sans-serif', margin: 0, maxWidth: 680, lineHeight: 1.5 }}>
                    {activeCycle.description}
                  </p>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                {buildCycleTasksHref ? (
                  <Button
                    variant="outline"
                    className="px-3.5 text-xs"
                    render={<Link href={buildCycleTasksHref(activeCycle._id)} />}
                  >
                    View on Board <ArrowRight size={13} />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onViewCycleTasks(activeCycle._id)}
                    className="px-3.5 text-xs"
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
                      className="px-3 text-xs"
                    >
                      <Pencil size={13} /> Edit
                    </Button>
                    <Button
                      type="button"
                      onClick={() => onCompleteAndRollover(activeCycle)}
                      className="px-3.5 text-xs text-white hover:opacity-90"
                      style={{ background: 'linear-gradient(135deg, #10b981, #059669)' }}
                    >
                      <CheckCircle2 size={13} /> Complete & Rollover
                    </Button>
                  </>
                )}
              </div>
            </div>

            {/* Burndown & Progress Section */}
            <div style={{ marginTop: 20, paddingTop: 18, borderTop: '1px solid rgba(255, 255, 255, 0.06)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8, fontSize: 12, fontFamily: 'Outfit, sans-serif' }}>
                <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                  Sprint Progress: <strong style={{ color: 'var(--text-primary)' }}>{pct}%</strong>
                </span>
                <span style={{ color: 'var(--text-muted)' }}>
                  {completed} of {total} tasks completed
                </span>
              </div>

              <div style={{ height: 8, background: 'rgba(255, 255, 255, 0.05)', borderRadius: 4, overflow: 'hidden', display: 'flex' }}>
                <div style={{ width: `${pct}%`, background: 'linear-gradient(90deg, #4ade80, #10b981)', transition: 'width 0.4s ease' }} title={`Done: ${completed}`} />
                <div style={{ width: `${total > 0 ? (inProgress / total) * 100 : 0}%`, background: '#818cf8', transition: 'width 0.4s ease' }} title={`In Progress: ${inProgress}`} />
                <div style={{ width: `${total > 0 ? (todo / total) * 100 : 0}%`, background: 'rgba(255,255,255,0.1)', transition: 'width 0.4s ease' }} title={`To Do: ${todo}`} />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 14, marginTop: 12, fontSize: 12, fontFamily: 'Outfit, sans-serif', color: 'var(--text-secondary)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#4ade80' }} />
                  <strong>{completed}</strong> Completed
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#818cf8' }} />
                  <strong>{inProgress}</strong> In Progress
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'rgba(255,255,255,0.3)' }} />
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
          <div style={{ marginBottom: 36 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
              <h4 style={{ fontFamily: 'Fraunces, serif', fontSize: 18, color: 'var(--text-primary)', margin: 0 }}>
                Upcoming Sprints ({upcoming.length})
              </h4>
            </div>

            {upcoming.length === 0 ? (
              <Card
                className="block gap-0 border-border/80 bg-card/60 py-0 backdrop-blur-xl"
                style={{
                  padding: 24,
                  textAlign: 'center',
                  borderRadius: 12,
                  color: 'var(--text-muted)',
                  fontSize: 13,
                  fontFamily: 'Outfit, sans-serif',
                }}
              >
                No upcoming sprints planned.{' '}
                {myRole === 'admin' && (
                  <Button
                    type="button"
                    variant="link"
                    onClick={onCreateCycle}
                    className="h-auto p-0 text-[length:inherit] text-yellow-400 underline"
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
                      className="gap-0 border-border/80 bg-card/60 py-0 backdrop-blur-xl"
                      style={{
                        padding: 20,
                        borderRadius: 14,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        transition: 'all 0.2s',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                          <Badge
                            variant="outline"
                            className="h-auto"
                            style={{
                              fontSize: 10,
                              fontFamily: 'Outfit, sans-serif',
                              fontWeight: 600,
                              textTransform: 'uppercase',
                              padding: '2px 8px',
                              borderRadius: 10,
                              background: c.status === 'upcoming' ? 'rgba(56, 189, 248, 0.1)' : 'rgba(255, 255, 255, 0.05)',
                              color: c.status === 'upcoming' ? '#38bdf8' : 'var(--text-muted)',
                              border: `1px solid ${c.status === 'upcoming' ? 'rgba(56, 189, 248, 0.25)' : 'rgba(255, 255, 255, 0.1)'}`,
                            }}
                          >
                            {c.status}
                          </Badge>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif' }}>
                            {c.totalTasks || 0} tasks
                          </span>
                        </div>
                        <h5 style={{ fontFamily: 'Fraunces, serif', fontSize: 16, color: 'var(--text-primary)', margin: '0 0 6px' }}>
                          {c.name}
                        </h5>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif', margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 5 }}>
                          <Calendar size={12} /> {start} — {end}
                        </p>
                        {c.description && (
                          <p style={{ fontSize: 12, color: 'var(--text-secondary)', fontFamily: 'Outfit, sans-serif', margin: '0 0 14px', lineHeight: 1.4 }}>
                            {c.description}
                          </p>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, paddingTop: 12, borderTop: '1px solid rgba(255, 255, 255, 0.04)' }}>
                        {buildCycleTasksHref ? (
                          <Link
                            href={buildCycleTasksHref(c._id)}
                            style={{ textDecoration: 'none', color: 'var(--accent-primary)', fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                          >
                            View tasks <ArrowRight size={12} />
                          </Link>
                        ) : (
                          <Button
                            type="button"
                            variant="link"
                            size="xs"
                            onClick={() => onViewCycleTasks(c._id)}
                            className="h-auto px-0"
                            style={{ color: 'var(--accent-primary)' }}
                          >
                            View tasks <ArrowRight size={12} />
                          </Button>
                        )}
                        {myRole === 'admin' && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => onStartSprintNow(c._id)}
                              title="Start sprint now"
                              className="border-yellow-500/30 bg-yellow-500/15 text-[11px] font-semibold text-yellow-400 hover:bg-yellow-500/25 hover:text-yellow-300 dark:border-yellow-500/30 dark:bg-yellow-500/15 dark:hover:bg-yellow-500/25"
                            >
                              <Zap size={11} /> Start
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
                              className="text-muted-foreground hover:text-red-400"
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
          <div style={{ marginBottom: 36 }}>
            <h4 style={{ fontFamily: 'Fraunces, serif', fontSize: 18, color: 'var(--text-primary)', marginBottom: 16 }}>
              Past Completed Sprints ({completedCycles.length})
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {completedCycles.map((c) => {
                const start = new Date(c.startDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
                const end = new Date(c.endDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });
                const pct = c.progressPct || 0;
                return (
                  <Card
                    key={c._id}
                    className="gap-0 border-border/80 bg-card/60 py-0 backdrop-blur-xl"
                    style={{
                      padding: '14px 20px',
                      borderRadius: 12,
                      flexDirection: 'row',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 16,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <CheckCircle2 size={18} color="#4ade80" />
                      <div>
                        <span style={{ fontFamily: 'Outfit, sans-serif', fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>
                          {c.name}
                        </span>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif', marginTop: 2 }}>
                          {start} — {end} • {c.completedTasks || 0} of {c.totalTasks || 0} tasks done ({pct}%)
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                      <Progress
                        value={pct}
                        className="w-[100px] gap-0 [&_[data-slot=progress-indicator]]:bg-[#4ade80] [&_[data-slot=progress-track]]:h-1.5 [&_[data-slot=progress-track]]:bg-white/[0.06]"
                      />
                      {buildCycleTasksHref ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-xs"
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
                          className="text-xs"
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
                          className="text-muted-foreground hover:text-red-400"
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
          className="tf-card-pad block gap-0 border-border/80 bg-card/60 py-0 backdrop-blur-xl"
          style={{
            textAlign: 'center',
            borderRadius: 16,
            maxWidth: 500,
            margin: '32px auto',
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: 'rgba(234, 179, 8, 0.1)',
              border: '1px solid rgba(234, 179, 8, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
            }}
          >
            <Zap size={26} color="#facc15" />
          </div>
          <h4 style={{ fontFamily: 'Fraunces, serif', fontSize: 20, color: 'var(--text-primary)', margin: '0 0 8px' }}>
            No Sprint Cycles Yet
          </h4>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', fontFamily: 'Outfit, sans-serif', lineHeight: 1.5, margin: '0 0 20px' }}>
            Organize your team work into timeboxed sprint cycles (1 week, 2 weeks, or custom) to track deliverables, calculate team velocity, and prevent sprint creep.
          </p>
          {myRole === 'admin' && !isLocked && (
            <Button
              type="button"
              onClick={onCreateCycle}
              size="lg"
              className="gap-2 px-5 text-[13px] text-white hover:opacity-90"
              style={{ background: 'linear-gradient(135deg, #eab308, #ca8a04)' }}
            >
              <Plus size={15} /> Create First Sprint Cycle
            </Button>
          )}
        </Card>
      )}
    </div>
  );
}
