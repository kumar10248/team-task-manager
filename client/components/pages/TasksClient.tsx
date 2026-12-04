'use client';
import React, { useEffect, useState, useRef, ReactElement } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { tasksApi, ChecklistItem } from '@/lib/api';
import { buildUrlWithParams, pushWithLoader } from '@/lib/urlNav';
import { useToast } from '@/components/Toast';
import Sidebar from '@/components/Sidebar';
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
    try {
      await tasksApi.update(task.projectId, task._id, { status });
      setAllTasks((prev) => prev.map((t) => (t._id === task._id ? { ...t, status } : t)));
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'An error occurred', 'error');
    }
  };

  const toggleExpanded = (taskId: string) => {
    setExpandedTasks((prev) => ({ ...prev, [taskId]: !prev[taskId] }));
  };

  const toggleChecklistItem = async (task: Task, itemIdx: number) => {
    const currentList = task.checklist || [];
    const nextList = currentList.map((item, idx) =>
      idx === itemIdx ? { ...item, completed: !item.completed } : item
    );

    // Optimistic UI update
    setAllTasks((prev) =>
      prev.map((t) => (t._id === task._id ? { ...t, checklist: nextList } : t))
    );

    try {
      await tasksApi.update(task.projectId, task._id, { checklist: nextList });
      const completedCount = nextList.filter((c) => c.completed).length;
      if (completedCount === nextList.length && nextList.length > 0) {
        toast(`All subtasks finished for "${task.title}"! 🎉`, 'success');
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to update subtask', 'error');
      // Rollback
      setAllTasks((prev) =>
        prev.map((t) => (t._id === task._id ? { ...t, checklist: currentList } : t))
      );
    }
  };

  const addSubtaskItem = async (task: Task) => {
    const text = (newSubtaskInputs[task._id] || '').trim();
    if (!text) return;

    const currentList = task.checklist || [];
    const nextList = [...currentList, { title: text, completed: false }];

    setAllTasks((prev) =>
      prev.map((t) => (t._id === task._id ? { ...t, checklist: nextList } : t))
    );
    setNewSubtaskInputs((prev) => ({ ...prev, [task._id]: '' }));

    try {
      await tasksApi.update(task.projectId, task._id, { checklist: nextList });
      toast('Subtask added', 'success');
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to add subtask', 'error');
      setAllTasks((prev) =>
        prev.map((t) => (t._id === task._id ? { ...t, checklist: currentList } : t))
      );
    }
  };

  const removeSubtaskItem = async (task: Task, itemIdx: number) => {
    const currentList = task.checklist || [];
    const nextList = currentList.filter((_, idx) => idx !== itemIdx);

    setAllTasks((prev) =>
      prev.map((t) => (t._id === task._id ? { ...t, checklist: nextList } : t))
    );

    try {
      await tasksApi.update(task.projectId, task._id, { checklist: nextList });
      toast('Subtask removed', 'success');
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to remove subtask', 'error');
      setAllTasks((prev) =>
        prev.map((t) => (t._id === task._id ? { ...t, checklist: currentList } : t))
      );
    }
  };

  const filtered = allTasks.filter((t) => {
    if (filter.status   && t.status   !== filter.status)   return false;
    if (filter.priority && t.priority !== filter.priority) return false;
    return true;
  });

  const overdue = filtered.filter(
    (t) => t.dueDate && t.status !== 'done' && new Date() > new Date(t.dueDate)
  );

  if (loading) {
    return (
      <div style={{ display: 'flex', minHeight: '100vh', width: '100%', flex: 1, background: 'var(--bg-base)' }}>
        <Sidebar />
        <TasksTableSkeleton />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh', width: '100%', flex: 1, background: 'var(--bg-base)', position: 'relative' }}>
      <Sidebar />
      <main style={{ flex: 1, minWidth: 0, width: '100%', padding: '40px 48px', overflow: 'auto', position: 'relative', zIndex: 1 }}>
        {/* Subtle background glow */}
        <div style={{ position:'absolute', top:'-10%', left:'50%', transform:'translateX(-50%)', width:'60vw', height:'40vw', background:'radial-gradient(circle, rgba(192, 132, 252, 0.05) 0%, transparent 60%)', filter:'blur(80px)', zIndex:-1, pointerEvents:'none' }} />

        <div className="animate-fade-in">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <p className="text-xs font-medium uppercase tracking-widest text-indigo-300 mb-2">
                Personal
              </p>
              <h1 className="font-serif text-4xl font-normal text-foreground tracking-tight">
                My Tasks
              </h1>
            </div>
            <Card className="flex flex-row flex-wrap items-center gap-3 px-3.5 py-2 bg-card/60 border-border/70">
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
          <div className="flex flex-wrap gap-2 border-b border-border/60 mb-7 pb-3">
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
                  variant={active ? 'secondary' : 'ghost'}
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
                      ? 'border border-indigo-400/45 bg-indigo-500/15 text-foreground hover:bg-indigo-500/20'
                      : 'border border-border/50 text-muted-foreground hover:text-foreground'
                  }
                >
                  <span>{tabItem.label}</span>
                  <Badge
                    variant={active ? 'default' : 'secondary'}
                    className={
                      active
                        ? 'ml-1 h-4 px-1.5 text-[11px] bg-indigo-500/30 text-indigo-100 border-0'
                        : 'ml-1 h-4 px-1.5 text-[11px]'
                    }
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
              <Alert variant="destructive" className="mb-6 border-red-500/30 bg-red-500/10 text-red-300">
                <AlertCircle className="h-4 w-4 text-red-400" />
                <AlertDescription className="text-red-300 font-medium">
                  You have {overdue.length} task{overdue.length > 1 ? 's that are' : ' that is'} overdue!
                </AlertDescription>
              </Alert>
            )}

            {/* Body */}
            {filtered.length === 0 ? (
              <Card className="p-8 bg-card/60 border-border/70">
                <Empty className="py-12 border-0">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <CheckSquare className="w-6 h-6 text-muted-foreground" />
                    </EmptyMedia>
                    <EmptyTitle className="font-serif text-2xl font-normal">No tasks found</EmptyTitle>
                    <EmptyDescription>
                      {allTasks.length > 0 ? 'Try adjusting your filters.' : "You're all caught up! No tasks assigned to you yet."}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              </Card>
            ) : (
              <Card className="overflow-hidden bg-card/60 border-border/70">
                <div className="tf-scroll-x">
                  <Table className="min-w-[820px]">
                    <TableHeader>
                      <TableRow className="border-border/60 hover:bg-transparent">
                        {['Task', 'Project', 'Subtasks', 'Status', 'Priority', 'Due Date', 'Update Status'].map((h) => (
                          <TableHead
                            key={h}
                            className="px-5 py-3.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
                          >
                            {h}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((t) => {
                        const isOverdue = !!t.dueDate && t.status !== 'done' && t.status !== 'canceled' && new Date() > new Date(t.dueDate);
                        const isExpanded = !!expandedTasks[t._id];
                        const hasChecklist = t.checklist && t.checklist.length > 0;
                        const totalChecklist = t.checklist ? t.checklist.length : 0;
                        const doneChecklist = t.checklist ? t.checklist.filter((c) => c.completed).length : 0;
                        const pctChecklist = totalChecklist > 0 ? Math.round((doneChecklist / totalChecklist) * 100) : 0;

                        return (
                          <React.Fragment key={t._id}>
                            <TableRow className={isExpanded ? 'border-b-0' : 'border-border/40'}>
                              <TableCell className="px-5 py-4 max-w-[300px]">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-medium text-foreground">{t.title}</span>
                                  {t.isProjectLocked && (
                                    <Badge variant="destructive" className="text-[10px] h-4 px-1.5">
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
                              <TableCell className="px-5 py-4 text-sm text-muted-foreground">
                                {t.projectName}
                              </TableCell>
                              <TableCell className="px-5 py-4 min-w-[160px]">
                                {hasChecklist ? (
                                  <div className="space-y-1.5">
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="xs"
                                      onClick={() => toggleExpanded(t._id)}
                                      className={
                                        doneChecklist === totalChecklist
                                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/15'
                                          : 'border-border/70 bg-muted/40 text-muted-foreground'
                                      }
                                      title="Click to view and check off subtasks"
                                    >
                                      <CheckSquare className={doneChecklist === totalChecklist ? 'w-3.5 h-3.5 text-emerald-400' : 'w-3.5 h-3.5 text-indigo-400'} />
                                      <span>{doneChecklist}/{totalChecklist} ({pctChecklist}%)</span>
                                      {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                    </Button>
                                    <Progress
                                      value={pctChecklist}
                                      trackClassName="bg-muted/60"
                                      className={`w-24 ${
                                        doneChecklist === totalChecklist
                                          ? '[&_[data-slot=progress-indicator]]:bg-emerald-400'
                                          : '[&_[data-slot=progress-indicator]]:bg-indigo-400'
                                      }`}
                                    />
                                  </div>
                                ) : (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="xs"
                                    onClick={() => toggleExpanded(t._id)}
                                    className="border border-dashed border-border/70 text-muted-foreground"
                                    title="Add subtask checklist"
                                  >
                                    <Plus className="w-3 h-3" /> Add subtask
                                  </Button>
                                )}
                              </TableCell>
                              <TableCell className="px-5 py-4">
                                <Badge variant="secondary" className={`badge badge-${t.status === 'in_progress' ? 'progress' : t.status}`}>
                                  {STATUS_MAP[t.status]}
                                </Badge>
                              </TableCell>
                              <TableCell className="px-5 py-4">
                                <Badge variant="secondary" className={`badge badge-${t.priority}`}>
                                  {t.priority}
                                </Badge>
                              </TableCell>
                              <TableCell className={`px-5 py-4 text-sm font-medium ${isOverdue ? 'text-red-400' : 'text-muted-foreground'}`}>
                                {t.dueDate ? new Date(t.dueDate).toLocaleDateString('en-IN') : '—'}
                              </TableCell>
                              <TableCell className="px-5 py-4">
                                {t.isProjectLocked ? (
                                  <span className="text-xs text-muted-foreground italic">Locked</span>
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
                              <TableRow className="bg-muted/20 border-border/50 hover:bg-muted/20">
                                <TableCell colSpan={7} className="px-6 py-4">
                                  <Card className="max-w-[650px] p-4 bg-card/70 border-border/70">
                                    <div className="flex items-center justify-between mb-3">
                                      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                        <CheckSquare className="w-3.5 h-3.5 text-indigo-400" />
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
                                            className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-muted/30 border border-border/40"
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
                                              className="text-muted-foreground hover:text-foreground"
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
                                        variant="secondary"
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
