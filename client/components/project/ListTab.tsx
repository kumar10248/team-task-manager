'use client';
import Link from 'next/link';
import { Task, TaskStatus } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarImage, AvatarFallback, AvatarGroupCount } from '@/components/ui/avatar';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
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
    <Card
      className="tf-scroll-x gap-0 border-border/80 bg-card/60 py-0 backdrop-blur-xl"
      style={isLocked ? { filter: 'blur(5px)', opacity: 0.35, pointerEvents: 'none', userSelect: 'none' } : undefined}
    >
      <Table style={{ width: '100%', minWidth: 920, borderCollapse: 'collapse' }}>
        <TableHeader>
          <TableRow className="hover:bg-transparent" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            {['Task', 'Subtasks', 'Status', 'Priority', 'Assignee', 'Time Logged', 'Due Date', 'Discussion', ''].map((h, i) => (
              <TableHead key={h || `actions-${i}`} style={{ padding: '16px 20px', textAlign: 'left', fontSize: 12, fontFamily: 'Outfit, sans-serif', fontWeight: 500, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-secondary)', height: 'auto' }}>{h}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {filteredTasks.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={9} className="whitespace-normal" style={{ padding: '60px', textAlign: 'center', fontSize: 14, fontFamily: 'Outfit, sans-serif', color: 'var(--text-muted)' }}>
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
                      <Button
                        type="button"
                        variant="link"
                        onClick={onResetFilters}
                        className="h-auto p-0 text-sm underline"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        Clear filters
                      </Button>
                    )}
                  </span>
                ) : (
                  'No tasks yet. Create one to get started.'
                )}
              </TableCell>
            </TableRow>
          ) : filteredTasks.map((t) => {
            const isOverdue = !!t.dueDate && t.status !== 'done' && t.status !== 'canceled' && new Date() > new Date(t.dueDate);
            const assignees = getTaskAssignees(t);
            const isAssignedToMe = currentUserId ? (assignees.length === 0 || assignees.some((u) => u._id === currentUserId)) : true;
            const canUpdateStatus = myRole === 'admin' || isAssignedToMe;
            return (
              <TableRow key={t._id} className="hover:bg-white/[0.02]" style={{ borderBottom: '1px solid rgba(255,255,255,0.02)', transition: 'background 0.2s' }}>
                <TableCell className="whitespace-normal" style={{ padding: '16px 20px', fontSize: 14, fontFamily: 'Outfit, sans-serif', fontWeight: 500, color: 'var(--text-primary)', maxWidth: 300 }}>
                  <span
                    onClick={() => onOpenComments(t)}
                    style={{ cursor: 'pointer', transition: 'color 0.2s' }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--accent-primary)')}
                    onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                    title="Click to view details & subtasks"
                  >
                    {t.title}
                  </span>
                </TableCell>
                <TableCell style={{ padding: '16px 20px' }}>
                  {t.checklist && t.checklist.length > 0 ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => onOpenComments(t)}
                      style={{
                        background: t.checklist.every((c) => c.completed) ? 'rgba(74, 222, 128, 0.1)' : 'rgba(255, 255, 255, 0.03)',
                        border: t.checklist.every((c) => c.completed) ? '1px solid rgba(74, 222, 128, 0.25)' : '1px solid rgba(255, 255, 255, 0.06)',
                        color: t.checklist.every((c) => c.completed) ? '#4ade80' : 'var(--text-secondary)',
                        fontFamily: 'Outfit, sans-serif',
                      }}
                      title="View and check off subtasks"
                    >
                      <CheckSquare size={13} color={t.checklist.every((c) => c.completed) ? '#4ade80' : 'var(--accent-primary)'} />
                      <span>{t.checklist.filter((c) => c.completed).length}/{t.checklist.length}</span>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => onOpenComments(t)}
                      className="text-[11px] text-muted-foreground"
                      title="Add subtask"
                    >
                      <Plus size={11} /> Add
                    </Button>
                  )}
                </TableCell>
                <TableCell style={{ padding: '16px 20px' }}>
                  <NativeSelect
                    size="sm"
                    value={t.status}
                    disabled={!canUpdateStatus}
                    onChange={(e) => onStatusChange(t._id, e.target.value as TaskStatus)}
                    className="w-auto text-xs"
                    title={!canUpdateStatus ? 'Only the assignee or an admin can update task status' : ''}
                  >
                    <NativeSelectOption value="backlog">Backlog</NativeSelectOption>
                    <NativeSelectOption value="todo">To Do</NativeSelectOption>
                    <NativeSelectOption value="in_progress">In Progress</NativeSelectOption>
                    <NativeSelectOption value="in_review">In Review</NativeSelectOption>
                    <NativeSelectOption value="done">Done</NativeSelectOption>
                    <NativeSelectOption value="canceled">Canceled</NativeSelectOption>
                  </NativeSelect>
                </TableCell>
                <TableCell style={{ padding: '16px 20px' }}><Badge variant="outline" className={`badge badge-${t.priority} h-auto`}>{t.priority}</Badge></TableCell>
                <TableCell style={{ padding: '16px 20px', fontSize: 13, color: 'var(--text-secondary)', fontFamily: 'Outfit, sans-serif' }}>
                  {(() => {
                    if (assignees.length === 0) return <span style={{ color: 'var(--text-muted)' }}>—</span>;
                    if (assignees.length === 1) return assignees[0].name;
                    return (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }} title={assignees.map((u) => u.name).join(', ')}>
                        <div style={{ display: 'flex', alignItems: 'center' }}>
                          {assignees.slice(0, 3).map((u, i) => (
                            <Avatar
                              key={u._id || i}
                              className="size-5 overflow-hidden"
                              style={{
                                marginLeft: i > 0 ? -6 : 0,
                                border: '1.5px solid rgba(15, 23, 42, 0.9)',
                              }}
                            >
                              {u.avatar && <AvatarImage src={u.avatar} alt={u.name} />}
                              <AvatarFallback
                                className="text-[9px] font-semibold text-white"
                                style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
                              >
                                {u.name?.[0]?.toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                          ))}
                          {assignees.length > 3 && (
                            <AvatarGroupCount
                              className="size-5 ring-0"
                              style={{
                                background: 'rgba(255, 255, 255, 0.1)',
                                fontSize: 8, color: 'var(--text-secondary)', fontWeight: 600,
                                marginLeft: -6,
                                border: '1.5px solid rgba(15, 23, 42, 0.9)',
                              }}
                            >
                              +{assignees.length - 3}
                            </AvatarGroupCount>
                          )}
                        </div>
                        <span>{assignees.length} assigned</span>
                      </div>
                    );
                  })()}
                </TableCell>
                <TableCell style={{ padding: '16px 20px', fontSize: 12, fontFamily: 'Outfit, sans-serif' }}>
                  {((t.loggedMinutes && t.loggedMinutes > 0) || (t.estimatedHours && t.estimatedHours > 0)) ? (
                    <Badge variant="outline" className="h-auto text-xs font-normal" style={{ color: '#38bdf8', background: 'rgba(56, 189, 248, 0.08)', padding: '2px 8px', borderRadius: 6, border: '1px solid rgba(56, 189, 248, 0.2)' }}>
                      <Clock size={11} />
                      {formatMinutes(t.loggedMinutes || 0)}{t.estimatedHours ? ` / ${t.estimatedHours}h` : ''}
                    </Badge>
                  ) : (
                    <span style={{ color: 'var(--text-muted)' }}>—</span>
                  )}
                </TableCell>
                <TableCell style={{ padding: '16px 20px', fontSize: 13, fontFamily: 'Outfit, sans-serif', fontWeight: 500, color: isOverdue ? '#f87171' : 'var(--text-muted)' }}>
                  {t.dueDate ? new Date(t.dueDate).toLocaleDateString('en-IN') : '—'}
                </TableCell>
                <TableCell style={{ padding: '16px 20px' }}>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onOpenComments(t)}
                    className="gap-1.5 px-2 text-muted-foreground hover:text-foreground"
                  >
                    <MessageSquare size={16} />
                    {t.comments?.length > 0 && <span style={{ fontSize: 12, fontFamily: 'Outfit, sans-serif' }}>{t.comments.length}</span>}
                  </Button>
                </TableCell>
                <TableCell style={{ padding: '16px 20px' }}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {myRole === 'admin' && (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onEdit(t)}
                          className="text-muted-foreground hover:bg-indigo-400/10 hover:text-indigo-400 dark:hover:bg-indigo-400/10"
                          title="Edit task"
                        >
                          <Pencil size={16} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onDelete(t)}
                          className="text-muted-foreground hover:bg-red-400/10 hover:text-red-400 dark:hover:bg-red-400/10"
                          title="Delete task"
                        >
                          <Trash2 size={16} />
                        </Button>
                      </>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}
