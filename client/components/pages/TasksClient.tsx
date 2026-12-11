'use client';
import React, { useEffect, useState, useRef, ReactElement } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { tasksApi, ChecklistItem } from '@/lib/api';
import { formatDue, isDueOverdue } from '@/lib/timezone';
import { buildUrlWithParams, pushWithLoader } from '@/lib/urlNav';
import { useToast } from '@/components/Toast';
import { getErrorMessage, runOptimistic } from '@/lib/optimistic';
import { TasksTableSkeleton } from '@/components/Skeletons';
import SmoothFilterContainer from '@/components/SmoothFilterContainer';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { AlertCircle, CheckSquare, Filter, ChevronDown, ChevronUp, Plus, X } from 'lucide-react';

/* ================= TYPES ================= */

type TaskStatus   = 'backlog' | 'todo' | 'in_progress' | 'in_review' | 'done' | 'canceled';
type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

interface TaskUser {
  _id: string;
  name: string;
  email: string;
}

interface Task {
  _id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate?: string | null;
  assignedTo?: TaskUser | TaskUser[] | null;
  /** Joined from project list */
  projectName: string;
  projectId: string;
  myRole: string;
  checklist?: ChecklistItem[];
  isProjectLocked?: boolean;
  isMasked?: boolean;
}

interface TaskFilter {
  status: TaskStatus | '';
  priority: TaskPriority | '';
}

/* ================= CONSTANTS ================= */

const STATUS_MAP: Record<TaskStatus, string> = {
  backlog:     'Backlog',
  todo:        'To Do',
  in_progress: 'In Progress',
  in_review:   'In Review',
  done:        'Done',
  canceled:    'Canceled',
};

const PRIORITIES: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];

/* ================= PAGE ================= */

export default function TasksClient({
  initialTasks,
  initialStatus = '',
  initialPriority = '',
}: {
  initialTasks?: unknown[] | null;
  initialStatus?: TaskStatus | '';
  initialPriority?: TaskPriority | '';
}): ReactElement {
  const { user, loading: authLoading } = useAuth() as {
    user: TaskUser | null;
    loading: boolean;
  };
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast  = useToast();

  const [allTasks, setAllTasks]                 = useState<Task[]>((initialTasks as Task[] | undefined) || []);
  const [loading, setLoading]                   = useState<boolean>(!initialTasks);
  const skipInitialFetchRef                     = useRef<boolean>(Boolean(initialTasks));
  const filter: TaskFilter = {
    status: ((searchParams?.get('status') as TaskStatus | null) ?? initialStatus) || '',
    priority: ((searchParams?.get('priority') as TaskPriority | null) ?? initialPriority) || '',
  };
  const [expandedTasks, setExpandedTasks]       = useState<Record<string, boolean>>({});
  const [newSubtaskInputs, setNewSubtaskInputs] = useState<Record<string, string>>({});

  const updateTaskFilter = (updates: Partial<TaskFilter>) => {
    const href = buildUrlWithParams('/tasks', searchParams?.toString() || '', {
      status: updates.status !== undefined ? updates.status : filter.status,
      priority: updates.priority !== undefined ? updates.priority : filter.priority,
    });
    pushWithLoader(router, href);
  };

  useEffect(() => {
    if (!authLoading && !user) router.push('/login');
  }, [user, authLoading, router]);

  useEffect(() => {
    let active = true;
    if (!user) return;
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }

    tasksApi
      .myTasks()
      .then((res) => {
        if (active && res.success) {
          setAllTasks(res.tasks as unknown as Task[]);
        }
      })
      .catch(() => {
        if (active) toast('Failed to load tasks', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, toast]);

  const updateStatus = async (task: Task, status: TaskStatus): Promise<void> => {
    await runOptimistic({
      snapshot: () => task.status,
      apply: () => {
        setAllTasks((prev) => prev.map((t) => (t._id === task._id ? { ...t, status } : t)));
      },
      commit: () => tasksApi.update(task.projectId, task._id, { status }),
      rollback: (prevStatus) => {
        setAllTasks((prev) => prev.map((t) => (t._id === task._id ? { ...t, status: prevStatus } : t)));
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'An error occurred'), 'error');
      },
    });
  };

  const toggleExpanded = (taskId: string) => {
    setExpandedTasks((prev) => ({ ...prev, [taskId]: !prev[taskId] }));
  };

  const toggleChecklistItem = async (task: Task, itemIdx: number) => {
    const currentList = task.checklist || [];
    const nextList = currentList.map((item, idx) =>
      idx === itemIdx ? { ...item, completed: !item.completed } : item
    );

    await runOptimistic({
      snapshot: () => currentList,
      apply: () => {
        setAllTasks((prev) =>
          prev.map((t) => (t._id === task._id ? { ...t, checklist: nextList } : t))
        );
      },
      commit: () => tasksApi.update(task.projectId, task._id, { checklist: nextList }),
      rollback: (prevList) => {
        setAllTasks((prev) =>
          prev.map((t) => (t._id === task._id ? { ...t, checklist: prevList } : t))
        );
      },
      onSuccess: () => {
        const completedCount = nextList.filter((c) => c.completed).length;
        if (completedCount === nextList.length && nextList.length > 0) {
          toast(`All subtasks finished for "${task.title}"! 🎉`, 'success');
        }
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to update subtask'), 'error');
      },
    });
  };

  const addSubtaskItem = async (task: Task) => {
    const rawInput = newSubtaskInputs[task._id] || '';
    const text = rawInput.trim();
    if (!text) return;

    const currentList = task.checklist || [];
    const nextList = [...currentList, { title: text, completed: false }];

    await runOptimistic({
      snapshot: () => ({ prevList: currentList, prevInput: rawInput }),
      apply: () => {
        setAllTasks((prev) =>
          prev.map((t) => (t._id === task._id ? { ...t, checklist: nextList } : t))
        );
        setNewSubtaskInputs((prev) => ({ ...prev, [task._id]: '' }));
      },
      commit: () => tasksApi.update(task.projectId, task._id, { checklist: nextList }),
      rollback: (snap) => {
        setAllTasks((prev) =>
          prev.map((t) => (t._id === task._id ? { ...t, checklist: snap.prevList } : t))
        );
        setNewSubtaskInputs((prev) => ({ ...prev, [task._id]: snap.prevInput }));
      },
      onSuccess: () => {
        toast('Subtask added', 'success');
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to add subtask'), 'error');
      },
    });
  };

  const removeSubtaskItem = async (task: Task, itemIdx: number) => {
    const currentList = task.checklist || [];
    const nextList = currentList.filter((_, idx) => idx !== itemIdx);

    await runOptimistic({
      snapshot: () => currentList,
      apply: () => {
        setAllTasks((prev) =>
          prev.map((t) => (t._id === task._id ? { ...t, checklist: nextList } : t))
        );
      },
      commit: () => tasksApi.update(task.projectId, task._id, { checklist: nextList }),
      rollback: (prevList) => {
        setAllTasks((prev) =>
          prev.map((t) => (t._id === task._id ? { ...t, checklist: prevList } : t))
        );
      },
      onSuccess: () => {
        toast('Subtask removed', 'success');
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to remove subtask'), 'error');
      },
    });
  };

  const filtered = allTasks.filter((t) => {
    if (filter.status   && t.status   !== filter.status)   return false;
    if (filter.priority && t.priority !== filter.priority) return false;
    return true;
  });

  const overdue = filtered.filter(
    (t) => isDueOverdue(t)
  );

  if (loading) {
    return (
      <div style={{ display: 'flex', minHeight: '100%', width: '100%', flex: 1, minWidth: 0, background: 'var(--color-bg)' }}>
        <TasksTableSkeleton />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', minHeight: '100%', width: '100%', flex: 1, minWidth: 0, background: 'var(--color-bg)', position: 'relative' }}>
      <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '32px 48px', overflow: 'auto', position: 'relative', zIndex: 1 }}>
        <div className="animate-fade-in">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="tf-page-title">
                My Tasks
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Personal
              </p>
            </div>
            <Card className="flex flex-row flex-wrap items-center gap-3 border-border bg-surface px-3 py-2 shadow-[var(--shadow-card)]">
              <Filter className="w-4 h-4 text-muted-foreground" />
              <div className="w-px h-5 bg-border" />
              <NativeSelect
                size="sm"
                value={filter.priority}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                  updateTaskFilter({ priority: e.target.value as TaskPriority | '' })
                }
                aria-label="Filter by priority"
                className="w-44 bg-transparent border-0 shadow-none"
              >
                <NativeSelectOption value="">All Priorities</NativeSelectOption>
                {PRIORITIES.map((p) => (
                  <NativeSelectOption key={p} value={p}>
                    {p.charAt(0).toUpperCase() + p.slice(1)} Priority
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Card>
          </div>

          {/* ── Next.js Link Status Filter Tabs ── */}
          <div className="mb-6 flex flex-wrap gap-1 border-b border-border">
            {(
              [
                { key: '', label: 'All Tasks', count: allTasks.length },
                { key: 'backlog', label: 'Backlog', count: allTasks.filter((t) => t.status === 'backlog').length },
                { key: 'todo', label: 'To Do', count: allTasks.filter((t) => t.status === 'todo').length },
                { key: 'in_progress', label: 'In Progress', count: allTasks.filter((t) => t.status === 'in_progress').length },
                { key: 'in_review', label: 'In Review', count: allTasks.filter((t) => t.status === 'in_review').length },
                { key: 'done', label: 'Done', count: allTasks.filter((t) => t.status === 'done').length },
                { key: 'canceled', label: 'Canceled', count: allTasks.filter((t) => t.status === 'canceled').length },
              ] as const
            ).map((tabItem) => {
              const active = filter.status === tabItem.key;
              return (
                <Button
                  key={tabItem.key || 'all'}
                  variant="ghost"
                  size="sm"
                  render={
                    <Link
                      href={buildUrlWithParams('/tasks', searchParams?.toString() || '', {
                        status: tabItem.key || null,
                      })}
                    />
                  }
                  className={
                    active
                      ? '-mb-px rounded-none border-0 border-b-2 border-primary text-primary hover:bg-transparent hover:text-primary'
                      : '-mb-px rounded-none border-0 border-b-2 border-transparent text-muted-foreground hover:bg-transparent hover:text-foreground'
                  }
                >
                  <span>{tabItem.label}</span>
                  <Badge
                    variant={active ? 'default' : 'neutral'}
                    className="ml-1 h-5 px-2"
                  >
                    {tabItem.count}
                  </Badge>
                </Button>
              );
            })}
          </div>

          <SmoothFilterContainer filterKey={`${filter.status}|${filter.priority}`}>
            {/* Overdue banner */}
            {overdue.length > 0 && (
              <Alert variant="destructive" className="mb-6 border-danger/30 bg-danger-soft text-danger-strong">
                <AlertCircle className="h-4 w-4 text-danger" />
                <AlertDescription className="font-medium text-danger-strong">
                  You have {overdue.length} task{overdue.length > 1 ? 's that are' : ' that is'} overdue!
                </AlertDescription>
              </Alert>
            )}

            {/* Body */}
            {filtered.length === 0 ? (
              <Card className="border-border bg-surface p-8 shadow-[var(--shadow-card)]">
                <Empty className="py-12 border-0">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <CheckSquare className="h-6 w-6 text-muted-foreground" />
                    </EmptyMedia>
                    <EmptyTitle className="text-base font-semibold">No tasks found</EmptyTitle>
                    <EmptyDescription>
                      {allTasks.length > 0 ? 'Try adjusting your filters.' : "You're all caught up! No tasks assigned to you yet."}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              </Card>
            ) : (
              <Card className="overflow-hidden border-border bg-surface shadow-[var(--shadow-card)]">
                <div className="tf-scroll-x">
                  <Table className="min-w-[58.5714rem]">
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        {['Task', 'Project', 'Subtasks', 'Status', 'Priority', 'Due Date', 'Update Status'].map((h) => (
                          <TableHead
                            key={h}
                            className="px-4 py-3 text-xs font-medium text-muted-foreground"
                          >
                            {h}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((t) => {
                        const isOverdue = isDueOverdue(t);
                        const isExpanded = !!expandedTasks[t._id];
                        const hasChecklist = t.checklist && t.checklist.length > 0;
                        const totalChecklist = t.checklist ? t.checklist.length : 0;
                        const doneChecklist = t.checklist ? t.checklist.filter((c) => c.completed).length : 0;
                        const pctChecklist = totalChecklist > 0 ? Math.round((doneChecklist / totalChecklist) * 100) : 0;

                        return (
                          <React.Fragment key={t._id}>
                            <TableRow className={isExpanded ? 'border-b-0' : ''}>
                              <TableCell className="px-4 py-3 w-[21.4286rem] max-w-[21.4286rem] whitespace-normal">
                                <div className="flex items-start gap-2">
                                  <span className="text-sm font-medium text-foreground break-words min-w-0">{t.title}</span>
                                  {t.isProjectLocked && (
                                    <Badge variant="danger" className="mt-0.5 shrink-0">
                                      Locked
                                    </Badge>
                                  )}
                                </div>
                                {t.description && (
                                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed whitespace-normal">
                                    {t.description.slice(0, 60)}{t.description.length > 60 ? '…' : ''}
                                  </p>
                                )}
                              </TableCell>
                              <TableCell className="px-4 py-3 text-sm text-muted-foreground">
                                {t.projectName}
                              </TableCell>
                              <TableCell className="px-4 py-3 min-w-[11.4286rem]">
                                {hasChecklist ? (
                                  <div className="space-y-1.5">
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="xs"
                                      onClick={() => toggleExpanded(t._id)}
                                      className={
                                        doneChecklist === totalChecklist
                                          ? 'border-transparent bg-success-soft text-success-strong hover:bg-success-soft'
                                          : 'border-border bg-surface text-muted-foreground'
                                      }
                                      title="Click to view and check off subtasks"
                                    >
                                      <CheckSquare className={doneChecklist === totalChecklist ? 'w-3.5 h-3.5 text-success' : 'w-3.5 h-3.5 text-primary'} />
                                      <span>{doneChecklist}/{totalChecklist} ({pctChecklist}%)</span>
                                      {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                    </Button>
                                    <Progress
                                      value={pctChecklist}
                                      trackClassName="bg-[var(--color-neutral-soft)]"
                                      className={`w-24 ${
                                        doneChecklist === totalChecklist
                                          ? '[&_[data-slot=progress-indicator]]:bg-success'
                                          : '[&_[data-slot=progress-indicator]]:bg-primary'
                                      }`}
                                    />
                                  </div>
                                ) : (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="xs"
                                    onClick={() => toggleExpanded(t._id)}
                                    className="border border-dashed border-border text-muted-foreground"
                                    title="Add subtask checklist"
                                  >
                                    <Plus className="w-3 h-3" /> Add subtask
                                  </Button>
                                )}
                              </TableCell>
                              <TableCell className="px-4 py-3">
                                <Badge variant="neutral" className={`badge badge-${t.status === 'in_progress' ? 'progress' : t.status}`}>
                                  {STATUS_MAP[t.status]}
                                </Badge>
                              </TableCell>
                              <TableCell className="px-4 py-3">
                                <Badge variant="neutral" className={`badge badge-${t.priority}`}>
                                  {t.priority}
                                </Badge>
                              </TableCell>
                              <TableCell className={`px-4 py-3 text-sm font-medium ${isOverdue ? 'text-danger' : 'text-muted-foreground'}`}>
                                <span suppressHydrationWarning title={formatDue(t).detail}>{formatDue(t).short}</span>
                              </TableCell>
                              <TableCell className="px-4 py-3">
                                {t.isProjectLocked ? (
                                  <span className="text-xs text-muted-foreground">Locked</span>
                                ) : (
                                  <NativeSelect
                                    size="sm"
                                    value={t.status}
                                    onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                                      updateStatus(t, e.target.value as TaskStatus)
                                    }
                                    className="w-32 text-xs"
                                  >
                                    <NativeSelectOption value="backlog">Backlog</NativeSelectOption>
                                    <NativeSelectOption value="todo">To Do</NativeSelectOption>
                                    <NativeSelectOption value="in_progress">In Progress</NativeSelectOption>
                                    <NativeSelectOption value="in_review">In Review</NativeSelectOption>
                                    <NativeSelectOption value="done">Done</NativeSelectOption>
                                    <NativeSelectOption value="canceled">Canceled</NativeSelectOption>
                                  </NativeSelect>
                                )}
                              </TableCell>
                            </TableRow>

                            {/* Expandable subtasks checklist row */}
                            {isExpanded && (
                              <TableRow className="bg-page hover:bg-page">
                                <TableCell colSpan={7} className="px-6 py-4">
                                  <Card className="max-w-[46.4286rem] border-border bg-surface p-4 shadow-[var(--shadow-card)]">
                                    <div className="flex items-center justify-between mb-3">
                                      <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                                        <CheckSquare className="w-3.5 h-3.5 text-primary" />
                                        Subtask Checklist {hasChecklist && `(${doneChecklist}/${totalChecklist} • ${pctChecklist}% done)`}
                                      </span>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="xs"
                                        onClick={() => toggleExpanded(t._id)}
                                        className="text-muted-foreground"
                                      >
                                        Hide checklist
                                      </Button>
                                    </div>

                                    {/* Checklist items */}
                                    <div className="flex flex-col gap-1.5 mb-3">
                                      {hasChecklist ? (
                                        t.checklist!.map((item, idx) => (
                                          <div
                                            key={item._id || idx}
                                            className="flex items-center gap-2 rounded-lg border border-border bg-page px-3 py-2"
                                          >
                                            <Checkbox
                                              checked={item.completed}
                                              onCheckedChange={() => toggleChecklistItem(t, idx)}
                                              aria-label={`Toggle ${item.title}`}
                                            />
                                            <span
                                              className={`flex-1 text-sm leading-snug ${
                                                item.completed ? 'text-muted-foreground line-through' : 'text-foreground'
                                              }`}
                                            >
                                              {item.title}
                                            </span>
                                            <Button
                                              type="button"
                                              variant="ghost"
                                              size="icon-xs"
                                              onClick={() => removeSubtaskItem(t, idx)}
                                              className="text-muted-foreground hover:text-danger"
                                              title="Remove subtask"
                                            >
                                              <X className="w-3.5 h-3.5" />
                                            </Button>
                                          </div>
                                        ))
                                      ) : (
                                        <p className="text-xs text-muted-foreground my-1">
                                          No subtasks added yet. Add one below to track your progress:
                                        </p>
                                      )}
                                    </div>

                                    {/* Add subtask input */}
                                    <div className="flex gap-2">
                                      <Input
                                        type="text"
                                        placeholder="Add subtask item… (Press Enter)"
                                        value={newSubtaskInputs[t._id] || ''}
                                        onChange={(e) => setNewSubtaskInputs((prev) => ({ ...prev, [t._id]: e.target.value }))}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            e.preventDefault();
                                            addSubtaskItem(t);
                                          }
                                        }}
                                        className="flex-1 h-8 text-xs"
                                      />
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => addSubtaskItem(t)}
                                        className="h-8 text-xs"
                                      >
                                        + Add
                                      </Button>
                                    </div>
                                  </Card>
                                </TableCell>
                              </TableRow>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </Card>
            )}
          </SmoothFilterContainer>
        </div>
      </main>
    </div>
  );
}
