'use client';

import { useEffect, useMemo, useState } from 'react';
import Modal from '@/components/Model';
import { Cycle, EstimateInsights, Module, ProjectMember, Task, TaskPriority, TaskStatus, tasksApi } from '@/lib/api';
import { getEstimateSuggestions } from '@/lib/estimateHint';
import { browserTimeZone, formatDue, tzShortName, zoneChoices } from '@/lib/timezone';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Calendar, Check, Clock, Lightbulb, Link2, Package, Trash2, Users, X, Zap } from 'lucide-react';
import { FieldLabel, PRIORITIES, TaskFormState } from './projectShared';

interface TaskFormModalProps {
  projectId: string;
  /** All tasks in the project, for the "Blocked by" picker. */
  projectTasks?: Task[];
  editingTask: Task | null;
  taskForm: TaskFormState;
  setTaskForm: React.Dispatch<React.SetStateAction<TaskFormState>>;
  cycles: Cycle[];
  modules: Module[];
  members: ProjectMember[];
  currentUserId: string;
  availableTags: string[];
  isTagDeleteMode: boolean;
  setIsTagDeleteMode: React.Dispatch<React.SetStateAction<boolean>>;
  newTagInput: string;
  setNewTagInput: (val: string) => void;
  newChecklistTitle: string;
  setNewChecklistTitle: (val: string) => void;
  saving: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  onDeleteTaglineFromDb: (tag: string) => void;
  onToggleTag: (tag: string) => void;
  onAddTag: (tag: string) => void;
  onRemoveTag: (tag: string) => void;
  onToggleChecklistItem: (idx: number) => void;
  onAddChecklistItem: () => void;
  onRemoveChecklistItem: (idx: number) => void;
}

export default function TaskFormModal({
  projectId,
  projectTasks = [],
  editingTask,
  taskForm,
  setTaskForm,
  cycles,
  modules,
  members,
  currentUserId,
  availableTags,
  isTagDeleteMode,
  setIsTagDeleteMode,
  newTagInput,
  setNewTagInput,
  newChecklistTitle,
  setNewChecklistTitle,
  saving,
  onClose,
  onSubmit,
  onDeleteTaglineFromDb,
  onToggleTag,
  onAddTag,
  onRemoveTag,
  onToggleChecklistItem,
  onAddChecklistItem,
  onRemoveChecklistItem,
}: TaskFormModalProps) {
  const [estimateInsights, setEstimateInsights] = useState<EstimateInsights | null>(null);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    tasksApi
      .estimateInsights(projectId)
      .then((res) => { if (!cancelled) setEstimateInsights(res.insights); })
      .catch(() => { /* hint is optional — fail silently */ });
    return () => { cancelled = true; };
  }, [projectId]);

  const estimateSuggestions = useMemo(
    () => getEstimateSuggestions(estimateInsights, taskForm.assignedTo, taskForm.tags, taskForm.estimatedHours),
    [estimateInsights, taskForm.assignedTo, taskForm.tags, taskForm.estimatedHours],
  );

  return (
    <Modal
      title={editingTask ? `Edit — ${editingTask.title}` : 'Create Task'}
      onClose={onClose}
    >
      <form onSubmit={onSubmit}>
        {/* Title */}
        <div style={{ marginBottom: 16 }}>
          <FieldLabel>Title *</FieldLabel>
          <Input required placeholder="Task title" value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} />
        </div>

        {/* Description */}
        <div style={{ marginBottom: 16 }}>
          <FieldLabel>Description</FieldLabel>
          <Textarea placeholder="Details…" rows={3} value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })} className="field-sizing-fixed resize-none" />
        </div>

        <div className="tf-grid-2" style={{ gap: 16, marginBottom: 16 }}>
          {/* Priority */}
          <div>
            <FieldLabel>Priority</FieldLabel>
            <NativeSelect className="w-full" value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value as TaskPriority })}>
              {PRIORITIES.map((p) => <NativeSelectOption key={p} value={p}>{p}</NativeSelectOption>)}
            </NativeSelect>
          </div>

          {/* Status */}
          <div>
            <FieldLabel>Status</FieldLabel>
            <NativeSelect className="w-full" value={taskForm.status} onChange={(e) => setTaskForm({ ...taskForm, status: e.target.value as TaskStatus })}>
              <NativeSelectOption value="backlog">Backlog</NativeSelectOption>
              <NativeSelectOption value="todo">To Do</NativeSelectOption>
              <NativeSelectOption value="in_progress">In Progress</NativeSelectOption>
              <NativeSelectOption value="in_review">In Review</NativeSelectOption>
              <NativeSelectOption value="done">Done</NativeSelectOption>
              <NativeSelectOption value="canceled">Canceled</NativeSelectOption>
            </NativeSelect>
          </div>
        </div>

        <div className="tf-grid-2" style={{ gap: 16, marginBottom: 16 }}>
          {/* Estimated Hours */}
          <div>
            <FieldLabel>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Clock size={14} color="var(--color-text-muted)" /> Estimated Hours
              </span>
            </FieldLabel>
            <Input
              type="number"
              min={0}
              step={0.5}
              placeholder="e.g. 4"
              value={taskForm.estimatedHours !== undefined && taskForm.estimatedHours > 0 ? taskForm.estimatedHours : ''}
              onChange={(e) => setTaskForm({ ...taskForm, estimatedHours: parseFloat(e.target.value) || 0 })}
            />
          </div>

          {/* Due Date */}
          <div>
            <FieldLabel>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Calendar size={14} color="var(--color-text-muted)" /> Due Date
              </span>
            </FieldLabel>
            <Input
              type="date"
              value={taskForm.dueDate}
              onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
              onClick={(e) => {
                try {
                  e.currentTarget.showPicker?.();
                } catch {}
              }}
              style={{ colorScheme: 'light', cursor: 'pointer' }}
            />
          </div>
        </div>

        {taskForm.dueDate && (
          <DueTimeFields taskForm={taskForm} setTaskForm={setTaskForm} members={members} />
        )}

        {estimateInsights && estimateSuggestions.length === 0 && taskForm.assignedTo.length > 0 &&
          taskForm.assignedTo.every((uid) => !estimateInsights.users[uid]?.overall) && (
          <div style={{ marginTop: -6, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--color-text-muted)' }}>
            <Lightbulb size={13} style={{ flexShrink: 0 }} />
            Estimate tips appear after an assignee finishes {estimateInsights.minSamples} tasks that have an estimate and logged time.
          </div>
        )}

        {estimateSuggestions.length > 0 && (
          <div
            style={{
              marginTop: -6,
              marginBottom: 16,
              padding: '10px 12px',
              borderRadius: 8,
              background: 'var(--color-primary-soft)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              fontSize: 12,
              color: 'var(--color-text)',
            }}
          >
            {estimateSuggestions.map((s) => {
              const name = members.find((m) => m.user._id === s.userId)?.user.name || 'This member';
              const isSelf = s.userId === currentUserId;
              const who = isSelf ? 'You usually' : `${name} usually`;
              const pct = Math.round(Math.abs(s.ratio - 1) * 100);
              const habit = s.ratio > 1 ? `takes ${s.ratio}× the estimate` : `finishes ${pct}% under the estimate`;
              return (
                <div key={s.userId} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Lightbulb size={14} color="var(--color-primary)" style={{ flexShrink: 0 }} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    {who} {habit}
                    {s.tag ? <> on <strong>#{s.tag}</strong> tasks</> : null}
                    <span style={{ color: 'var(--color-text-muted)' }}> · based on {s.sampleSize} finished tasks</span>
                  </span>
                  {s.suggestedHours !== null && s.suggestedHours !== taskForm.estimatedHours && (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => setTaskForm((prev) => ({ ...prev, estimatedHours: s.suggestedHours ?? prev.estimatedHours }))}
                    >
                      Use {s.suggestedHours}h
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Dependencies */}
        <div style={{ marginBottom: 16 }}>
          <FieldLabel>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Link2 size={14} color="var(--color-text-muted)" /> Blocked by
            </span>
          </FieldLabel>
          {(taskForm.blockedBy || []).length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
              {(taskForm.blockedBy || []).map((bid) => {
                const t = projectTasks.find((x) => x._id === bid);
                return (
                  <Badge key={bid} variant="outline" className="h-auto max-w-full gap-1 font-normal" style={{ padding: '2px 4px 2px 8px' }}>
                    <span className="truncate" style={{ maxWidth: 260, textDecoration: t?.status === 'done' ? 'line-through' : undefined }}>
                      {t ? t.title : 'Deleted task'}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      className="size-4 rounded-full text-muted-foreground"
                      onClick={() => setTaskForm((prev) => ({ ...prev, blockedBy: (prev.blockedBy || []).filter((x) => x !== bid) }))}
                      title="Remove"
                    >
                      ×
                    </Button>
                  </Badge>
                );
              })}
            </div>
          )}
          <NativeSelect
            className="w-full"
            value=""
            onChange={(e) => {
              const v = e.target.value;
              if (!v) return;
              setTaskForm((prev) => ({ ...prev, blockedBy: [...new Set([...(prev.blockedBy || []), v])] }));
            }}
          >
            <NativeSelectOption value="">Add a task that must finish first…</NativeSelectOption>
            {projectTasks
              .filter((t) => t._id !== editingTask?._id && !(taskForm.blockedBy || []).includes(t._id) && t.status !== 'canceled')
              .map((t) => (
                <NativeSelectOption key={t._id} value={t._id}>
                  {t.status === 'done' ? '✓ ' : ''}{t.title}
                </NativeSelectOption>
              ))}
          </NativeSelect>
        </div>

        <div className="tf-grid-2" style={{ gap: 16, marginBottom: 16 }}>
          {/* Sprint Cycle */}
          <div>
            <FieldLabel>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Zap size={14} color="var(--color-text-muted)" /> Sprint Cycle
              </span>
            </FieldLabel>
            <NativeSelect
              className="w-full"
              value={taskForm.cycle || ''}
              onChange={(e) => setTaskForm({ ...taskForm, cycle: e.target.value })}
            >
              <NativeSelectOption value="">No Cycle (Backlog)</NativeSelectOption>
              {cycles.map((c) => (
                <NativeSelectOption key={c._id} value={c._id}>
                  {c.name} ({c.status === 'current' ? '⚡ Active' : c.status})
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>

          {/* Feature Module */}
          <div>
            <FieldLabel>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Package size={14} color="var(--color-text-muted)" /> Feature Module
              </span>
            </FieldLabel>
            <NativeSelect
              className="w-full"
              value={taskForm.module || ''}
              onChange={(e) => setTaskForm({ ...taskForm, module: e.target.value })}
            >
              <NativeSelectOption value="">No Module</NativeSelectOption>
              {modules.map((m) => (
                <NativeSelectOption key={m._id} value={m._id}>
                  {m.name} ({m.status})
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        </div>

        {/* Assignees (Multi-Member Selector) */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <FieldLabel>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Users size={14} color="var(--color-text-muted)" />
                Assign Members ({taskForm.assignedTo.length} selected)
              </span>
            </FieldLabel>
            <div style={{ display: 'flex', gap: 12 }}>
              {taskForm.assignedTo.length < members.length && (
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  onClick={() => setTaskForm((prev) => ({ ...prev, assignedTo: members.map((m) => m.user._id) }))}
                  className="h-auto p-0 text-xs"
                  style={{ color: 'var(--color-primary)' }}
                >
                  Select All
                </Button>
              )}
              {taskForm.assignedTo.length > 0 && (
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  onClick={() => setTaskForm((prev) => ({ ...prev, assignedTo: [] }))}
                  className="h-auto p-0 text-xs text-muted-foreground"
                >
                  Clear
                </Button>
              )}
            </div>
          </div>

          {/* Selected chips */}
          {taskForm.assignedTo.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              {taskForm.assignedTo.map((userId) => {
                const member = members.find((m) => m.user._id === userId);
                const name = member?.user.name || 'Member';
                return (
                  <Badge
                    key={userId}
                    variant="outline"
                    className="h-auto font-normal"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '2px 8px 2px 4px',
                      borderRadius: 999,
                      background: 'var(--color-primary-soft)',
                      border: 'none',
                      color: 'var(--color-text)',
                      fontSize: 12,
                    }}
                  >
                    <Avatar className="size-[18px] after:hidden">
                      {member?.user?.avatar && <AvatarImage src={member.user.avatar} alt={name} />}
                      <AvatarFallback
                        className="text-[10px] font-semibold text-white"
                        style={{ background: 'var(--color-primary)' }}
                      >
                        {name[0]?.toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    {name}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() =>
                        setTaskForm((prev) => ({
                          ...prev,
                          assignedTo: prev.assignedTo.filter((id) => id !== userId),
                        }))
                      }
                      className="ml-0.5 size-4 rounded-full text-sm leading-none text-muted-foreground hover:text-foreground"
                      title="Remove"
                    >
                      ×
                    </Button>
                  </Badge>
                );
              })}
            </div>
          )}

          {/* Members Selection List */}
          <div
            style={{
              maxHeight: 160,
              overflowY: 'auto',
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              padding: 4,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            {members.length === 0 ? (
              <div style={{ padding: '8px 12px', fontSize: 12, color: 'var(--color-text-muted)' }}>
                No members in this project yet
              </div>
            ) : (
              members.map((m) => {
                const isSelected = taskForm.assignedTo.includes(m.user._id);
                return (
                  <Label
                    key={m.user._id}
                    className="leading-normal font-normal"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 12px',
                      borderRadius: 8,
                      cursor: 'pointer',
                      background: isSelected ? 'var(--color-primary-soft)' : 'transparent',
                      border: '1px solid transparent',
                      transition: 'background-color 0.15s ease',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => {
                          setTaskForm((prev) => ({
                            ...prev,
                            assignedTo: isSelected
                              ? prev.assignedTo.filter((id) => id !== m.user._id)
                              : [...prev.assignedTo, m.user._id],
                          }));
                        }}
                        className="size-3.5 cursor-pointer"
                      />
                      <Avatar className="size-6 after:hidden">
                        {m.user?.avatar && <AvatarImage src={m.user.avatar} alt={m.user.name} />}
                        <AvatarFallback
                          className="text-[10px] font-semibold text-white"
                          style={{ background: 'var(--color-primary)' }}
                        >
                          {m.user.name?.[0]?.toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <div style={{ fontSize: 14, color: 'var(--color-text)', fontWeight: 500 }}>
                          {m.user.name}
                          {m.user._id === currentUserId && (
                            <span style={{ fontSize: 12, color: 'var(--color-primary)', marginLeft: 4, fontWeight: 400 }}>
                              (You)
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{m.user.email}</div>
                      </div>
                    </div>
                    <Badge
                      variant={m.role === 'admin' ? 'default' : 'neutral'}
                      className="border-transparent font-medium"
                      style={{
                        fontSize: 12,
                        padding: '2px 10px',
                        borderRadius: 999,
                      }}
                    >
                      {m.role}
                    </Badge>
                  </Label>
                );
              })
            )}
          </div>
        </div>

        {/* Tags / Categories */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <FieldLabel>Tags / Labels</FieldLabel>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => setIsTagDeleteMode((prev) => !prev)}
              className={`text-xs ${isTagDeleteMode ? 'border-transparent bg-danger-soft text-danger-strong hover:bg-danger-soft hover:text-danger-strong' : 'text-muted-foreground'}`}
              title={isTagDeleteMode ? 'Done deleting taglines' : 'Enable delete tagline mode'}
            >
              {isTagDeleteMode ? (
                <>
                  <Check size={12} color="var(--color-danger)" />
                  Done
                </>
              ) : (
                <>
                  <Trash2 size={12} color="var(--color-text-muted)" />
                  Remove / Delete Tagline
                </>
              )}
            </Button>
          </div>

          {/* Delete Mode Banner */}
          {isTagDeleteMode && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 12,
                color: 'var(--color-danger-text)',
                background: 'var(--color-danger-bg)',
                border: 'none',
                borderRadius: 8,
                padding: '8px 12px',
                marginBottom: 12,
              }}
            >
              <Trash2 size={12} />
              <span>Click <strong>Delete</strong> next to any tagline below to permanently remove it from the database.</span>
            </div>
          )}

          {/* Available Tags / Project Presets (Case-Insensitive, Project-Specific) */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            {availableTags.map((preset) => {
              const isSelected = taskForm.tags.some(
                (t) => t.trim().toLowerCase() === preset.trim().toLowerCase()
              );

              if (isTagDeleteMode) {
                return (
                  <Badge
                    key={preset}
                    variant="outline"
                    className="h-auto"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      borderRadius: 999,
                      background: 'var(--color-danger-bg)',
                      border: '1px dashed var(--color-danger)',
                      padding: '2px 4px 2px 10px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: 12,
                        color: 'var(--color-danger-text)',
                        marginRight: 8,
                      }}
                    >
                      #{preset}
                    </span>
                    <Button
                      type="button"
                      variant="destructive"
                      size="xs"
                      onClick={() => onDeleteTaglineFromDb(preset)}
                      title={`Permanently delete tagline "${preset}" from database`}
                      className="h-5 rounded-full px-2 text-xs font-medium"
                    >
                      <Trash2 size={12} />
                      Delete
                    </Button>
                  </Badge>
                );
              }

              return (
                <Button
                  key={preset}
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => onToggleTag(preset)}
                  title={isSelected ? 'Click to deselect tag' : 'Click to select tag for this task'}
                  className="rounded-full px-2.5 text-xs font-medium"
                  style={{
                    background: isSelected ? 'var(--color-primary-soft)' : 'var(--color-surface)',
                    color: isSelected ? 'var(--color-primary)' : 'var(--color-text-muted)',
                    border: isSelected
                      ? '1px solid var(--color-primary)'
                      : '1px solid var(--color-border)',
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 600 }}>{isSelected ? '✓' : '+'}</span>
                  {preset}
                </Button>
              );
            })}
          </div>

          {/* Selected tags */}
          {taskForm.tags.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              {taskForm.tags.map((tag) => (
                <Badge
                  key={tag}
                  variant="outline"
                  className="h-auto font-normal"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '2px 4px 2px 10px',
                    borderRadius: 999,
                    fontSize: 12,
                    background: 'var(--color-primary-soft)',
                    color: 'var(--color-primary)',
                    border: 'none',
                  }}
                >
                  #{tag}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => onRemoveTag(tag)}
                    className="size-4 rounded-full text-brand hover:bg-transparent hover:text-brand-hover"
                    title="Remove tag"
                  >
                    <X size={12} />
                  </Button>
                </Badge>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8 }}>
            <Input
              type="text"
              placeholder="Type custom tag and press Enter…"
              value={newTagInput}
              onChange={(e) => setNewTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onAddTag(newTagInput);
                }
              }}
              style={{ flex: 1, fontSize: 14 }}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => onAddTag(newTagInput)}
              className="px-4"
            >
              Add
            </Button>
          </div>
        </div>

        {/* Subtasks Checklist */}
        <Card className="mb-6 block gap-0 rounded-[12px] border border-line bg-page p-4 shadow-none ring-0">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <FieldLabel>
              Subtask Checklist {taskForm.checklist.length > 0 && `(${taskForm.checklist.filter(c => c.completed).length}/${taskForm.checklist.length})`}
            </FieldLabel>
            {taskForm.checklist.length > 0 && (
              <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                {Math.round((taskForm.checklist.filter(c => c.completed).length / taskForm.checklist.length) * 100)}% done
              </span>
            )}
          </div>

          {/* Existing subtasks */}
          {taskForm.checklist.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
              {taskForm.checklist.map((item, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '8px 12px',
                    background: 'var(--color-surface)',
                    borderRadius: 8,
                    border: '1px solid var(--color-border)',
                  }}
                >
                  <Checkbox
                    checked={item.completed}
                    onCheckedChange={() => onToggleChecklistItem(idx)}
                    aria-label={`Toggle ${item.title}`}
                    className="cursor-pointer"
                  />
                  <span
                    style={{
                      flex: 1,
                      fontSize: 14,
                      color: item.completed ? 'var(--color-text-muted)' : 'var(--color-text)',
                      textDecoration: item.completed ? 'line-through' : 'none',
                    }}
                  >
                    {item.title}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => onRemoveChecklistItem(idx)}
                    className="text-muted-foreground hover:text-foreground"
                    title="Remove subtask"
                  >
                    <X size={14} />
                  </Button>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8 }}>
            <Input
              type="text"
              placeholder="Add subtask checklist item…"
              value={newChecklistTitle}
              onChange={(e) => setNewChecklistTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onAddChecklistItem();
                }
              }}
              style={{ flex: 1, fontSize: 14 }}
            />
            <Button
              type="button"
              variant="outline"
              onClick={onAddChecklistItem}
              className="px-4"
            >
              + Add
            </Button>
          </div>
        </Card>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <Button type="button" variant="outline" size="lg" onClick={onClose} className="px-4">Cancel</Button>
          <Button type="submit" size="lg" disabled={saving} className="px-4">
            {saving ? (editingTask ? 'Saving…' : 'Creating…') : (editingTask ? 'Save Changes' : 'Create Task')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Optional exact due time, set in the assignee's time zone by default. */
function DueTimeFields({
  taskForm,
  setTaskForm,
  members,
}: {
  taskForm: TaskFormState;
  setTaskForm: React.Dispatch<React.SetStateAction<TaskFormState>>;
  members: ProjectMember[];
}) {
  const viewerTz = browserTimeZone();
  const assignees = members.filter((m) => taskForm.assignedTo.includes(m.user._id));
  const zones = zoneChoices(assignees.map((m) => m.user.timezone), viewerTz);
  const zone = taskForm.dueTimezone || zones[0];
  const zoneOwner = (tz: string) => {
    const names = assignees.filter((m) => m.user.timezone === tz).map((m) => m.user.name.split(' ')[0]);
    if (names.length) return names.join(', ');
    return tz === viewerTz ? 'you' : '';
  };

  let preview = '';
  if (taskForm.dueTime) {
    // Rough preview using the zone's current offset (exact conversion happens on the server).
    const [y, mo, d] = taskForm.dueDate.split('-').map(Number);
    const [h, mi] = taskForm.dueTime.split(':').map(Number);
    const guess = Date.UTC(y, mo - 1, d, h, mi);
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(new Date(guess));
    const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const offset = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')) - guess;
    const instant = new Date(guess - offset).toISOString();
    preview = formatDue({ dueDate: instant, dueTime: taskForm.dueTime, dueTimezone: zone }, viewerTz).detail;
  }

  return (
    <div className="tf-grid-2" style={{ gap: 16, marginBottom: 16 }}>
      <div>
        <FieldLabel>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Clock size={14} color="var(--color-text-muted)" /> Due time (optional)
          </span>
        </FieldLabel>
        <Input
          type="time"
          value={taskForm.dueTime || ''}
          onChange={(e) => setTaskForm((prev) => ({ ...prev, dueTime: e.target.value, dueTimezone: prev.dueTimezone || zone }))}
          style={{ colorScheme: 'light' }}
        />
        {!taskForm.dueTime && (
          <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 4 }}>No time = due by end of that day.</div>
        )}
      </div>
      <div>
        <FieldLabel>Time zone</FieldLabel>
        <NativeSelect
          className="w-full"
          value={zone}
          disabled={!taskForm.dueTime}
          onChange={(e) => setTaskForm((prev) => ({ ...prev, dueTimezone: e.target.value }))}
        >
          {zones.map((tz) => {
            const owner = zoneOwner(tz);
            return (
              <NativeSelectOption key={tz} value={tz}>
                {tzShortName(tz)} — {tz.replace(/_/g, ' ')}{owner ? ` (${owner})` : ''}
              </NativeSelectOption>
            );
          })}
        </NativeSelect>
        {preview && <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 4 }}>{preview}</div>}
      </div>
    </div>
  );
}
