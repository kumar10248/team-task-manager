'use client';
import { useState, useMemo } from 'react';
import Link from 'next/link';
import { Task, Meeting, getPersonalizedMeetLink } from '@/lib/api';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import { PRIORITY_COLORS } from './projectShared';
import { ArrowLeft, ArrowRight, Video, Plus, Clock } from 'lucide-react';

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
  isLocked: boolean;
  myRole: 'admin' | 'member';
  currentUserName?: string;
  monthKey?: string;
  buildMonthHref?: (monthKey: string | null) => string;
  onCreateTask: (presetDate?: string) => void;
  onOpenComments: (task: Task) => void;
}

export default function CalendarTab({
  filteredTasks,
  projectMeetings,
  isLocked,
  myRole,
  currentUserName,
  monthKey,
  buildMonthHref,
  onCreateTask,
  onOpenComments,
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

  const tasksByDate = useMemo(() => {
    const map: Record<string, Task[]> = {};
    filteredTasks.forEach((t) => {
      if (t.dueDate) {
        const d = new Date(t.dueDate);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        if (!map[key]) map[key] = [];
        map[key].push(t);
      }
    });
    return map;
  }, [filteredTasks]);

  const meetingsByDate = useMemo(() => {
    const map: Record<string, Meeting[]> = {};
    projectMeetings.forEach((m) => {
      if (m.startTime) {
        const d = new Date(m.startTime);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        if (!map[key]) map[key] = [];
        map[key].push(m);
      }
    });
    return map;
  }, [projectMeetings]);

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
    <div
      className="glass-panel tf-card-pad"
      style={{
        overflow: 'hidden',
        ...(isLocked ? { filter: 'blur(5px)', opacity: 0.35, pointerEvents: 'none', userSelect: 'none' } : {}),
      }}
    >
      {/* Calendar Controls */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <h3 style={{ fontFamily: 'Fraunces, serif', fontSize: 'clamp(20px, 3.5vw, 26px)', fontWeight: 400, color: 'var(--text-primary)', margin: 0 }}>
            {MONTH_NAMES[calMonth]} {calYear}
          </h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 10, padding: 4 }}>
            {buildMonthHref ? (
              <>
                <Link
                  href={buildMonthHref(prevMonthKey)}
                  style={{ textDecoration: 'none', color: 'var(--text-primary)', padding: '6px 10px', borderRadius: 6, cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                  title="Previous Month"
                >
                  <ArrowLeft size={14} />
                </Link>
                <Link
                  href={buildMonthHref(null)}
                  style={{ textDecoration: 'none', background: 'rgba(255,255,255,0.05)', color: 'var(--text-primary)', fontSize: 12, fontFamily: 'Outfit, sans-serif', fontWeight: 500, padding: '4px 10px', borderRadius: 6, cursor: 'pointer' }}
                >
                  Today
                </Link>
                <Link
                  href={buildMonthHref(nextMonthKey)}
                  style={{ textDecoration: 'none', color: 'var(--text-primary)', padding: '6px 10px', borderRadius: 6, cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                  title="Next Month"
                >
                  <ArrowRight size={14} />
                </Link>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={prevMonth}
                  style={{ background: 'none', border: 'none', color: 'var(--text-primary)', padding: '6px 10px', borderRadius: 6, cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                  title="Previous Month"
                >
                  <ArrowLeft size={14} />
                </button>
                <button
                  type="button"
                  onClick={gotoToday}
                  style={{ background: 'rgba(255,255,255,0.05)', border: 'none', color: 'var(--text-primary)', fontSize: 12, fontFamily: 'Outfit, sans-serif', fontWeight: 500, padding: '4px 10px', borderRadius: 6, cursor: 'pointer' }}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={nextMonth}
                  style={{ background: 'none', border: 'none', color: 'var(--text-primary)', padding: '6px 10px', borderRadius: 6, cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                  title="Next Month"
                >
                  <ArrowRight size={14} />
                </button>
              </>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 12, fontFamily: 'Outfit, sans-serif', color: 'var(--text-secondary)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent-primary)' }} />
              Tasks Due
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Video size={12} color="#38bdf8" />
              Video Syncs
            </span>
          </div>

          {myRole === 'admin' && !isLocked && (
            <button
              className="btn-primary"
              onClick={() => onCreateTask()}
              style={{ padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}
            >
              <Plus size={14} /> Add Task
            </button>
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
                  fontFamily: 'Outfit, sans-serif',
                  fontWeight: 600,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: 'var(--text-secondary)',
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

              return (
                <div
                  key={`${cell.dateKey}-${idx}`}
                  style={{
                    minHeight: 120,
                    background: cell.isCurrentMonth
                      ? (cell.isToday ? 'rgba(129, 140, 248, 0.04)' : 'rgba(255, 255, 255, 0.015)')
                      : 'rgba(255, 255, 255, 0.005)',
                    border: cell.isToday
                      ? '1px solid var(--accent-primary)'
                      : '1px solid rgba(255, 255, 255, 0.04)',
                    borderRadius: 12,
                    padding: 8,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    opacity: cell.isCurrentMonth ? 1 : 0.45,
                    transition: 'all 0.2s',
                    position: 'relative',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = cell.isToday ? 'var(--accent-primary)' : 'rgba(255,255,255,0.12)';
                    const addBtn = e.currentTarget.querySelector('.cal-quick-add') as HTMLElement | null;
                    if (addBtn) addBtn.style.opacity = '1';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = cell.isToday ? 'var(--accent-primary)' : 'rgba(255,255,255,0.04)';
                    const addBtn = e.currentTarget.querySelector('.cal-quick-add') as HTMLElement | null;
                    if (addBtn) addBtn.style.opacity = '0';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                    <span
                      style={{
                        fontSize: 12,
                        fontFamily: 'Outfit, sans-serif',
                        fontWeight: cell.isToday ? 700 : 500,
                        color: cell.isToday ? 'var(--accent-primary)' : (cell.isCurrentMonth ? 'var(--text-primary)' : 'var(--text-muted)'),
                        width: 22,
                        height: 22,
                        borderRadius: '50%',
                        background: cell.isToday ? 'rgba(129, 140, 248, 0.2)' : 'transparent',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {cell.dayNumber}
                    </span>

                    {myRole === 'admin' && !isLocked && (
                      <button
                        type="button"
                        className="cal-quick-add"
                        onClick={() => onCreateTask(cell.dateKey)}
                        title={`Add task due on ${cell.dateKey}`}
                        style={{
                          background: 'rgba(255,255,255,0.06)',
                          border: 'none',
                          color: 'var(--text-secondary)',
                          cursor: 'pointer',
                          width: 18,
                          height: 18,
                          borderRadius: 4,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          opacity: 0,
                          transition: 'opacity 0.15s',
                          padding: 0,
                        }}
                      >
                        <Plus size={11} />
                      </button>
                    )}
                  </div>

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
                        gap: 5,
                        padding: '3px 6px',
                        borderRadius: 6,
                        background: 'rgba(56, 189, 248, 0.12)',
                        border: '1px solid rgba(56, 189, 248, 0.25)',
                        fontSize: 11,
                        fontFamily: 'Outfit, sans-serif',
                        color: '#38bdf8',
                        cursor: 'pointer',
                        overflow: 'hidden',
                        whiteSpace: 'nowrap',
                        textOverflow: 'ellipsis',
                      }}
                      title={`Meeting: ${m.title} (${new Date(m.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}) - Click to Join`}
                    >
                      <Video size={11} style={{ flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', flex: 1 }}>{m.title}</span>
                      <span style={{ fontSize: 9, opacity: 0.8, flexShrink: 0 }}>
                        {new Date(m.startTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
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
                          gap: 5,
                          padding: '3px 6px',
                          borderRadius: 6,
                          background: isDone ? 'rgba(74, 222, 128, 0.08)' : 'rgba(255, 255, 255, 0.03)',
                          border: isDone ? '1px solid rgba(74, 222, 128, 0.2)' : '1px solid rgba(255, 255, 255, 0.06)',
                          fontSize: 11,
                          fontFamily: 'Outfit, sans-serif',
                          color: isDone ? '#4ade80' : 'var(--text-primary)',
                          cursor: 'pointer',
                          overflow: 'hidden',
                          whiteSpace: 'nowrap',
                          textOverflow: 'ellipsis',
                          transition: 'all 0.15s',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.borderColor = pColor;
                          e.currentTarget.style.background = 'rgba(255,255,255,0.06)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.borderColor = isDone ? 'rgba(74, 222, 128, 0.2)' : 'rgba(255, 255, 255, 0.06)';
                          e.currentTarget.style.background = isDone ? 'rgba(74, 222, 128, 0.08)' : 'rgba(255, 255, 255, 0.03)';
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
                            opacity: isDone ? 0.75 : 1,
                          }}
                        >
                          {t.title}
                        </span>
                        {((t.loggedMinutes && t.loggedMinutes > 0) || (t.estimatedHours && t.estimatedHours > 0)) && (
                          <Clock size={10} color="#38bdf8" style={{ flexShrink: 0 }} />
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
    </div>
  );
}
