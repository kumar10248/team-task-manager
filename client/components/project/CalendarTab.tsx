'use client';
import { useState, useMemo } from 'react';
import Link from 'next/link';
import { Cycle, Meeting, Module, Task, getPersonalizedMeetLink } from '@/lib/api';
import { buildCalendarDayBuckets } from '@/lib/calendarItems';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import { PRIORITY_COLORS } from './projectShared';
import { ArrowLeft, ArrowRight, Video, Plus, Clock, Zap, Package } from 'lucide-react';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function formatMonthParam(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

function parseMonthParam(monthKey?: string): { year: number; month: number } | null {
  if (!monthKey) return null;
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11 || year < 1970 || year > 2100) return null;
  return { year, month: monthIdx };
}

interface CalendarTabProps {
  filteredTasks: Task[];
  projectMeetings: Meeting[];
  cycles?: Cycle[];
  modules?: Module[];
  cycleFilter?: string;
  moduleFilter?: string;
  isLocked: boolean;
  myRole: 'admin' | 'member';
  currentUserName?: string;
  monthKey?: string;
  buildMonthHref?: (monthKey: string | null) => string;
  onCreateTask: (presetDate?: string) => void;
  onOpenComments: (task: Task) => void;
  onOpenCycle?: (cycle: Cycle) => void;
  onOpenModule?: (mod: Module) => void;
}

export default function CalendarTab({
  filteredTasks,
  projectMeetings,
  cycles = [],
  modules = [],
  cycleFilter,
  moduleFilter,
  isLocked,
  myRole,
  currentUserName,
  monthKey,
  buildMonthHref,
  onCreateTask,
  onOpenComments,
  onOpenCycle,
  onOpenModule,
}: CalendarTabProps) {
  const [localYm, setLocalYm] = useState<{ year: number; month: number }>(() => {
    const parsed = parseMonthParam(monthKey);
    if (parsed) return parsed;
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const parsedPropYm = parseMonthParam(monthKey);
  const calYear = parsedPropYm ? parsedPropYm.year : localYm.year;
  const calMonth = parsedPropYm ? parsedPropYm.month : localYm.month;

  const prevYear = calMonth === 0 ? calYear - 1 : calYear;
  const prevMonthIdx = calMonth === 0 ? 11 : calMonth - 1;
  const nextYear = calMonth === 11 ? calYear + 1 : calYear;
  const nextMonthIdx = calMonth === 11 ? 0 : calMonth + 1;

  const prevMonthKey = formatMonthParam(prevYear, prevMonthIdx);
  const nextMonthKey = formatMonthParam(nextYear, nextMonthIdx);
  const currentMonthKey = formatMonthParam(calYear, calMonth);

  const prevMonth = () => setLocalYm({ year: prevYear, month: prevMonthIdx });
  const nextMonth = () => setLocalYm({ year: nextYear, month: nextMonthIdx });
  const gotoToday = () => {
    const now = new Date();
    setLocalYm({ year: now.getFullYear(), month: now.getMonth() });
  };

  const {
    tasksByDate,
    meetingsByDate,
    cycleMilestonesByDate,
    moduleMilestonesByDate,
    cycleRanges,
  } = useMemo(
    () =>
      buildCalendarDayBuckets({
        tasks: filteredTasks,
        meetings: projectMeetings,
        cycles,
        modules,
        cycleFilter,
        moduleFilter,
      }),
    [filteredTasks, projectMeetings, cycles, modules, cycleFilter, moduleFilter],
  );

  const calendarCells = useMemo(() => {
    const cells: Array<{
      dayNumber: number;
      dateKey: string;
      isCurrentMonth: boolean;
      isToday: boolean;
    }> = [];

    const firstDayOfWeek = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(calYear, calMonth, 0).getDate();

    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const prevM = calMonth === 0 ? 11 : calMonth - 1;
      const prevY = calMonth === 0 ? calYear - 1 : calYear;
      const key = `${prevY}-${String(prevM + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({
        dayNumber: d,
        dateKey: key,
        isCurrentMonth: false,
        isToday: key === todayKey,
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({
        dayNumber: d,
        dateKey: key,
        isCurrentMonth: true,
        isToday: key === todayKey,
      });
    }

    const totalSlots = cells.length % 7 === 0 ? cells.length : cells.length + (7 - (cells.length % 7));
    const finalSlots = totalSlots < 35 ? 35 : totalSlots;
    const needed = finalSlots - cells.length;

    for (let d = 1; d <= needed; d++) {
      const nextM = calMonth === 11 ? 0 : calMonth + 1;
      const nextY = calMonth === 11 ? calYear + 1 : calYear;
      const key = `${nextY}-${String(nextM + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({
        dayNumber: d,
        dateKey: key,
        isCurrentMonth: false,
        isToday: key === todayKey,
      });
    }

    return cells;
  }, [calYear, calMonth]);

  return (
    <Card
      className="tf-card-pad block gap-0 py-0"
      style={{
        overflow: 'hidden',
        ...(isLocked ? { filter: 'blur(5px)', opacity: 0.35, pointerEvents: 'none', userSelect: 'none' } : {}),
      }}
    >
      {/* Calendar Controls */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <h3 style={{ fontSize: 20, fontWeight: 600, color: 'var(--color-text)', margin: 0 }}>
            {MONTH_NAMES[calMonth]} {calYear}
          </h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 4 }}>
            {buildMonthHref ? (
              <>
                <Link
                  href={buildMonthHref(prevMonthKey)}
                  style={{ textDecoration: 'none', color: 'var(--color-text)', padding: '8px', borderRadius: 8, cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                  title="Previous Month"
                >
                  <ArrowLeft size={14} />
                </Link>
                <Link
                  href={buildMonthHref(null)}
                  style={{ textDecoration: 'none', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 12, fontWeight: 500, padding: '4px 12px', borderRadius: 8, cursor: 'pointer' }}
                >
                  Today
                </Link>
                <Link
                  href={buildMonthHref(nextMonthKey)}
                  style={{ textDecoration: 'none', color: 'var(--color-text)', padding: '8px', borderRadius: 8, cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                  title="Next Month"
                >
                  <ArrowRight size={14} />
                </Link>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={prevMonth}
                  className="text-foreground"
                  title="Previous Month"
                >
                  <ArrowLeft size={14} />
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={gotoToday}
                  className="text-foreground"
                >
                  Today
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={nextMonth}
                  className="text-foreground"
                  title="Next Month"
                >
                  <ArrowRight size={14} />
                </Button>
              </>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 12, color: 'var(--color-text-muted)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#94A3B8' }} />
              Tasks Due
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Video size={12} color="var(--color-primary)" />
              Meetings
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Zap size={12} color="var(--color-warning)" />
              Cycles
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Package size={12} color="var(--color-accent)" />
              Modules
            </span>
          </div>

          {myRole === 'admin' && !isLocked && (
            <Button
              onClick={() => onCreateTask()}
            >
              <Plus size={14} /> Add Task
            </Button>
          )}
        </div>
      </div>

      {/* Scrollable Calendar Grid on smaller screens */}
      <SmoothFilterContainer filterKey={currentMonthKey}>
        <div className="tf-scroll-x">
        <div style={{ minWidth: 720 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 8, marginBottom: 8 }}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
              <div
                key={day}
                style={{
                  textAlign: 'center',
                  padding: '8px 0',
                  fontSize: 12,
                  fontWeight: 500,
                  color: 'var(--color-text-muted)',
                }}
              >
                {day}
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 8 }}>
            {calendarCells.map((cell, idx) => {
              const dayTasks = tasksByDate[cell.dateKey] || [];
              const dayMeetings = meetingsByDate[cell.dateKey] || [];
              const dayCycles = cycleMilestonesByDate[cell.dateKey] || [];
              const dayModules = moduleMilestonesByDate[cell.dateKey] || [];
              const spanningCycle = cycleRanges.find(
                (r) => cell.dateKey >= r.startKey && cell.dateKey <= r.endKey,
              );

              return (
                <div
                  key={`${cell.dateKey}-${idx}`}
                  style={{
                    minHeight: 120,
                    background: cell.isCurrentMonth
                      ? (cell.isToday ? 'var(--color-primary-soft)' : 'var(--color-surface)')
                      : 'var(--color-bg)',
                    border: cell.isToday
                      ? '1px solid var(--color-primary)'
                      : '1px solid var(--color-border)',
                    borderTop: spanningCycle && !cell.isToday
                      ? `2px solid ${
                          spanningCycle.cycle.status === 'current'
                            ? 'var(--color-primary)'
                            : spanningCycle.cycle.status === 'completed'
                            ? 'var(--color-success)'
                            : 'var(--color-warning)'
                        }`
                      : undefined,
                    borderRadius: 8,
                    padding: 8,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    opacity: cell.isCurrentMonth ? 1 : 0.6,
                    transition: 'border-color 0.15s',
                    position: 'relative',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = cell.isToday ? 'var(--color-primary)' : 'var(--color-border-strong)';
                    const addBtn = e.currentTarget.querySelector('.cal-quick-add') as HTMLElement | null;
                    if (addBtn) addBtn.style.opacity = '1';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = cell.isToday ? 'var(--color-primary)' : 'var(--color-border)';
                    const addBtn = e.currentTarget.querySelector('.cal-quick-add') as HTMLElement | null;
                    if (addBtn) addBtn.style.opacity = '0';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: cell.isToday ? 600 : 500,
                        color: cell.isToday ? 'var(--color-primary)' : (cell.isCurrentMonth ? 'var(--color-text)' : 'var(--color-text-muted)'),
                        width: 24,
                        height: 24,
                        borderRadius: '50%',
                        background: 'transparent',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {cell.dayNumber}
                    </span>

                    {myRole === 'admin' && !isLocked && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        className="cal-quick-add size-5 rounded bg-[var(--color-neutral-soft)] text-muted-foreground hover:text-brand"
                        onClick={() => onCreateTask(cell.dateKey)}
                        title={`Add task due on ${cell.dateKey}`}
                        style={{
                          opacity: 0,
                          transition: 'opacity 0.15s',
                        }}
                      >
                        <Plus size={12} />
                      </Button>
                    )}
                  </div>

                  {dayCycles.map(({ cycle, kind }) => (
                    <div
                      key={`cycle-${cycle._id}-${kind}`}
                      onClick={() => onOpenCycle?.(cycle)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: 'var(--color-warning-bg)',
                        fontSize: 12,
                        fontWeight: 500,
                        color: 'var(--color-warning-text)',
                        cursor: onOpenCycle ? 'pointer' : 'default',
                        overflow: 'hidden',
                        whiteSpace: 'nowrap',
                        textOverflow: 'ellipsis',
                      }}
                      title={`Cycle (${cycle.status}): ${cycle.name} — ${kind === 'start' ? 'Starts' : kind === 'end' ? 'Ends' : 'Sprint Day'}`}
                    >
                      <Zap size={12} style={{ flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', flex: 1 }}>
                        {kind === 'start' ? `Start: ${cycle.name}` : kind === 'end' ? `End: ${cycle.name}` : cycle.name}
                      </span>
                    </div>
                  ))}

                  {dayModules.map(({ module: mod, kind }) => (
                    <div
                      key={`module-${mod._id}-${kind}`}
                      onClick={() => onOpenModule?.(mod)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: 'rgba(14, 165, 164, 0.14)',
                        fontSize: 12,
                        fontWeight: 500,
                        color: 'var(--color-accent)',
                        cursor: onOpenModule ? 'pointer' : 'default',
                        overflow: 'hidden',
                        whiteSpace: 'nowrap',
                        textOverflow: 'ellipsis',
                      }}
                      title={`Module (${mod.status.replace('_', ' ')}): ${mod.name} — ${kind === 'start' ? 'Start date' : kind === 'target' ? 'Target date' : 'Milestone date'}`}
                    >
                      <Package size={12} style={{ flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', flex: 1 }}>
                        {kind === 'start' ? `Mod Start: ${mod.name}` : kind === 'target' ? `Target: ${mod.name}` : mod.name}
                      </span>
                    </div>
                  ))}

                  {dayMeetings.map((m) => (
                    <div
                      key={m._id}
                      onClick={() => {
                        if (m.meetLink) {
                          const pLink = currentUserName ? getPersonalizedMeetLink(m.meetLink, currentUserName) : m.meetLink;
                          window.open(pLink, '_blank');
                        }
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: 'var(--color-primary-soft)',
                        fontSize: 12,
                        fontWeight: 500,
                        color: 'var(--color-primary)',
                        cursor: 'pointer',
                        overflow: 'hidden',
                        whiteSpace: 'nowrap',
                        textOverflow: 'ellipsis',
                      }}
                      title={`Meeting: ${m.title} (${new Date(m.startTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}) - Click to Join`}
                    >
                      <Video size={12} style={{ flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', flex: 1 }}>{m.title}</span>
                      <span style={{ fontSize: 12, flexShrink: 0 }}>
                        {new Date(m.startTime).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
                      </span>
                    </div>
                  ))}

                  {dayTasks.map((t) => {
                    const pColor = PRIORITY_COLORS[t.priority] || 'var(--accent-primary)';
                    const isDone = t.status === 'done';
                    return (
                      <div
                        key={t._id}
                        onClick={() => onOpenComments(t)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: isDone ? 'var(--color-success-bg)' : 'var(--color-neutral-soft)',
                          border: '1px solid transparent',
                          fontSize: 12,
                          color: isDone ? 'var(--color-success-text)' : 'var(--color-text)',
                          cursor: 'pointer',
                          overflow: 'hidden',
                          whiteSpace: 'nowrap',
                          textOverflow: 'ellipsis',
                          transition: 'border-color 0.15s',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.borderColor = pColor;
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.borderColor = 'transparent';
                        }}
                        title={`${t.title} [${t.status}] - Click to view details & log time`}
                      >
                        <span
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: '50%',
                            background: pColor,
                            flexShrink: 0,
                          }}
                        />
                        <span
                          style={{
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            flex: 1,
                            textDecoration: isDone ? 'line-through' : 'none',
                            opacity: 1,
                          }}
                        >
                          {t.title}
                        </span>
                        {((t.loggedMinutes && t.loggedMinutes > 0) || (t.estimatedHours && t.estimatedHours > 0)) && (
                          <Clock size={12} color="var(--color-text-muted)" style={{ flexShrink: 0 }} />
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
        </div>
      </SmoothFilterContainer>
    </Card>
  );
}
