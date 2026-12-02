'use client';
import { useEffect, useState, useRef, FormEvent } from 'react';
import { useAuth } from '@/lib/auth-context';
import { tasksApi } from '@/lib/api';
import type { Task, TaskStatus, Comment, ChecklistItem, TimeLog, ProjectMember, Cycle, Module } from '@/lib/api';
import { useTimer } from '@/lib/timer-context';
import { useToast } from '@/components/Toast';
import Modal from '@/components/Model';
import { formatTimeAgo } from '@/lib/format';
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
    setTaskCycle(newCycleId);
    try {
      const res = await tasksApi.update(projectId, task._id, { cycle: newCycleId || null });
      toast('Sprint cycle updated', 'success');
      if (onTaskUpdate && res.task) onTaskUpdate(res.task);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to update cycle', 'error');
    }
  };

  const handleModuleUpdate = async (newModuleId: string) => {
    setTaskModule(newModuleId);
    try {
      const res = await tasksApi.update(projectId, task._id, { module: newModuleId || null });
      toast('Feature module updated', 'success');
      if (onTaskUpdate && res.task) onTaskUpdate(res.task);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to update module', 'error');
    }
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
    setTaskStatus(newStatus);
    if (onStatusChange) onStatusChange(task._id, newStatus);
    try {
      const res = await tasksApi.update(projectId, task._id, { status: newStatus });
      if (res.success && res.task) {
        if (onTaskUpdate) onTaskUpdate(res.task);
        toast(`Task moved to ${STATUS_COLS.find((c) => c.key === newStatus)?.label || newStatus}`);
      }
    } catch {
      toast('Failed to update status', 'error');
    }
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
    setTaskChecklist(updated);
    if (onChecklistUpdate) onChecklistUpdate(task._id, updated);
    try {
      await tasksApi.update(projectId, task._id, { checklist: updated });
      const completedCount = updated.filter((c) => c.completed).length;
      if (completedCount === updated.length && updated.length > 0) {
        toast('All subtasks completed! 🎉', 'success');
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to update subtask', 'error');
    }
  };

  const handleAddChecklist = async () => {
    const trimmed = newChecklistText.trim();
    if (!trimmed) return;
    const updated = [...taskChecklist, { title: trimmed, completed: false }];
    setTaskChecklist(updated);
    setNewChecklistText('');
    if (onChecklistUpdate) onChecklistUpdate(task._id, updated);
    try {
      await tasksApi.update(projectId, task._id, { checklist: updated });
      toast('Subtask added', 'success');
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to add subtask', 'error');
    }
  };

  const handleRemoveChecklist = async (idx: number) => {
    const updated = taskChecklist.filter((_, i) => i !== idx);
    setTaskChecklist(updated);
    if (onChecklistUpdate) onChecklistUpdate(task._id, updated);
    try {
      await tasksApi.update(projectId, task._id, { checklist: updated });
      toast('Subtask removed', 'success');
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to remove subtask', 'error');
    }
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
    setComments(newComments);
    onCommentsUpdateRef.current?.(task._id, newComments);
    setText('');
    setSending(true);
    requestAnimationFrame(scrollCommentListToBottom);

    try {
      const res = await tasksApi.addComment(projectId, task._id, { text: trimmed });
      if (res.success && res.comment) {
        const finalComments = newComments.map((c) => (c._id === tempId ? res.comment : c));
        setComments(finalComments);
        if (onCommentsUpdate) onCommentsUpdate(task._id, finalComments);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to add comment', 'error');
      // Rollback
      const reverted = comments.filter((c) => c._id !== tempId);
      setComments(reverted);
      if (onCommentsUpdate) onCommentsUpdate(task._id, reverted);
      setText(trimmed);
    } finally {
      setSending(false);
    }
  };

  const deleteComment = async (commentId: string) => {
    const prevComments = comments;
    const filtered = comments.filter((c) => c._id !== commentId);
    setComments(filtered);
    if (onCommentsUpdate) onCommentsUpdate(task._id, filtered);
    setConfirmDeleteId(null);

    try {
      await tasksApi.deleteComment(projectId, task._id, commentId);
      toast('Comment deleted');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to delete comment', 'error');
      setComments(prevComments);
      if (onCommentsUpdate) onCommentsUpdate(task._id, prevComments);
    }
  };

  const startEditing = (comment: Comment) => {
    setEditingCommentId(comment._id);
    setEditText(comment.text);
  };

  const saveEdit = async (commentId: string) => {
    const trimmed = editText.trim();
    if (!trimmed) return;
    const prevComments = comments;
    const updated = comments.map((c) =>
      c._id === commentId ? { ...c, text: trimmed, editedAt: new Date().toISOString() } : c
    );
    setComments(updated);
    if (onCommentsUpdate) onCommentsUpdate(task._id, updated);
    setEditingCommentId(null);

    try {
      await tasksApi.updateComment(projectId, task._id, commentId, { text: trimmed });
      toast('Comment updated');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update comment', 'error');
      setComments(prevComments);
      if (onCommentsUpdate) onCommentsUpdate(task._id, prevComments);
    }
  };

  return (
    <Modal title={`Task Details & Discussion — ${task.title}`} onClose={onClose} width={580}>
      {/* Task preview header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingBottom: 14, marginBottom: 14, borderBottom: '1px solid rgba(255,255,255,0.06)', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className={`badge badge-${task.priority}`}>{task.priority}</span>
          <select
            value={taskStatus}
            disabled={!canManageChecklist}
            onChange={(e) => handleStatusUpdate(e.target.value as TaskStatus)}
            style={{
              fontSize: 12,
              padding: '4px 10px',
              borderRadius: 8,
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.08)',
              color: 'var(--text-primary)',
              fontFamily: 'Outfit, sans-serif',
              cursor: canManageChecklist ? 'pointer' : 'not-allowed',
            }}
          >
            <option value="backlog">Backlog</option>
            <option value="todo">To Do</option>
            <option value="in_progress">In Progress</option>
            <option value="in_review">In Review</option>
            <option value="done">Done</option>
            <option value="canceled">Canceled</option>
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginLeft: 'auto' }}>
          {task.dueDate && (
            <span style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif' }}>
              Due: {new Date(task.dueDate).toLocaleDateString()}
            </span>
          )}
          <span style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif' }}>
            {comments.length} {comments.length === 1 ? 'comment' : 'comments'}
          </span>
        </div>
      </div>

      {/* Agile Sprint & Feature Module Quick Selectors */}
      {(cycles.length > 0 || modules.length > 0) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14, padding: '10px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: 10, border: '1px solid rgba(255, 255, 255, 0.04)', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '1 1 180px', minWidth: 160 }}>
            <Zap size={13} color="#facc15" />
            <span style={{ fontSize: 11, fontFamily: 'Outfit, sans-serif', color: 'var(--text-secondary)', fontWeight: 500 }}>Sprint:</span>
            {myRole === 'admin' ? (
              <select
                value={taskCycle}
                onChange={(e) => handleCycleUpdate(e.target.value)}
                style={{
                  fontSize: 11,
                  padding: '3px 8px',
                  borderRadius: 6,
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  color: taskCycle ? '#facc15' : 'var(--text-muted)',
                  fontFamily: 'Outfit, sans-serif',
                  cursor: 'pointer',
                  flex: 1,
                }}
              >
                <option value="">No Sprint (Backlog)</option>
                {cycles.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.status === 'current' ? '⚡ Active' : c.status})
                  </option>
                ))}
              </select>
            ) : (
              <span style={{ fontSize: 11, color: taskCycle ? '#facc15' : 'var(--text-muted)', fontFamily: 'Outfit, sans-serif', fontWeight: 500 }}>
                {cycles.find((c) => c._id === taskCycle)?.name || 'Backlog'}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '1 1 180px', minWidth: 160 }}>
            <Package size={13} color="#c084fc" />
            <span style={{ fontSize: 11, fontFamily: 'Outfit, sans-serif', color: 'var(--text-secondary)', fontWeight: 500 }}>Module:</span>
            {myRole === 'admin' ? (
              <select
                value={taskModule}
                onChange={(e) => handleModuleUpdate(e.target.value)}
                style={{
                  fontSize: 11,
                  padding: '3px 8px',
                  borderRadius: 6,
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  color: taskModule ? '#c084fc' : 'var(--text-muted)',
                  fontFamily: 'Outfit, sans-serif',
                  cursor: 'pointer',
                  flex: 1,
                }}
              >
                <option value="">No Module</option>
                {modules.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.name}
                  </option>
                ))}
              </select>
            ) : (
              <span style={{ fontSize: 11, color: taskModule ? '#c084fc' : 'var(--text-muted)', fontFamily: 'Outfit, sans-serif', fontWeight: 500 }}>
                {modules.find((m) => m._id === taskModule)?.name || 'None'}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Task description if present */}
      {task.description && (
        <div style={{ marginBottom: 16, padding: '10px 14px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: 10, border: '1px solid rgba(255, 255, 255, 0.04)' }}>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', fontFamily: 'Outfit, sans-serif', lineHeight: 1.5, margin: 0 }}>
            {task.description}
          </p>
        </div>
      )}

      {/* Time Tracking Section */}
      <div style={{ marginBottom: 18, padding: 14, background: 'rgba(255, 255, 255, 0.025)', borderRadius: 12, border: '1px solid rgba(255, 255, 255, 0.05)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <span style={{ fontSize: 12, fontFamily: 'Outfit, sans-serif', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Clock size={14} color="#38bdf8" />
            Time Tracking
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, fontFamily: 'Outfit, sans-serif', color: 'var(--text-primary)', fontWeight: 500 }}>
              {formatMinutes(loggedMinutes)}
              {estimatedHours > 0 ? ` / ${estimatedHours}h` : ''}
            </span>
            {estimatedHours > 0 && (
              <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif' }}>
                ({Math.round((loggedMinutes / (estimatedHours * 60)) * 100)}%)
              </span>
            )}
          </div>
        </div>

        {/* Progress bar */}
        {estimatedHours > 0 && (
          <div style={{ height: 4, background: 'rgba(255, 255, 255, 0.06)', borderRadius: 2, overflow: 'hidden', marginBottom: 12 }}>
            <div
              style={{
                height: '100%',
                width: `${Math.min(100, Math.round((loggedMinutes / (estimatedHours * 60)) * 100))}%`,
                background: loggedMinutes > estimatedHours * 60 ? '#f87171' : 'linear-gradient(90deg, #38bdf8, #818cf8)',
                transition: 'width 0.3s ease',
              }}
            />
          </div>
        )}

        {/* Actions row: Live stopwatch & Manual Log Time button */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          {/* Stopwatch Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {isCurrentTaskTiming ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)', padding: '4px 10px', borderRadius: 8 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444', boxShadow: '0 0 8px #ef4444' }} />
                <span style={{ fontFamily: 'monospace', fontSize: 13, color: '#f87171', fontWeight: 600 }}>
                  {formatStopwatch(elapsedSeconds)}
                </span>
                <button
                  type="button"
                  onClick={handleStopAndLogTimer}
                  disabled={submittingTime}
                  style={{
                    background: '#ef4444',
                    border: 'none',
                    color: '#fff',
                    fontSize: 11,
                    fontFamily: 'Outfit, sans-serif',
                    fontWeight: 600,
                    padding: '3px 8px',
                    borderRadius: 6,
                    cursor: 'pointer',
                  }}
                >
                  {submittingTime ? 'Logging…' : 'Stop & Log'}
                </button>
                <button
                  type="button"
                  onClick={cancelTimer}
                  style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 11 }}
                >
                  Cancel
                </button>
              </div>
            ) : activeTimer ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif' }}>
                  Timing &quot;{activeTimer.taskTitle.slice(0, 15)}…&quot; ({formatStopwatch(elapsedSeconds)})
                </span>
                <button
                  type="button"
                  onClick={() => startTimer(task, projectId)}
                  style={{
                    background: 'rgba(56, 189, 248, 0.1)',
                    border: '1px solid rgba(56, 189, 248, 0.25)',
                    color: '#38bdf8',
                    padding: '4px 8px',
                    borderRadius: 6,
                    fontSize: 11,
                    fontFamily: 'Outfit, sans-serif',
                    cursor: 'pointer',
                  }}
                >
                  Switch timer to this task
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => startTimer(task, projectId)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  background: 'rgba(56, 189, 248, 0.1)',
                  border: '1px solid rgba(56, 189, 248, 0.25)',
                  color: '#38bdf8',
                  padding: '5px 10px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontFamily: 'Outfit, sans-serif',
                  fontWeight: 500,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
              >
                <Clock size={13} /> Start Timer
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              onClick={() => setShowLogForm((prev) => !prev)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                color: 'var(--text-secondary)',
                padding: '5px 10px',
                borderRadius: 8,
                fontSize: 12,
                fontFamily: 'Outfit, sans-serif',
                cursor: 'pointer',
              }}
            >
              <Plus size={13} /> {showLogForm ? 'Hide Log' : 'Manual Log'}
            </button>
            {timeLogs.length > 0 && (
              <button
                type="button"
                onClick={() => setShowLogsList((prev) => !prev)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  fontSize: 11,
                  fontFamily: 'Outfit, sans-serif',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                {timeLogs.length} logs {showLogsList ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
              </button>
            )}
          </div>
        </div>

        {/* Manual Log Inputs Form */}
        {showLogForm && (
          <div style={{ marginTop: 12, padding: 12, background: 'rgba(255, 255, 255, 0.02)', borderRadius: 8, border: '1px solid rgba(255, 255, 255, 0.04)' }}>
            <div style={{ display: 'flex', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
              {[15, 30, 45, 60, 120].map((quickMins) => (
                <button
                  key={quickMins}
                  type="button"
                  onClick={() => setManualMinutes(quickMins.toString())}
                  style={{
                    background: manualMinutes === quickMins.toString() ? 'rgba(56, 189, 248, 0.2)' : 'rgba(255, 255, 255, 0.03)',
                    border: manualMinutes === quickMins.toString() ? '1px solid #38bdf8' : '1px solid rgba(255, 255, 255, 0.06)',
                    color: manualMinutes === quickMins.toString() ? '#38bdf8' : 'var(--text-secondary)',
                    padding: '3px 8px',
                    borderRadius: 6,
                    fontSize: 11,
                    fontFamily: 'Outfit, sans-serif',
                    cursor: 'pointer',
                  }}
                >
                  +{formatMinutes(quickMins)}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="number"
                min={1}
                placeholder="Minutes (e.g. 45)"
                value={manualMinutes}
                onChange={(e) => setManualMinutes(e.target.value)}
                style={{ width: 130, fontSize: 12, padding: '6px 10px' }}
              />
              <input
                type="text"
                placeholder="Work description / note…"
                value={manualDesc}
                onChange={(e) => setManualDesc(e.target.value)}
                style={{ flex: 1, fontSize: 12, padding: '6px 10px' }}
              />
              <button
                type="button"
                className="btn-primary"
                disabled={submittingTime || !manualMinutes || parseInt(manualMinutes, 10) <= 0}
                onClick={() => handleLogManualTime(parseInt(manualMinutes, 10), manualDesc.trim())}
                style={{ fontSize: 12, padding: '0 12px' }}
              >
                {submittingTime ? 'Logging…' : 'Log'}
              </button>
            </div>
          </div>
        )}

        {/* Time Logs History List */}
        {showLogsList && timeLogs.length > 0 && (
          <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 150, overflowY: 'auto' }}>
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
                    padding: '6px 10px',
                    borderRadius: 6,
                    background: 'rgba(255, 255, 255, 0.015)',
                    border: '1px solid rgba(255, 255, 255, 0.03)',
                    fontSize: 12,
                    fontFamily: 'Outfit, sans-serif',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{name}</span>
                    {tl.description && (
                      <span style={{ color: 'var(--text-secondary)' }}>— {tl.description}</span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-muted)' }}>
                    <span style={{ color: '#38bdf8', fontWeight: 600 }}>{formatMinutes(tl.minutes)}</span>
                    <span style={{ fontSize: 11 }}>{new Date(tl.loggedAt).toLocaleDateString()}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Subtasks Checklist Section */}
      <div style={{ marginBottom: 20, padding: 14, background: 'rgba(255, 255, 255, 0.025)', borderRadius: 12, border: '1px solid rgba(255, 255, 255, 0.05)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <span style={{ fontSize: 12, fontFamily: 'Outfit, sans-serif', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <CheckSquare size={14} color="var(--accent-primary)" />
            Subtask Checklist {taskChecklist.length > 0 && `(${taskChecklist.filter(c => c.completed).length}/${taskChecklist.length})`}
          </span>
          {taskChecklist.length > 0 && (
            <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif' }}>
              {Math.round((taskChecklist.filter(c => c.completed).length / taskChecklist.length) * 100)}% done
            </span>
          )}
        </div>

        {/* Progress bar */}
        {taskChecklist.length > 0 && (
          <div style={{ height: 4, background: 'rgba(255, 255, 255, 0.06)', borderRadius: 2, overflow: 'hidden', marginBottom: 12 }}>
            <div
              style={{
                height: '100%',
                width: `${Math.round((taskChecklist.filter(c => c.completed).length / taskChecklist.length) * 100)}%`,
                background: taskChecklist.every(c => c.completed) ? '#4ade80' : 'var(--accent-primary)',
                transition: 'width 0.3s ease',
              }}
            />
          </div>
        )}

        {/* Existing subtasks */}
        {taskChecklist.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: canManageChecklist ? 10 : 0 }}>
            {taskChecklist.map((item, idx) => (
              <div
                key={item._id || idx}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '7px 10px',
                  background: 'rgba(255, 255, 255, 0.02)',
                  borderRadius: 8,
                  border: '1px solid rgba(255, 255, 255, 0.04)',
                }}
              >
                <input
                  type="checkbox"
                  checked={item.completed}
                  disabled={!canManageChecklist}
                  onChange={() => handleToggleChecklist(idx)}
                  style={{ width: 16, height: 16, cursor: canManageChecklist ? 'pointer' : 'default', accentColor: 'var(--accent-primary)' }}
                />
                <span
                  style={{
                    flex: 1,
                    fontSize: 13,
                    fontFamily: 'Outfit, sans-serif',
                    color: item.completed ? 'var(--text-muted)' : 'var(--text-primary)',
                    textDecoration: item.completed ? 'line-through' : 'none',
                    lineHeight: 1.4,
                  }}
                >
                  {item.title}
                </span>
                {canManageChecklist && (
                  <button
                    type="button"
                    onClick={() => handleRemoveChecklist(idx)}
                    style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 2, display: 'flex' }}
                    title="Remove subtask"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif', marginBottom: canManageChecklist ? 10 : 0 }}>
            No subtasks yet. {canManageChecklist ? 'Add your first subtask checklist item below:' : ''}
          </p>
        )}

        {/* Add subtask input */}
        {canManageChecklist && (
          <div style={{ display: 'flex', gap: 8 }}>
            <input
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
              style={{ flex: 1, fontSize: 12, padding: '7px 10px' }}
            />
            <button
              type="button"
              className="btn-secondary"
              onClick={handleAddChecklist}
              style={{ padding: '0 12px', fontSize: 12 }}
            >
              + Add
            </button>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, paddingTop: 4 }}>
        <span style={{ fontSize: 12, fontFamily: 'Outfit, sans-serif', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
          <MessageSquare size={14} color="var(--accent-primary)" />
          Discussion
        </span>
      </div>

      {/* Comment list */}
      <div
        ref={commentListRef}
        style={{ maxHeight: 320, overflowY: 'auto', marginBottom: 20, paddingRight: 6, display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        {comments.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 16px', background: 'rgba(255,255,255,0.015)', borderRadius: 12, border: '1px dashed var(--bg-border)' }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: 'rgba(129, 140, 248, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
              <MessageSquare size={22} color="var(--accent-primary)" />
            </div>
            <p style={{ fontFamily: 'Fraunces, serif', fontSize: 18, color: 'var(--text-primary)', marginBottom: 6 }}>
              No comments yet
            </p>
            <p style={{ fontFamily: 'Outfit, sans-serif', fontSize: 13, color: 'var(--text-muted)', maxWidth: 300, margin: '0 auto' }}>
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
                    gap: 10,
                    padding: '8px 14px',
                    borderRadius: 8,
                    background: 'rgba(255, 255, 255, 0.02)',
                    borderLeft: '2px solid var(--accent-primary)',
                    fontSize: 12,
                    fontFamily: 'Outfit, sans-serif',
                  }}
                >
                  {author.avatar ? (
                    <img
                      src={author.avatar}
                      alt={author.name}
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: '50%',
                        objectFit: 'cover',
                        flexShrink: 0,
                        border: '1px solid rgba(255, 255, 255, 0.1)',
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: '50%',
                        background: 'rgba(129, 140, 248, 0.2)',
                        color: 'var(--accent-primary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 10,
                        fontWeight: 600,
                        flexShrink: 0,
                      }}
                    >
                      {userInitial}
                    </div>
                  )}
                  <span style={{ color: 'var(--text-secondary)', flex: 1 }}>
                    <strong style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{author.name}</strong>{' '}
                    {c.text}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--text-muted)', flexShrink: 0 }}>
                    <Clock size={11} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                    <span>{formatTimeAgo(c.createdAt)}</span>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={c._id}
                style={{
                  display: 'flex',
                  gap: 14,
                  padding: 14,
                  borderRadius: 12,
                  background: isMe ? 'rgba(129, 140, 248, 0.04)' : 'rgba(255,255,255,0.02)',
                  border: isMe ? '1px solid rgba(129, 140, 248, 0.12)' : '1px solid rgba(255,255,255,0.04)',
                  transition: 'background 0.2s',
                }}
              >
                {/* Avatar */}
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: '50%',
                    flexShrink: 0,
                    background: isMe
                      ? 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))'
                      : 'linear-gradient(135deg, rgba(255,255,255,0.15), rgba(255,255,255,0.05))',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 13,
                    color: '#fff',
                    fontWeight: 600,
                    fontFamily: 'Outfit, sans-serif',
                    boxShadow: isMe ? '0 0 12px rgba(129, 140, 248, 0.3)' : 'none',
                    overflow: 'hidden',
                  }}
                >
                  {author.avatar ? (
                    <img
                      src={author.avatar}
                      alt={author.name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    userInitial
                  )}
                </div>

                {/* Content */}
                <div style={{ flex: 1, overflow: 'hidden' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'Outfit, sans-serif' }}>
                        {author.name} {isMe && <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--accent-primary)' }}>(you)</span>}
                      </span>
                      <span style={{ fontSize: 11, fontFamily: 'Outfit, sans-serif', color: 'var(--text-muted)' }}>
                        {formatTimeAgo(c.createdAt)}
                        {c.editedAt && ' • edited'}
                      </span>
                    </div>

                    {canManage && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        {isMe && editingCommentId !== c._id && (
                          <button
                            onClick={() => startEditing(c)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', padding: 4, borderRadius: 4, transition: 'all 0.2s' }}
                            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--accent-primary)'; e.currentTarget.style.background = 'rgba(129, 140, 248, 0.1)'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'transparent'; }}
                            title="Edit comment"
                          >
                            <Pencil size={13} />
                          </button>
                        )}
                        {confirmDeleteId === c._id ? (
                          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                            <button
                              onClick={() => deleteComment(c._id)}
                              style={{ background: 'rgba(239,68,68,0.2)', border: '1px solid rgba(239,68,68,0.4)', color: '#f87171', fontSize: 11, padding: '2px 8px', borderRadius: 4, cursor: 'pointer' }}
                            >
                              Delete?
                            </button>
                            <button
                              onClick={() => setConfirmDeleteId(null)}
                              style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', fontSize: 11, cursor: 'pointer' }}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmDeleteId(c._id)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', padding: 4, borderRadius: 4, transition: 'all 0.2s' }}
                            onMouseEnter={(e) => { e.currentTarget.style.color = '#f87171'; e.currentTarget.style.background = 'rgba(248, 113, 113, 0.1)'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'transparent'; }}
                            title="Delete comment"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {editingCommentId === c._id ? (
                    <div style={{ marginTop: 8 }}>
                      <textarea
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        rows={3}
                        style={{ width: '100%', resize: 'vertical', fontSize: 13, marginBottom: 8, padding: '8px 12px' }}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setEditingCommentId(null);
                          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) saveEdit(c._id);
                        }}
                      />
                      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                        <button className="btn-ghost" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setEditingCommentId(null)}>
                          Cancel
                        </button>
                        <button className="btn-primary" style={{ padding: '4px 12px', fontSize: 12 }} onClick={() => saveEdit(c._id)}>
                          Save changes
                        </button>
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
                                background: 'rgba(129, 140, 248, 0.1)',
                                color: '#a5b4fc',
                                padding: '2px 8px',
                                borderRadius: 6,
                                textDecoration: 'none',
                                border: '1px solid rgba(129, 140, 248, 0.25)',
                                fontSize: '0.9em',
                                wordBreak: 'break-all',
                              }}
                            >
                              <ExternalLink size={11} />
                              <span>{children}</span>
                            </a>
                          ),
                        }}
                      >
                        {c.text.replace(/(?<!\(|\[)(https?:\/\/[^\s<]+[^<.,:;"')\]\s])/g, '[$1]($1)')}
                      </ReactMarkdown>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Quick reaction chips */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        {QUICK_REACTIONS.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => setText((prev) => (prev ? `${prev} ${item.text}` : item.text))}
            style={{
              background: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.06)',
              borderRadius: 20,
              padding: '4px 10px',
              fontSize: 12,
              fontFamily: 'Outfit, sans-serif',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(129, 140, 248, 0.1)';
              e.currentTarget.style.color = 'var(--text-primary)';
              e.currentTarget.style.borderColor = 'rgba(129, 140, 248, 0.3)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.03)';
              e.currentTarget.style.color = 'var(--text-secondary)';
              e.currentTarget.style.borderColor = 'rgba(255,255,255,0.06)';
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* New comment form */}
      <form onSubmit={send} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ position: 'relative' }}>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write a comment or markdown note… (⌘ + Enter to send)"
            rows={3}
            maxLength={1000}
            style={{ width: '100%', resize: 'none', fontSize: 13, padding: '12px 14px', lineHeight: 1.5 }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                send();
              }
            }}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'DM Mono, monospace' }}>
            {text.length}/1000 • Markdown supported
          </span>
          <button
            type="submit"
            className="btn-primary"
            disabled={sending || !text.trim()}
            style={{ padding: '8px 18px', fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}
          >
            {sending ? (
              'Sending…'
            ) : (
              <>
                Comment <CornerDownLeft size={13} />
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
