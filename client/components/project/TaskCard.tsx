'use client';
import { useState } from 'react';
import { Task, TaskStatus, ChecklistItem } from '@/lib/api';
import { formatDue, isDueOverdue } from '@/lib/timezone';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { PRIORITY_COLORS, formatMinutes, getTaskAssignees } from './projectShared';
import {
  GripVertical,
  CheckSquare,
  ChevronUp,
  ChevronDown,
  Clock,
  MessageSquare,
  Pencil,
  Trash2,
} from 'lucide-react';

export interface TaskCardProps {
  task: Task;
  myRole: 'admin' | 'member';
  currentUserId?: string;
  onStatusChange: (taskId: string, status: TaskStatus) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onOpenComments: (task: Task) => void;
  onUpdateChecklist?: (taskId: string, checklist: ChecklistItem[]) => void;
}

export default function TaskCard({
  task,
  myRole,
  currentUserId,
  onStatusChange,
  onEdit,
  onDelete,
  onOpenComments,
  onUpdateChecklist,
}: TaskCardProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [showChecklist, setShowChecklist] = useState(false);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const isOverdue = isDueOverdue(task);
  const pColor = PRIORITY_COLORS[task.priority] || 'var(--accent-primary)';
  const assignees = getTaskAssignees(task);
  const isAssignedToMe = currentUserId ? (assignees.length === 0 || assignees.some((u) => u._id === currentUserId)) : true;
  const canUpdateStatus = myRole === 'admin' || isAssignedToMe;

  return (
    <Card
      className="glass-panel block gap-0 py-0 ring-0"
      draggable={canUpdateStatus}
      onDragStart={(e) => {
        if (!canUpdateStatus) return;
        e.dataTransfer.setData('text/plain', task._id);
        e.dataTransfer.setData('source-status', task.status);
        e.dataTransfer.effectAllowed = 'move';
        setIsDragging(true);
      }}
      onDragEnd={() => setIsDragging(false)}
      style={{
        padding: 16,
        marginBottom: 16,
        borderRadius: 12,
        boxShadow: 'var(--shadow-card)',
        transition: 'border-color 0.15s ease, opacity 0.15s ease',
        position: 'relative',
        overflow: 'hidden',
        cursor: canUpdateStatus ? (isDragging ? 'grabbing' : 'grab') : 'default',
        opacity: isDragging ? 0.35 : 1,
        borderColor: isDragging ? 'var(--color-primary)' : 'var(--color-border)',
      }}
      onMouseEnter={(e) => {
        if (isDragging) return;
        e.currentTarget.style.borderColor = '#CBD5E1';
      }}
      onMouseLeave={(e) => {
        if (isDragging) return;
        e.currentTarget.style.borderColor = 'var(--color-border)';
      }}
    >
      {/* Priority indicator line at the left */}
      <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: 3, background: pColor }} />

      {/* Title + priority */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, flex: '1 1 160px', minWidth: 0 }}>
          {canUpdateStatus && (
            <span style={{ color: '#94A3B8', cursor: 'grab', display: 'flex', paddingTop: 2 }} title="Drag to move card">
              <GripVertical size={14} />
            </span>
          )}
          <span
            onClick={() => onOpenComments(task)}
            style={{ fontSize: 14, color: 'var(--color-text)', fontWeight: 500, lineHeight: 1.4, cursor: 'pointer' }}
            onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--color-primary)')}
            onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--color-text)')}
            title="Click to view details & subtasks"
          >
            {task.title}
          </span>
        </div>
        <Badge variant="outline" className={`badge badge-${task.priority}`}>{task.priority}</Badge>
      </div>

      {/* Agile Sprints & Feature Modules badges */}
      {(task.cycle || task.module) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
          {task.cycle && (
            <Badge
              variant="outline"
              style={{
                fontSize: 12,
                fontWeight: 500,
                padding: '2px 10px',
                borderRadius: 999,
                background: 'var(--color-warning-bg)',
                color: 'var(--color-warning-text)',
                border: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
              title="Assigned Sprint Cycle"
            >
              <span>⚡</span>
              {typeof task.cycle === 'object' && task.cycle ? task.cycle.name : 'Cycle'}
            </Badge>
          )}
          {task.module && (
            <Badge
              variant="outline"
              style={{
                fontSize: 12,
                fontWeight: 500,
                padding: '2px 10px',
                borderRadius: 999,
                background: 'var(--color-primary-soft)',
                color: 'var(--color-primary)',
                border: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
              title="Feature Module"
            >
              <span>📦</span>
              {typeof task.module === 'object' && task.module ? task.module.name : 'Module'}
            </Badge>
          )}
        </div>
      )}

      {/* Tags chips */}
      {task.tags && task.tags.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          {task.tags.map((tag) => (
            <Badge
              key={tag}
              variant="outline"
              style={{
                fontSize: 12,
                fontWeight: 500,
                padding: '2px 10px',
                borderRadius: 999,
                background: 'var(--color-neutral-soft)',
                color: 'var(--color-neutral-text)',
                border: 'none',
              }}
            >
              #{tag}
            </Badge>
          ))}
        </div>
      )}

      {/* Description */}
      {task.description && (
        <p style={{ fontSize: 12, color: 'var(--color-text-muted)', marginBottom: 12, lineHeight: 1.5 }}>
          {task.description.slice(0, 90)}{task.description.length > 90 ? '…' : ''}
        </p>
      )}

      {/* Checklist / Subtasks progress & list */}
      {task.checklist && task.checklist.length > 0 && (
        (() => {
          const total = task.checklist.length;
          const doneCount = task.checklist.filter((item) => item.completed).length;
          const pct = Math.round((doneCount / total) * 100);
          return (
            <Card size="sm" className="mb-3 block gap-0 rounded-[0.5714rem] border border-line bg-page px-3 py-2 ring-0">
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  setShowChecklist((prev) => !prev);
                }}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: showChecklist ? 8 : 4, fontSize: 12, cursor: 'pointer', userSelect: 'none' }}
                title="Click to expand/collapse subtasks"
              >
                <span style={{ color: doneCount === total ? 'var(--color-success-text)' : 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: 4, fontWeight: 500 }}>
                  <CheckSquare size={12} color={doneCount === total ? 'var(--color-success)' : 'var(--color-primary)'} />
                  {doneCount}/{total} subtasks
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--color-text-muted)' }}>
                  <span>{pct}%</span>
                  {showChecklist ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </span>
              </div>
              <Progress
                value={pct}
                className={`[&_[data-slot=progress-track]]:h-[0.2143rem] [&_[data-slot=progress-track]]:rounded-[2px] [&_[data-slot=progress-track]]:bg-[var(--color-neutral-soft)] [&_[data-slot=progress-indicator]]:duration-300 ${doneCount === total ? '[&_[data-slot=progress-indicator]]:bg-success' : '[&_[data-slot=progress-indicator]]:bg-brand'}`}
              />

              {showChecklist && (
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 8, borderTop: '1px solid var(--color-border)' }}>
                  {task.checklist.map((item, idx) => (
                    <Label
                      key={item._id || idx}
                      onClick={(e) => e.stopPropagation()}
                      className="font-normal"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        fontSize: 12,
                        color: item.completed ? 'var(--color-text-muted)' : 'var(--color-text)',
                        cursor: canUpdateStatus ? 'pointer' : 'default',
                        textDecoration: item.completed ? 'line-through' : 'none',
                        transition: 'color 0.2s',
                      }}
                    >
                      <Checkbox
                        checked={item.completed}
                        disabled={!canUpdateStatus}
                        onCheckedChange={(_checked, details) => {
                          details.event.stopPropagation();
                          if (!canUpdateStatus) return;
                          const nextChecklist = task.checklist!.map((c, i) =>
                            i === idx ? { ...c, completed: !c.completed } : c
                          );
                          onUpdateChecklist?.(task._id, nextChecklist);
                        }}
                        className="size-3.5"
                        style={{ cursor: canUpdateStatus ? 'pointer' : 'default' }}
                      />
                      <span style={{ flex: 1, wordBreak: 'break-word', lineHeight: 1.3 }}>
                        {item.title}
                      </span>
                    </Label>
                  ))}

                  {canUpdateStatus && (
                    <div style={{ marginTop: 4, display: 'flex', gap: 8 }} onClick={(e) => e.stopPropagation()}>
                      <Input
                        type="text"
                        placeholder="Add subtask…"
                        value={newSubtaskTitle}
                        onChange={(e) => setNewSubtaskTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const val = newSubtaskTitle.trim();
                            if (!val) return;
                            const nextChecklist = [...(task.checklist || []), { title: val, completed: false }];
                            onUpdateChecklist?.(task._id, nextChecklist);
                            setNewSubtaskTitle('');
                          }
                        }}
                        className="h-7 flex-1 rounded-md px-2 py-1 text-xs md:text-xs"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-xs"
                        onClick={() => {
                          const val = newSubtaskTitle.trim();
                          if (!val) return;
                          const nextChecklist = [...(task.checklist || []), { title: val, completed: false }];
                          onUpdateChecklist?.(task._id, nextChecklist);
                          setNewSubtaskTitle('');
                        }}
                        className="text-xs"
                        aria-label="Add subtask"
                      >
                        +
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </Card>
          );
        })()
      )}

      {/* Assignees + due date */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
        {assignees.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              {assignees.slice(0, 3).map((u, i) => (
                <Avatar
                  key={u._id || i}
                  title={u.name}
                  className="size-6 overflow-hidden border-2 border-white after:hidden"
                  style={{ marginLeft: i > 0 ? -8 : 0 }}
                >
                  {u.avatar && <AvatarImage src={u.avatar} alt={u.name} />}
                  <AvatarFallback
                    className="text-xs font-semibold text-white"
                    style={{ background: 'var(--color-primary)' }}
                  >
                    {u.name?.[0]?.toUpperCase()}
                  </AvatarFallback>
                </Avatar>
              ))}
              {assignees.length > 3 && (
                <div
                  title={assignees.slice(3).map((u) => u.name).join(', ')}
                  style={{
                    width: 24, height: 24, borderRadius: '50%',
                    background: 'var(--color-neutral-soft)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 12, color: 'var(--color-heading)', fontWeight: 600,
                    marginLeft: -8,
                    border: '2px solid var(--color-surface)',
                  }}
                >
                  +{assignees.length - 3}
                </div>
              )}
            </div>
            <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
              {assignees.length === 1
                ? assignees[0].name.split(' ')[0]
                : `${assignees.length} assigned`}
            </span>
          </div>
        )}
        {task.dueDate && (
          <span suppressHydrationWarning title={formatDue(task).detail} style={{ fontSize: 12, fontWeight: 500, color: isOverdue ? 'var(--color-danger)' : 'var(--color-text-muted)' }}>
            {isOverdue ? '⚠ ' : ''}{formatDue(task).short}
          </span>
        )}
        {Boolean((task.loggedMinutes && task.loggedMinutes > 0) || (task.estimatedHours && task.estimatedHours > 0)) && (
          <Badge
            variant="outline"
            onClick={() => onOpenComments(task)}
            style={{
              fontSize: 12,
              fontWeight: 500,
              padding: '2px 10px',
              borderRadius: 999,
              background: 'var(--color-primary-soft)',
              color: 'var(--color-primary)',
              border: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              cursor: 'pointer',
            }}
            title={`Time Logged: ${formatMinutes(task.loggedMinutes || 0)}${task.estimatedHours ? ` / Estimated: ${task.estimatedHours}h` : ''}`}
          >
            <Clock size={11} />
            {formatMinutes(task.loggedMinutes || 0)}{task.estimatedHours ? ` / ${task.estimatedHours}h` : ''}
          </Badge>
        )}
      </div>

      {/* Status + actions */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, borderTop: '1px solid var(--color-border)', paddingTop: 12 }}>
        <NativeSelect
          size="sm"
          value={task.status}
          disabled={!canUpdateStatus}
          onChange={(e) => onStatusChange(task._id, e.target.value as TaskStatus)}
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

        <div style={{ display: 'flex', gap: 4 }}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onOpenComments(task)}
            className="gap-1.5 px-2 text-muted-foreground hover:text-foreground"
            title="Subtasks & details"
          >
            <CheckSquare size={14} color={task.checklist && task.checklist.length > 0 ? 'var(--color-primary)' : 'var(--color-text-muted)'} />
            {task.checklist && task.checklist.length > 0 && (
              <span style={{ fontSize: 12 }}>
                {task.checklist.filter(c => c.completed).length}/{task.checklist.length}
              </span>
            )}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => onOpenComments(task)}
            className="gap-1.5 px-2 text-muted-foreground hover:text-foreground"
            title="Comments"
          >
            <MessageSquare size={14} />
            {task.comments?.length > 0 && (
              <span style={{ fontSize: 12 }}>{task.comments.length}</span>
            )}
          </Button>

          {myRole === 'admin' && (
            <>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => onEdit(task)}
                className="text-muted-foreground hover:bg-primary/10 hover:text-brand"
                title="Edit task"
              >
                <Pencil size={14} />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => onDelete(task)}
                className="text-muted-foreground hover:bg-danger-soft hover:text-danger"
                title="Delete task"
              >
                <Trash2 size={14} />
              </Button>
            </>
          )}
        </div>
      </div>
    </Card>
  );
}
