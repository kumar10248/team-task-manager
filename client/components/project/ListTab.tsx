'use client';
import Link from 'next/link';
import { Task, TaskStatus } from '@/lib/api';
import { formatMinutes, getTaskAssignees } from './projectShared';
import { CheckSquare, Plus, Clock, MessageSquare, Pencil, Trash2 } from 'lucide-react';

interface ListTabProps {
  filteredTasks: Task[];
  isFiltering: boolean;
  isLocked: boolean;
  myRole: 'admin' | 'member';
  currentUserId?: string;
  resetFiltersHref?: string;
  onResetFilters: () => void;
  onOpenComments: (task: Task) => void;
  onStatusChange: (taskId: string, status: TaskStatus) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}

export default function ListTab({
  filteredTasks,
  isFiltering,
  isLocked,
  myRole,
  currentUserId,
  resetFiltersHref,
  onResetFilters,
  onOpenComments,
  onStatusChange,
  onEdit,
  onDelete,
}: ListTabProps) {
  return (
    <div
      className="glass-panel tf-scroll-x"
      style={isLocked ? { filter: 'blur(5px)', opacity: 0.35, pointerEvents: 'none', userSelect: 'none' } : undefined}
    >
      <table style={{ width: '100%', minWidth: 920, borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            {['Task', 'Subtasks', 'Status', 'Priority', 'Assignee', 'Time Logged', 'Due Date', 'Discussion', ''].map((h, i) => (
              <th key={h || `actions-${i}`} style={{ padding: '16px 20px', textAlign: 'left', fontSize: 12, fontFamily: 'Outfit, sans-serif', fontWeight: 500, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filteredTasks.length === 0 ? (
            <tr>
              <td colSpan={9} style={{ padding: '60px', textAlign: 'center', fontSize: 14, fontFamily: 'Outfit, sans-serif', color: 'var(--text-muted)' }}>
                {isFiltering ? (
                  <span>
                    No tasks match your filters.{' '}
                    {resetFiltersHref ? (
                      <Link
                        href={resetFiltersHref}
                        onClick={() => onResetFilters()}
                        style={{ color: 'var(--accent-primary)', cursor: 'pointer', textDecoration: 'underline' }}
                      >
                        Clear filters
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={onResetFilters}
                        style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', cursor: 'pointer', textDecoration: 'underline' }}
                      >
                        Clear filters
                      </button>
                    )}
                  </span>
                ) : (
                  'No tasks yet. Create one to get started.'
                )}
              </td>
            </tr>
          ) : filteredTasks.map((t) => {
            const isOverdue = !!t.dueDate && t.status !== 'done' && t.status !== 'canceled' && new Date() > new Date(t.dueDate);
            const assignees = getTaskAssignees(t);
            const isAssignedToMe = currentUserId ? (assignees.length === 0 || assignees.some((u) => u._id === currentUserId)) : true;
            const canUpdateStatus = myRole === 'admin' || isAssignedToMe;
            return (
              <tr key={t._id} style={{ borderBottom: '1px solid rgba(255,255,255,0.02)', transition: 'background 0.2s' }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.02)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}>
                <td style={{ padding: '16px 20px', fontSize: 14, fontFamily: 'Outfit, sans-serif', fontWeight: 500, color: 'var(--text-primary)', maxWidth: 300 }}>
                  <span
                    onClick={() => onOpenComments(t)}
                    style={{ cursor: 'pointer', transition: 'color 0.2s' }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--accent-primary)')}
                    onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                    title="Click to view details & subtasks"
                  >
                    {t.title}
                  </span>
                </td>
                <td style={{ padding: '16px 20px' }}>
                  {t.checklist && t.checklist.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => onOpenComments(t)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        background: t.checklist.every((c) => c.completed) ? 'rgba(74, 222, 128, 0.1)' : 'rgba(255, 255, 255, 0.03)',
                        border: t.checklist.every((c) => c.completed) ? '1px solid rgba(74, 222, 128, 0.25)' : '1px solid rgba(255, 255, 255, 0.06)',
                        color: t.checklist.every((c) => c.completed) ? '#4ade80' : 'var(--text-secondary)',
                        padding: '4px 8px',
                        borderRadius: 8,
                        fontSize: 12,
                        fontFamily: 'Outfit, sans-serif',
                        cursor: 'pointer',
                      }}
                      title="View and check off subtasks"
                    >
                      <CheckSquare size={13} color={t.checklist.every((c) => c.completed) ? '#4ade80' : 'var(--accent-primary)'} />
                      <span>{t.checklist.filter((c) => c.completed).length}/{t.checklist.length}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenComments(t)}
                      style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 11, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                      title="Add subtask"
                    >
                      <Plus size={11} /> Add
                    </button>
                  )}
                </td>
                <td style={{ padding: '16px 20px' }}>
                  <select
                    value={t.status}
                    disabled={!canUpdateStatus}
                    onChange={(e) => onStatusChange(t._id, e.target.value as TaskStatus)}
                    style={{
                      fontSize: 12,
                      padding: '6px 12px',
                      width: 'auto',
                      background: 'rgba(255,255,255,0.03)',
                      cursor: canUpdateStatus ? 'pointer' : 'not-allowed',
                      opacity: canUpdateStatus ? 1 : 0.6,
                    }}
                    title={!canUpdateStatus ? 'Only the assignee or an admin can update task status' : ''}
                  >
                    <option value="backlog">Backlog</option>
                    <option value="todo">To Do</option>
                    <option value="in_progress">In Progress</option>
                    <option value="in_review">In Review</option>
                    <option value="done">Done</option>
                    <option value="canceled">Canceled</option>
                  </select>
                </td>
                <td style={{ padding: '16px 20px' }}><span className={`badge badge-${t.priority}`}>{t.priority}</span></td>
                <td style={{ padding: '16px 20px', fontSize: 13, color: 'var(--text-secondary)', fontFamily: 'Outfit, sans-serif' }}>
                  {(() => {
                    if (assignees.length === 0) return <span style={{ color: 'var(--text-muted)' }}>—</span>;
                    if (assignees.length === 1) return assignees[0].name;
                    return (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }} title={assignees.map((u) => u.name).join(', ')}>
                        <div style={{ display: 'flex', alignItems: 'center' }}>
                          {assignees.slice(0, 3).map((u, i) => (
                            <div
                              key={u._id || i}
                              style={{
                                width: 20, height: 20, borderRadius: '50%',
                                background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontSize: 9, color: '#fff', fontWeight: 600,
                                marginLeft: i > 0 ? -6 : 0,
                                border: '1.5px solid rgba(15, 23, 42, 0.9)',
                                overflow: 'hidden',
                              }}
                            >
                              {u.avatar ? (
                                <img src={u.avatar} alt={u.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                              ) : (
                                u.name?.[0]?.toUpperCase()
                              )}
                            </div>
                          ))}
                          {assignees.length > 3 && (
                            <div
                              style={{
                                width: 20, height: 20, borderRadius: '50%',
                                background: 'rgba(255, 255, 255, 0.1)',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontSize: 8, color: 'var(--text-secondary)', fontWeight: 600,
                                marginLeft: -6,
                                border: '1.5px solid rgba(15, 23, 42, 0.9)',
                              }}
                            >
                              +{assignees.length - 3}
                            </div>
                          )}
                        </div>
                        <span>{assignees.length} assigned</span>
                      </div>
                    );
                  })()}
                </td>
                <td style={{ padding: '16px 20px', fontSize: 12, fontFamily: 'Outfit, sans-serif' }}>
                  {((t.loggedMinutes && t.loggedMinutes > 0) || (t.estimatedHours && t.estimatedHours > 0)) ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#38bdf8', background: 'rgba(56, 189, 248, 0.08)', padding: '2px 8px', borderRadius: 6, border: '1px solid rgba(56, 189, 248, 0.2)' }}>
                      <Clock size={11} />
                      {formatMinutes(t.loggedMinutes || 0)}{t.estimatedHours ? ` / ${t.estimatedHours}h` : ''}
                    </span>
                  ) : (
                    <span style={{ color: 'var(--text-muted)' }}>—</span>
                  )}
                </td>
                <td style={{ padding: '16px 20px', fontSize: 13, fontFamily: 'Outfit, sans-serif', fontWeight: 500, color: isOverdue ? '#f87171' : 'var(--text-muted)' }}>
                  {t.dueDate ? new Date(t.dueDate).toLocaleDateString() : '—'}
                </td>
                <td style={{ padding: '16px 20px' }}>
                  <button onClick={() => onOpenComments(t)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px', borderRadius: 6, transition: 'all 0.2s' }}
                    onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-primary)'; e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'transparent'; }}>
                    <MessageSquare size={16} />
                    {t.comments?.length > 0 && <span style={{ fontSize: 12, fontFamily: 'Outfit, sans-serif' }}>{t.comments.length}</span>}
                  </button>
                </td>
                <td style={{ padding: '16px 20px' }}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {myRole === 'admin' && (
                      <>
                        <button onClick={() => onEdit(t)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', padding: 6, borderRadius: 6, transition: 'all 0.2s' }}
                          onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--accent-primary)'; e.currentTarget.style.background = 'rgba(129, 140, 248, 0.1)'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'transparent'; }}>
                          <Pencil size={16} />
                        </button>
                        <button onClick={() => onDelete(t)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', padding: 6, borderRadius: 6, transition: 'all 0.2s' }}
                          onMouseEnter={(e) => { e.currentTarget.style.color = '#f87171'; e.currentTarget.style.background = 'rgba(248, 113, 113, 0.1)'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'transparent'; }}>
                          <Trash2 size={16} />
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
