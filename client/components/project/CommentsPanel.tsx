'use client';
import { useEffect, useState, useRef, FormEvent } from 'react';
import { useAuth } from '@/lib/auth-context';
import { tasksApi } from '@/lib/api';
import type { Task, TaskStatus, Comment, ChecklistItem, TimeLog, ProjectMember, Cycle, Module } from '@/lib/api';
import { useTimer } from '@/lib/timer-context';
import { useToast } from '@/components/Toast';
import { getErrorMessage, runOptimistic } from '@/lib/optimistic';
import Modal from '@/components/Model';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { formatTimeAgo } from '@/lib/format';
import { formatDue } from '@/lib/timezone';
import KudosButton, { useKudos } from '@/components/KudosButton';
import { STATUS_COLS, formatMinutes, getTaskAssignees } from './projectShared';
import {
  Plus, Trash2, Pencil, MessageSquare, CornerDownLeft, X, CheckSquare,
  ExternalLink, Clock, ChevronDown, ChevronUp, Zap, Package
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';


interface CommentsPanelProps {
  task: Task;
  projectId: string;
  currentUserId: string;
  myRole: 'admin' | 'member';
  members?: ProjectMember[];
  cycles?: Cycle[];
  modules?: Module[];
  onClose: () => void;
  onCommentsUpdate?: (taskId: string, comments: Comment[]) => void;
  onChecklistUpdate?: (taskId: string, checklist: ChecklistItem[]) => void;
  onStatusChange?: (taskId: string, status: TaskStatus) => void;
  onTaskUpdate?: (updatedTask: Task) => void;
}

const QUICK_REACTIONS = [
  { label: '👍 Looks good', text: '👍 Looks good!' },
  { label: '🚀 Shipped', text: '🚀 Shipped and verified.' },
  { label: '👀 Reviewing', text: '👀 Taking a look now.' },
  { label: '❤️ Thanks', text: '❤️ Thanks for the update!' },
  { label: '🎉 Great job', text: '🎉 Awesome job on this!' },
];

export default function CommentsPanel({
  task,
  projectId,
  currentUserId,
  myRole,
  members = [],
  cycles = [],
  modules = [],
  onClose,
  onCommentsUpdate,
  onChecklistUpdate,
  onStatusChange,
  onTaskUpdate,
}: CommentsPanelProps) {
  const { user } = useAuth();
  const toast = useToast();
  const [comments, setComments] = useState<Comment[]>(task.comments || []);
  const [taskChecklist, setTaskChecklist] = useState<ChecklistItem[]>(task.checklist || []);
  const [newChecklistText, setNewChecklistText] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const commentListRef = useRef<HTMLDivElement>(null);
  const { kudos, add: addKudos, remove: removeKudos } = useKudos(projectId, { task: task._id });
  const taskAssigneeIds = (Array.isArray(task.assignedTo) ? task.assignedTo : task.assignedTo ? [task.assignedTo] : [])
    .map((a) => (typeof a === 'string' ? a : a?._id))
    .filter((id): id is string => Boolean(id));

  const onCommentsUpdateRef = useRef(onCommentsUpdate);
  const onChecklistUpdateRef = useRef(onChecklistUpdate);
  const onTaskUpdateRef = useRef(onTaskUpdate);
  useEffect(() => {
    onCommentsUpdateRef.current = onCommentsUpdate;
    onChecklistUpdateRef.current = onChecklistUpdate;
    onTaskUpdateRef.current = onTaskUpdate;
  }, [onCommentsUpdate, onChecklistUpdate, onTaskUpdate]);

  // Agile & Time Logging State
  const [taskStatus, setTaskStatus] = useState<TaskStatus>(task.status);
  const [taskCycle, setTaskCycle] = useState<string>(
    typeof task.cycle === 'object' && task.cycle ? task.cycle._id : (typeof task.cycle === 'string' ? task.cycle : '')
  );
  const [taskModule, setTaskModule] = useState<string>(
    typeof task.module === 'object' && task.module ? task.module._id : (typeof task.module === 'string' ? task.module : '')
  );
  const [timeLogs, setTimeLogs] = useState(task.timeLogs || []);
  const [loggedMinutes, setLoggedMinutes] = useState(task.loggedMinutes || 0);
  const [estimatedHours, setEstimatedHours] = useState(task.estimatedHours || 0);

  useEffect(() => {
    const t = setTimeout(() => {
      setComments(task.comments || []);
      setTaskStatus(task.status);
    }, 0);
    return () => clearTimeout(t);
  }, [task.comments, task.status]);

  const handleCycleUpdate = async (newCycleId: string) => {
    await runOptimistic({
      snapshot: () => taskCycle,
      apply: () => setTaskCycle(newCycleId),
      commit: () => tasksApi.update(projectId, task._id, { cycle: newCycleId || null }),
      rollback: (prevCycle) => setTaskCycle(prevCycle),
      onSuccess: (res) => {
        toast('Sprint cycle updated', 'success');
        if (onTaskUpdate && res.task) onTaskUpdate(res.task);
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to update cycle'), 'error');
      },
    });
  };

  const handleModuleUpdate = async (newModuleId: string) => {
    await runOptimistic({
      snapshot: () => taskModule,
      apply: () => setTaskModule(newModuleId),
      commit: () => tasksApi.update(projectId, task._id, { module: newModuleId || null }),
      rollback: (prevModule) => setTaskModule(prevModule),
      onSuccess: (res) => {
        toast('Feature module updated', 'success');
        if (onTaskUpdate && res.task) onTaskUpdate(res.task);
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to update module'), 'error');
      },
    });
  };

  // Global Persistent Timer Hook
  const {
    activeTimer,
    elapsedSeconds,
    startTimer,
    stopAndLog,
    cancelTimer,
    formatStopwatch,
  } = useTimer();

  const isCurrentTaskTiming = activeTimer?.taskId === task._id;

  // Manual Time Log State
  const [showLogForm, setShowLogForm] = useState(false);
  const [manualMinutes, setManualMinutes] = useState('');
  const [manualDesc, setManualDesc] = useState('');
  const [submittingTime, setSubmittingTime] = useState(false);
  const [showLogsList, setShowLogsList] = useState(false);

  const assignees = getTaskAssignees(task);
  const isAssignedToMe = currentUserId
    ? (assignees.length === 0 || assignees.some((u) => u._id === currentUserId))
    : true;
  const canManageChecklist = myRole === 'admin' || isAssignedToMe;

  // Listen for real-time time-logged events (e.g. from the floating widget or other controls)
  useEffect(() => {
    const handleTimeLogged = (e: Event) => {
      const detail = (e as CustomEvent<{ taskId?: string; updatedTask?: Task }>).detail;
      if (detail?.taskId === task._id && detail?.updatedTask) {
        const updated = detail.updatedTask;
        if (updated.timeLogs) setTimeLogs(updated.timeLogs);
        if (typeof updated.loggedMinutes === 'number') setLoggedMinutes(updated.loggedMinutes);
        if (updated.comments) {
          setComments(updated.comments);
          onCommentsUpdateRef.current?.(task._id, updated.comments);
        }
        onTaskUpdateRef.current?.(updated);
      }
    };
    window.addEventListener('taskforge:timelogged', handleTimeLogged);
    return () => window.removeEventListener('taskforge:timelogged', handleTimeLogged);
  }, [task._id]);

  // Fetch freshly populated task comments and checklist on open
  useEffect(() => {
    let active = true;
    tasksApi
      .get(projectId, task._id)
      .then((res) => {
        if (!active) return;
        if (res?.task) {
          if (res.task.comments) {
            setComments(res.task.comments);
            onCommentsUpdateRef.current?.(task._id, res.task.comments);
          }
          if (res.task.checklist) {
            setTaskChecklist(res.task.checklist);
            onChecklistUpdateRef.current?.(task._id, res.task.checklist);
          }
          if (res.task.timeLogs) setTimeLogs(res.task.timeLogs);
          if (typeof res.task.loggedMinutes === 'number') setLoggedMinutes(res.task.loggedMinutes);
          if (typeof res.task.estimatedHours === 'number') setEstimatedHours(res.task.estimatedHours);
          if (res.task.status) setTaskStatus(res.task.status);
          onTaskUpdateRef.current?.(res.task);
        }
      })
      .catch(console.error);

    return () => {
      active = false;
    };
  }, [projectId, task._id]);

  const handleStatusUpdate = async (newStatus: TaskStatus) => {
    await runOptimistic({
      snapshot: () => taskStatus,
      apply: () => {
        setTaskStatus(newStatus);
        if (onStatusChange) onStatusChange(task._id, newStatus);
      },
      commit: () => tasksApi.update(projectId, task._id, { status: newStatus }),
      rollback: (prevStatus) => {
        setTaskStatus(prevStatus);
        if (onStatusChange) onStatusChange(task._id, prevStatus);
      },
      onSuccess: (res) => {
        if (res.success && res.task) {
          if (onTaskUpdate) onTaskUpdate(res.task);
          toast(`Task moved to ${STATUS_COLS.find((c) => c.key === newStatus)?.label || newStatus}`);
        }
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to update status'), 'error');
      },
    });
  };

  const handleLogManualTime = async (mins: number, note: string) => {
    if (mins <= 0) return;
    try {
      setSubmittingTime(true);
      const res = await tasksApi.logTime(projectId, task._id, { minutes: mins, description: note });
      if (res.success && res.task) {
        toast(`Logged ${formatMinutes(mins)} to task! ⏱️`, 'success');
        setTimeLogs(res.task.timeLogs || []);
        setLoggedMinutes(res.task.loggedMinutes || 0);
        if (res.task.comments) {
          setComments(res.task.comments);
          if (onCommentsUpdate) onCommentsUpdate(task._id, res.task.comments);
        }
        if (onTaskUpdate) onTaskUpdate(res.task);
        setManualMinutes('');
        setManualDesc('');
        setShowLogForm(false);
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to log time', 'error');
    } finally {
      setSubmittingTime(false);
    }
  };

  const handleStopAndLogTimer = async () => {
    setSubmittingTime(true);
    await stopAndLog();
    setSubmittingTime(false);
  };

  const handleToggleChecklist = async (idx: number) => {
    const updated = taskChecklist.map((item, i) =>
      i === idx ? { ...item, completed: !item.completed } : item
    );
    await runOptimistic({
      snapshot: () => taskChecklist,
      apply: () => {
        setTaskChecklist(updated);
        if (onChecklistUpdate) onChecklistUpdate(task._id, updated);
      },
      commit: () => tasksApi.update(projectId, task._id, { checklist: updated }),
      rollback: (prevList) => {
        setTaskChecklist(prevList);
        if (onChecklistUpdate) onChecklistUpdate(task._id, prevList);
      },
      onSuccess: () => {
        const completedCount = updated.filter((c) => c.completed).length;
        if (completedCount === updated.length && updated.length > 0) {
          toast('All subtasks completed! 🎉', 'success');
        }
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to update subtask'), 'error');
      },
    });
  };

  const handleAddChecklist = async () => {
    const rawInput = newChecklistText;
    const trimmed = rawInput.trim();
    if (!trimmed) return;
    const updated = [...taskChecklist, { title: trimmed, completed: false }];
    await runOptimistic({
      snapshot: () => ({ prevList: taskChecklist, prevInput: rawInput }),
      apply: () => {
        setTaskChecklist(updated);
        setNewChecklistText('');
        if (onChecklistUpdate) onChecklistUpdate(task._id, updated);
      },
      commit: () => tasksApi.update(projectId, task._id, { checklist: updated }),
      rollback: (snap) => {
        setTaskChecklist(snap.prevList);
        setNewChecklistText(snap.prevInput);
        if (onChecklistUpdate) onChecklistUpdate(task._id, snap.prevList);
      },
      onSuccess: () => {
        toast('Subtask added', 'success');
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to add subtask'), 'error');
      },
    });
  };

  const handleRemoveChecklist = async (idx: number) => {
    const updated = taskChecklist.filter((_, i) => i !== idx);
    await runOptimistic({
      snapshot: () => taskChecklist,
      apply: () => {
        setTaskChecklist(updated);
        if (onChecklistUpdate) onChecklistUpdate(task._id, updated);
      },
      commit: () => tasksApi.update(projectId, task._id, { checklist: updated }),
      rollback: (prevList) => {
        setTaskChecklist(prevList);
        if (onChecklistUpdate) onChecklistUpdate(task._id, prevList);
      },
      onSuccess: () => {
        toast('Subtask removed', 'success');
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to remove subtask'), 'error');
      },
    });
  };

  const scrollCommentListToBottom = () => {
    const el = commentListRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  };

  const getAuthorInfo = (c: Comment) => {
    if (c.user && typeof c.user === 'object' && c.user.name) {
      const isMe = c.user._id === currentUserId || (user?._id && c.user._id === user._id);
      return {
        id: c.user._id,
        name: c.user.name,
        isMe: !!isMe,
        initial: (c.user.name[0] || 'U').toUpperCase(),
        avatar: (isMe && user?.avatar) ? user.avatar : (c.user.avatar || null),
      };
    }

    const rawId = typeof c.user === 'string' ? c.user : c.user?._id;

    if (rawId && (rawId === currentUserId || (user?._id && rawId === user._id))) {
      return {
        id: currentUserId,
        name: user?.name || 'You',
        isMe: true,
        initial: (user?.name?.[0] || 'Y').toUpperCase(),
        avatar: user?.avatar || null,
      };
    }

    if (rawId && members.length > 0) {
      const found = members.find((m) => m.user?._id === rawId);
      if (found?.user?.name) {
        return {
          id: found.user._id,
          name: found.user.name,
          isMe: false,
          initial: (found.user.name[0] || 'U').toUpperCase(),
          avatar: found.user.avatar || null,
        };
      }
    }

    const assignedUser = assignees.find((u) => u._id === rawId);
    if (assignedUser && assignedUser.name) {
      return {
        id: assignedUser._id,
        name: assignedUser.name,
        isMe: false,
        initial: (assignedUser.name[0] || 'U').toUpperCase(),
        avatar: assignedUser.avatar || null,
      };
    }

    if (rawId && task.createdBy?._id === rawId && task.createdBy.name) {
      return {
        id: task.createdBy._id,
        name: task.createdBy.name,
        isMe: false,
        initial: (task.createdBy.name[0] || 'U').toUpperCase(),
        avatar: task.createdBy.avatar || null,
      };
    }

    return {
      id: rawId || '',
      name: 'Team Member',
      isMe: false,
      initial: 'U',
      avatar: null,
    };
  };

  const send = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    // Optimistic addition
    const tempId = `temp-${Date.now()}`;
    const optimisticComment: Comment = {
      _id: tempId,
      user: {
        _id: currentUserId,
        name: user?.name || 'You',
        email: user?.email || '',
        avatar: user?.avatar || null,
        createdAt: new Date().toISOString(),
      },
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    const newComments = [...comments, optimisticComment];
    setSending(true);
    try {
      await runOptimistic({
        snapshot: () => comments,
        apply: () => {
          setComments(newComments);
          onCommentsUpdateRef.current?.(task._id, newComments);
          setText('');
          requestAnimationFrame(scrollCommentListToBottom);
        },
        commit: () => tasksApi.addComment(projectId, task._id, { text: trimmed }),
        rollback: (prevComments) => {
          setComments(prevComments);
          onCommentsUpdateRef.current?.(task._id, prevComments);
          setText(trimmed);
        },
        onSuccess: (res) => {
          if (res.success && res.comment) {
            const finalComments = newComments.map((c) => (c._id === tempId ? res.comment : c));
            setComments(finalComments);
            onCommentsUpdateRef.current?.(task._id, finalComments);
          }
        },
        onError: (err) => {
          toast(getErrorMessage(err, 'Failed to add comment'), 'error');
        },
      });
    } finally {
      setSending(false);
    }
  };

  const deleteComment = async (commentId: string) => {
    await runOptimistic({
      snapshot: () => comments,
      apply: (prevComments) => {
        const filtered = prevComments.filter((c) => c._id !== commentId);
        setComments(filtered);
        if (onCommentsUpdate) onCommentsUpdate(task._id, filtered);
        setConfirmDeleteId(null);
      },
      commit: () => tasksApi.deleteComment(projectId, task._id, commentId),
      rollback: (prevComments) => {
        setComments(prevComments);
        if (onCommentsUpdate) onCommentsUpdate(task._id, prevComments);
      },
      onSuccess: () => {
        toast('Comment deleted');
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to delete comment'), 'error');
      },
    });
  };

  const startEditing = (comment: Comment) => {
    setEditingCommentId(comment._id);
    setEditText(comment.text);
  };

  const saveEdit = async (commentId: string) => {
    const trimmed = editText.trim();
    if (!trimmed) return;
    await runOptimistic({
      snapshot: () => ({ prevComments: comments, prevEditId: commentId, prevEditText: editText }),
      apply: (snap) => {
        const updated = snap.prevComments.map((c) =>
          c._id === commentId ? { ...c, text: trimmed, editedAt: new Date().toISOString() } : c
        );
        setComments(updated);
        if (onCommentsUpdate) onCommentsUpdate(task._id, updated);
        setEditingCommentId(null);
      },
      commit: () => tasksApi.updateComment(projectId, task._id, commentId, { text: trimmed }),
      rollback: (snap) => {
        setComments(snap.prevComments);
        if (onCommentsUpdate) onCommentsUpdate(task._id, snap.prevComments);
        setEditingCommentId(snap.prevEditId);
        setEditText(snap.prevEditText);
      },
      onSuccess: () => {
        toast('Comment updated');
      },
      onError: (err) => {
        toast(getErrorMessage(err, 'Failed to update comment'), 'error');
      },
    });
  };

  return (
    <Modal title={`Task Details & Discussion — ${task.title}`} onClose={onClose} width={580}>
      {/* Task preview header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Badge variant="outline" className={`badge badge-${task.priority}`}>{task.priority}</Badge>
          <NativeSelect
            size="sm"
            value={taskStatus}
            disabled={!canManageChecklist}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => handleStatusUpdate(e.target.value as TaskStatus)}
            style={{
              fontSize: 12,
              color: 'var(--color-text)',
            }}
          >
            <NativeSelectOption value="backlog">Backlog</NativeSelectOption>
            <NativeSelectOption value="todo">To Do</NativeSelectOption>
            <NativeSelectOption value="in_progress">In Progress</NativeSelectOption>
            <NativeSelectOption value="in_review">In Review</NativeSelectOption>
            <NativeSelectOption value="done">Done</NativeSelectOption>
            <NativeSelectOption value="canceled">Canceled</NativeSelectOption>
          </NativeSelect>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginLeft: 'auto' }}>
          {task.dueDate && (
            <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
              {formatDue(task).detail}
            </span>
          )}
          <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
            {comments.length} {comments.length === 1 ? 'comment' : 'comments'}
          </span>
        </div>
      </div>

      {taskStatus === 'done' && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexWrap: 'wrap',
            marginBottom: 12,
            padding: '8px 12px',
            borderRadius: 8,
            background: 'var(--color-success-bg)',
            fontSize: 12,
            color: 'var(--color-success-text)',
          }}
        >
          <span>✅ Finished — thank the people who did it</span>
          <KudosButton
            projectId={projectId}
            targetType="task"
            targetId={task._id}
            kudos={kudos.filter((k) => k.targetType === 'task')}
            currentUserId={currentUserId}
            recipientIds={taskAssigneeIds}
            onAdded={addKudos}
            onRemoved={removeKudos}
            label="Give kudos"
          />
        </div>
      )}
      <Separator className="mb-4 bg-border" />

      {/* Agile Sprint & Feature Module Quick Selectors */}
      {(cycles.length > 0 || modules.length > 0) && (
        <Card size="sm" className="flex-row ring-0" style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, padding: '12px 16px', background: 'var(--color-bg)', borderRadius: 8, border: '1px solid var(--color-border)', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '1 1 180px', minWidth: 160 }}>
            <Zap size={14} color="var(--color-text-muted)" />
            <span style={{ fontSize: 12, color: 'var(--color-text-muted)', fontWeight: 500 }}>Sprint:</span>
            {myRole === 'admin' ? (
              <NativeSelect
                size="sm"
                value={taskCycle}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => handleCycleUpdate(e.target.value)}
                className="min-w-0 flex-1"
                style={{
                  fontSize: 12,
                  color: taskCycle ? 'var(--color-primary)' : 'var(--color-text-muted)',
                }}
              >
                <NativeSelectOption value="">No Sprint (Backlog)</NativeSelectOption>
                {cycles.map((c) => (
                  <NativeSelectOption key={c._id} value={c._id}>
                    {c.name} ({c.status === 'current' ? '⚡ Active' : c.status})
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            ) : (
              <span style={{ fontSize: 12, color: taskCycle ? 'var(--color-primary)' : 'var(--color-text-muted)', fontWeight: 500 }}>
                {cycles.find((c) => c._id === taskCycle)?.name || 'Backlog'}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '1 1 180px', minWidth: 160 }}>
            <Package size={14} color="var(--color-text-muted)" />
            <span style={{ fontSize: 12, color: 'var(--color-text-muted)', fontWeight: 500 }}>Module:</span>
            {myRole === 'admin' ? (
              <NativeSelect
                size="sm"
                value={taskModule}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => handleModuleUpdate(e.target.value)}
                className="min-w-0 flex-1"
                style={{
                  fontSize: 12,
                  color: taskModule ? 'var(--color-primary)' : 'var(--color-text-muted)',
                }}
              >
                <NativeSelectOption value="">No Module</NativeSelectOption>
                {modules.map((m) => (
                  <NativeSelectOption key={m._id} value={m._id}>
                    {m.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            ) : (
              <span style={{ fontSize: 12, color: taskModule ? 'var(--color-primary)' : 'var(--color-text-muted)', fontWeight: 500 }}>
                {modules.find((m) => m._id === taskModule)?.name || 'None'}
              </span>
            )}
          </div>
        </Card>
      )}

      {/* Task description if present */}
      {task.description && (
        <Card size="sm" className="block ring-0" style={{ marginBottom: 16, padding: '12px 16px', background: 'var(--color-bg)', borderRadius: 8, border: '1px solid var(--color-border)' }}>
          <p style={{ fontSize: 14, color: 'var(--color-text)', lineHeight: 1.5, margin: 0 }}>
            {task.description}
          </p>
        </Card>
      )}

      {/* Time Tracking Section */}
      <Card className="block ring-0" style={{ marginBottom: 16, padding: 16, background: 'var(--color-surface)', borderRadius: 12, border: '1px solid var(--color-border)', boxShadow: 'none' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Clock size={16} color="var(--color-primary)" />
            Time Tracking
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, color: 'var(--color-text)', fontWeight: 500 }}>
              {formatMinutes(loggedMinutes)}
              {estimatedHours > 0 ? ` / ${estimatedHours}h` : ''}
            </span>
            {estimatedHours > 0 && (
              <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                ({Math.round((loggedMinutes / (estimatedHours * 60)) * 100)}%)
              </span>
            )}
          </div>
        </div>

        {/* Progress bar */}
        {estimatedHours > 0 && (
          <Progress
            value={Math.min(100, Math.round((loggedMinutes / (estimatedHours * 60)) * 100))}
            className={`mb-3 [&_[data-slot=progress-track]]:rounded-[2px] [&_[data-slot=progress-track]]:bg-[var(--color-neutral-soft)] [&_[data-slot=progress-indicator]]:duration-300 ${loggedMinutes > estimatedHours * 60 ? '[&_[data-slot=progress-indicator]]:bg-[var(--color-danger)]' : '[&_[data-slot=progress-indicator]]:bg-[var(--color-primary)]'}`}
          />
        )}

        {/* Actions row: Live stopwatch & Manual Log Time button */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          {/* Stopwatch Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {isCurrentTaskTiming ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--color-danger-bg)', padding: '4px 8px', borderRadius: 8 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--color-danger)' }} />
                <span style={{ fontVariantNumeric: 'tabular-nums', fontSize: 14, color: 'var(--color-danger-text)', fontWeight: 600 }}>
                  {formatStopwatch(elapsedSeconds)}
                </span>
                <Button
                  type="button"
                  size="xs"
                  onClick={handleStopAndLogTimer}
                  disabled={submittingTime}
                  variant="destructive"
                  className="text-xs"
                >
                  {submittingTime ? 'Logging…' : 'Stop & Log'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={cancelTimer}
                  className="text-xs text-muted-foreground"
                >
                  Cancel
                </Button>
              </div>
            ) : activeTimer ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                  Timing &quot;{activeTimer.taskTitle.slice(0, 15)}…&quot; ({formatStopwatch(elapsedSeconds)})
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => startTimer(task, projectId)}
                  className="text-xs text-brand"
                >
                  Switch timer to this task
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => startTimer(task, projectId)}
                className="text-brand"
              >
                <Clock size={14} /> Start Timer
              </Button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowLogForm((prev) => !prev)}
            >
              <Plus size={14} /> {showLogForm ? 'Hide Log' : 'Manual Log'}
            </Button>
            {timeLogs.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setShowLogsList((prev) => !prev)}
                aria-expanded={showLogsList}
                className="text-xs font-normal text-muted-foreground"
              >
                {timeLogs.length} logs {showLogsList ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              </Button>
            )}
          </div>
        </div>

        {/* Manual Log Inputs Form */}
        {showLogForm && (
          <Card size="sm" className="block ring-0" style={{ marginTop: 12, padding: 12, background: 'var(--color-bg)', borderRadius: 8, border: '1px solid var(--color-border)' }}>
            <div style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
              {[15, 30, 45, 60, 120].map((quickMins) => (
                <Button
                  key={quickMins}
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => setManualMinutes(quickMins.toString())}
                  aria-pressed={manualMinutes === quickMins.toString()}
                  className="text-xs font-normal"
                  style={{
                    background: manualMinutes === quickMins.toString() ? 'var(--color-primary-soft)' : undefined,
                    borderColor: manualMinutes === quickMins.toString() ? 'var(--color-primary)' : undefined,
                    color: manualMinutes === quickMins.toString() ? 'var(--color-primary)' : 'var(--color-text-muted)',
                  }}
                >
                  +{formatMinutes(quickMins)}
                </Button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <Input
                type="number"
                min={1}
                placeholder="Minutes (e.g. 45)"
                value={manualMinutes}
                onChange={(e) => setManualMinutes(e.target.value)}
                className="w-[9.2857rem] shrink-0"
              />
              <Input
                type="text"
                placeholder="Work description / note…"
                value={manualDesc}
                onChange={(e) => setManualDesc(e.target.value)}
                className="flex-1"
              />
              <Button
                type="button"
                disabled={submittingTime || !manualMinutes || parseInt(manualMinutes, 10) <= 0}
                onClick={() => handleLogManualTime(parseInt(manualMinutes, 10), manualDesc.trim())}
                variant="outline"
              >
                {submittingTime ? 'Logging…' : 'Log'}
              </Button>
            </div>
          </Card>
        )}

        {/* Time Logs History List */}
        {showLogsList && timeLogs.length > 0 && (
          <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 150, overflowY: 'auto' }}>
            {timeLogs.map((tl: TimeLog, i: number) => {
              const tlUser = typeof tl.user === 'object' ? tl.user : members.find((m) => m.user._id === String(tl.user))?.user;
              const name = tlUser?.name || 'Member';
              return (
                <div
                  key={tl._id || i}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: 'var(--color-bg)',
                    border: '1px solid var(--color-border)',
                    fontSize: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontWeight: 500, color: 'var(--color-text)' }}>{name}</span>
                    {tl.description && (
                      <span style={{ color: 'var(--color-text-muted)' }}>— {tl.description}</span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--color-text-muted)' }}>
                    <span style={{ color: 'var(--color-primary)', fontWeight: 600 }}>{formatMinutes(tl.minutes)}</span>
                    <span style={{ fontSize: 12 }}>{new Date(tl.loggedAt).toLocaleDateString('en-IN')}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Subtasks Checklist Section */}
      <Card className="block ring-0" style={{ marginBottom: 24, padding: 16, background: 'var(--color-surface)', borderRadius: 12, border: '1px solid var(--color-border)', boxShadow: 'none' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckSquare size={16} color="var(--color-primary)" />
            Subtask Checklist {taskChecklist.length > 0 && `(${taskChecklist.filter(c => c.completed).length}/${taskChecklist.length})`}
          </span>
          {taskChecklist.length > 0 && (
            <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
              {Math.round((taskChecklist.filter(c => c.completed).length / taskChecklist.length) * 100)}% done
            </span>
          )}
        </div>

        {/* Progress bar */}
        {taskChecklist.length > 0 && (
          <Progress
            value={Math.round((taskChecklist.filter(c => c.completed).length / taskChecklist.length) * 100)}
            className={`mb-3 [&_[data-slot=progress-track]]:rounded-[2px] [&_[data-slot=progress-track]]:bg-[var(--color-neutral-soft)] [&_[data-slot=progress-indicator]]:duration-300 ${taskChecklist.every(c => c.completed) ? '[&_[data-slot=progress-indicator]]:bg-[var(--color-success)]' : '[&_[data-slot=progress-indicator]]:bg-[var(--color-primary)]'}`}
          />
        )}

        {/* Existing subtasks */}
        {taskChecklist.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: canManageChecklist ? 12 : 0 }}>
            {taskChecklist.map((item, idx) => (
              <div
                key={item._id || idx}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '8px 12px',
                  background: 'var(--color-bg)',
                  borderRadius: 8,
                  border: '1px solid var(--color-border)',
                }}
              >
                <Checkbox
                  checked={item.completed}
                  disabled={!canManageChecklist}
                  onCheckedChange={() => handleToggleChecklist(idx)}
                  aria-label={item.title}
                  style={{ cursor: canManageChecklist ? 'pointer' : 'default' }}
                />
                <span
                  style={{
                    flex: 1,
                    fontSize: 14,
                    color: item.completed ? 'var(--color-text-muted)' : 'var(--color-text)',
                    textDecoration: item.completed ? 'line-through' : 'none',
                    lineHeight: 1.4,
                  }}
                >
                  {item.title}
                </span>
                {canManageChecklist && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => handleRemoveChecklist(idx)}
                    className="text-muted-foreground hover:bg-danger-soft hover:text-danger-strong"
                    title="Remove subtask"
                    aria-label="Remove subtask"
                  >
                    <X size={14} />
                  </Button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p style={{ fontSize: 12, color: 'var(--color-text-muted)', marginBottom: canManageChecklist ? 12 : 0 }}>
            No subtasks yet. {canManageChecklist ? 'Add your first subtask checklist item below:' : ''}
          </p>
        )}

        {/* Add subtask input */}
        {canManageChecklist && (
          <div style={{ display: 'flex', gap: 8 }}>
            <Input
              type="text"
              placeholder="Add subtask checklist item…"
              value={newChecklistText}
              onChange={(e) => setNewChecklistText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddChecklist();
                }
              }}
              className="flex-1"
            />
            <Button
              type="button"
              variant="outline"
              onClick={handleAddChecklist}
            >
              + Add
            </Button>
          </div>
        )}
      </Card>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, paddingTop: 4 }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <MessageSquare size={16} color="var(--color-primary)" />
          Discussion
        </span>
      </div>

      {/* Comment list */}
      <div
        ref={commentListRef}
        style={{ maxHeight: 320, overflowY: 'auto', marginBottom: 16, paddingRight: 8, display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        {comments.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 16px', background: 'var(--color-bg)', borderRadius: 12, border: '1px dashed var(--color-border)' }}>
            <div style={{ width: 40, height: 40, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 8px' }}>
              <MessageSquare size={32} color="var(--color-text-muted)" />
            </div>
            <p style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', marginBottom: 4 }}>
              No comments yet
            </p>
            <p style={{ fontSize: 14, color: 'var(--color-text-muted)', maxWidth: 300, margin: '0 auto' }}>
              Share updates, discuss blockers, or ask questions with your team.
            </p>
          </div>
        ) : (
          comments.map((c) => {
            const author = getAuthorInfo(c);
            const isMe = author.isMe;
            const canManage = isMe || myRole === 'admin';
            const userInitial = author.initial;

            // System activity & audit trail event
            if (c.type === 'activity') {
              return (
                <div
                  key={c._id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: 'var(--color-bg)',
                    borderLeft: '2px solid var(--color-primary)',
                    fontSize: 12,
                  }}
                >
                  <Avatar className="size-6 after:hidden">
                    {author.avatar && (
                      <AvatarImage src={author.avatar} alt={author.name} className="border border-border" />
                    )}
                    <AvatarFallback className="bg-[var(--color-neutral-soft)] text-xs font-semibold text-heading">
                      {userInitial}
                    </AvatarFallback>
                  </Avatar>
                  <span style={{ color: 'var(--color-text-muted)', flex: 1 }}>
                    <strong style={{ color: 'var(--color-text)', fontWeight: 500 }}>{author.name}</strong>{' '}
                    {c.text}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--color-text-muted)', flexShrink: 0 }}>
                    <Clock size={12} color="var(--color-text-muted)" style={{ flexShrink: 0 }} />
                    <span>{formatTimeAgo(c.createdAt)}</span>
                  </div>
                </div>
              );
            }

            return (
              <Card
                key={c._id}
                className="flex-row ring-0"
                style={{
                  display: 'flex',
                  gap: 12,
                  padding: 16,
                  borderRadius: 12,
                  background: isMe ? 'var(--color-bg)' : 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  boxShadow: 'none',
                }}
              >
                {/* Avatar */}
                <Avatar
                  className="size-8 after:hidden"
                >
                  {author.avatar && <AvatarImage src={author.avatar} alt={author.name} />}
                  <AvatarFallback
                    className="text-sm font-semibold"
                    style={{
                      background: isMe ? 'var(--color-primary)' : 'var(--color-neutral-soft)',
                      color: isMe ? '#fff' : 'var(--color-heading)',
                    }}
                  >
                    {userInitial}
                  </AvatarFallback>
                </Avatar>

                {/* Content */}
                <div style={{ flex: 1, overflow: 'hidden' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--color-text)' }}>
                        {author.name} {isMe && <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--color-text-muted)' }}>(you)</span>}
                      </span>
                      <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                        {formatTimeAgo(c.createdAt)}
                        {c.editedAt && ' • edited'}
                      </span>
                    </div>

                    {canManage && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        {isMe && editingCommentId !== c._id && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => startEditing(c)}
                            className="text-muted-foreground hover:bg-[var(--color-primary-soft)] hover:text-brand"
                            title="Edit comment"
                            aria-label="Edit comment"
                          >
                            <Pencil size={14} />
                          </Button>
                        )}
                        {confirmDeleteId === c._id ? (
                          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                            <Button
                              type="button"
                              variant="destructive"
                              size="xs"
                              onClick={() => deleteComment(c._id)}
                              className="text-xs"
                            >
                              Delete?
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-xs text-muted-foreground"
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => setConfirmDeleteId(c._id)}
                            className="text-danger hover:bg-danger-soft hover:text-danger-strong"
                            title="Delete comment"
                            aria-label="Delete comment"
                          >
                            <Trash2 size={14} />
                          </Button>
                        )}
                      </div>
                    )}
                  </div>

                  {editingCommentId === c._id ? (
                    <div style={{ marginTop: 8 }}>
                      <Textarea
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        rows={3}
                        className="field-sizing-fixed resize-y"
                        style={{ fontSize: 14, marginBottom: 8 }}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setEditingCommentId(null);
                          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) saveEdit(c._id);
                        }}
                      />
                      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                        <Button type="button" variant="outline" size="sm" onClick={() => setEditingCommentId(null)}>
                          Cancel
                        </Button>
                        <Button type="button" size="sm" onClick={() => saveEdit(c._id)}>
                          Save changes
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="comment-markdown">
                      <ReactMarkdown
                        components={{
                          a: ({ href, children }) => (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                background: 'var(--color-primary-soft)',
                                color: 'var(--color-primary)',
                                padding: '2px 8px',
                                borderRadius: 999,
                                textDecoration: 'none',
                                fontSize: '0.9em',
                                wordBreak: 'break-all',
                              }}
                            >
                              <ExternalLink size={12} />
                              <span>{children}</span>
                            </a>
                          ),
                        }}
                      >
                        {c.text.replace(/(?<!\(|\[)(https?:\/\/[^\s<]+[^<.,:;"')\]\s])/g, '[$1]($1)')}
                      </ReactMarkdown>
                    </div>
                  )}
                  {editingCommentId !== c._id && (
                    <div style={{ marginTop: 6 }}>
                      <KudosButton
                        projectId={projectId}
                        targetType="comment"
                        targetId={task._id}
                        commentId={c._id}
                        kudos={kudos.filter((k) => k.targetType === 'comment' && k.commentId === c._id)}
                        currentUserId={currentUserId}
                        recipientIds={author.id ? [author.id] : []}
                        onAdded={addKudos}
                        onRemoved={removeKudos}
                      />
                    </div>
                  )}
                </div>
              </Card>
            );
          })
        )}
      </div>

      {/* Quick reaction chips */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        {QUICK_REACTIONS.map((item) => (
          <Button
            key={item.label}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setText((prev) => (prev ? `${prev} ${item.text}` : item.text))}
            className="rounded-full text-xs font-normal text-muted-foreground hover:bg-[var(--color-bg)] hover:text-foreground"
          >
            {item.label}
          </Button>
        ))}
      </div>

      {/* New comment form */}
      <form onSubmit={send} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ position: 'relative' }}>
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write a comment or markdown note… (⌘ + Enter to send)"
            rows={3}
            maxLength={1000}
            className="field-sizing-fixed resize-none"
            style={{ fontSize: 14, padding: '8px 12px', lineHeight: 1.5 }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                send();
              }
            }}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
            {text.length}/1000 • Markdown supported
          </span>
          <Button
            type="submit"
            disabled={sending || !text.trim()}
          >
            {sending ? (
              'Sending…'
            ) : (
              <>
                Comment <CornerDownLeft size={14} />
              </>
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
