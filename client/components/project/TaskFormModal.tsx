'use client';

import Modal from '@/components/Model';
import { Cycle, Module, ProjectMember, Task, TaskPriority, TaskStatus } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Calendar, Check, Clock, Package, Trash2, Users, X, Zap } from 'lucide-react';
import { FieldLabel, PRIORITIES, TaskFormState } from './projectShared';

interface TaskFormModalProps {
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
  return (
    <Modal
      title={editingTask ? `Edit — ${editingTask.title}` : 'Create Task'}
      onClose={onClose}
    >
      <form onSubmit={onSubmit}>
        {/* Title */}
        <div style={{ marginBottom: 20 }}>
          <FieldLabel>Title *</FieldLabel>
          <Input required placeholder="Task title" value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} />
        </div>

        {/* Description */}
        <div style={{ marginBottom: 20 }}>
          <FieldLabel>Description</FieldLabel>
          <Textarea placeholder="Details…" rows={3} value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })} className="field-sizing-fixed resize-none" />
        </div>

        <div className="tf-grid-2" style={{ gap: 20, marginBottom: 20 }}>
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

        <div className="tf-grid-2" style={{ gap: 20, marginBottom: 20 }}>
          {/* Estimated Hours */}
          <div>
            <FieldLabel>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Clock size={13} color="var(--accent-primary)" /> Estimated Hours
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
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Calendar size={13} color="var(--accent-primary)" /> Due Date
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
              style={{ colorScheme: 'dark', cursor: 'pointer' }}
            />
          </div>
        </div>

        <div className="tf-grid-2" style={{ gap: 20, marginBottom: 20 }}>
          {/* Sprint Cycle */}
          <div>
            <FieldLabel>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Zap size={13} color="#facc15" /> Sprint Cycle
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
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Package size={13} color="#c084fc" /> Feature Module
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
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <FieldLabel>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Users size={13} color="var(--accent-primary)" />
                Assign Members ({taskForm.assignedTo.length} selected)
              </span>
            </FieldLabel>
            <div style={{ display: 'flex', gap: 10 }}>
              {taskForm.assignedTo.length < members.length && (
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  onClick={() => setTaskForm((prev) => ({ ...prev, assignedTo: members.map((m) => m.user._id) }))}
                  className="h-auto p-0 text-[11px]"
                  style={{ color: 'var(--accent-primary)' }}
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
                  className="h-auto p-0 text-[11px] text-muted-foreground"
                >
                  Clear
                </Button>
              )}
            </div>
          </div>

          {/* Selected chips */}
          {taskForm.assignedTo.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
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
                      gap: 6,
                      padding: '3px 8px 3px 6px',
                      borderRadius: 20,
                      background: 'rgba(129, 140, 248, 0.15)',
                      border: '1px solid rgba(129, 140, 248, 0.3)',
                      color: 'var(--text-primary)',
                      fontSize: 12,
                      fontFamily: 'Outfit, sans-serif',
                    }}
                  >
                    <Avatar className="size-[18px] after:hidden">
                      {member?.user?.avatar && <AvatarImage src={member.user.avatar} alt={name} />}
                      <AvatarFallback
                        className="text-[10px] font-semibold text-white"
                        style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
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
              background: 'rgba(255, 255, 255, 0.02)',
              border: '1px solid var(--bg-border)',
              borderRadius: 8,
              padding: 6,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            {members.length === 0 ? (
              <div style={{ padding: '8px 12px', fontSize: 12, color: 'var(--text-muted)' }}>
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
                      padding: '6px 10px',
                      borderRadius: 6,
                      cursor: 'pointer',
                      background: isSelected ? 'rgba(129, 140, 248, 0.1)' : 'transparent',
                      border: isSelected ? '1px solid rgba(129, 140, 248, 0.25)' : '1px solid transparent',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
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
                      <Avatar className="size-[22px] after:hidden">
                        {m.user?.avatar && <AvatarImage src={m.user.avatar} alt={m.user.name} />}
                        <AvatarFallback
                          className="text-[10px] font-semibold text-white"
                          style={{ background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))' }}
                        >
                          {m.user.name?.[0]?.toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <div style={{ fontSize: 13, fontFamily: 'Outfit, sans-serif', color: 'var(--text-primary)', fontWeight: 500 }}>
                          {m.user.name}
                          {m.user._id === currentUserId && (
                            <span style={{ fontSize: 10, color: 'var(--accent-primary)', marginLeft: 6, fontWeight: 400 }}>
                              (You)
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{m.user.email}</div>
                      </div>
                    </div>
                    <Badge
                      variant="outline"
                      className="border-transparent font-normal"
                      style={{
                        fontSize: 10,
                        textTransform: 'uppercase',
                        padding: '2px 6px',
                        borderRadius: 4,
                        background: 'rgba(255, 255, 255, 0.05)',
                        color: 'var(--text-secondary)',
                        fontFamily: 'Outfit, sans-serif',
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
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <FieldLabel>Tags / Labels</FieldLabel>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => setIsTagDeleteMode((prev) => !prev)}
              className={`text-[11px] ${isTagDeleteMode ? 'border-red-500/40 bg-red-500/15 text-red-400 hover:bg-red-500/20 hover:text-red-400 dark:border-red-500/40 dark:bg-red-500/15 dark:hover:bg-red-500/20' : 'text-muted-foreground'}`}
              title={isTagDeleteMode ? 'Done deleting taglines' : 'Enable delete tagline mode'}
            >
              {isTagDeleteMode ? (
                <>
                  <Check size={12} color="#f87171" />
                  Done
                </>
              ) : (
                <>
                  <Trash2 size={11} color="var(--text-muted)" />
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
                gap: 6,
                fontSize: 11,
                fontFamily: 'Outfit, sans-serif',
                color: '#f87171',
                background: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.2)',
                borderRadius: 6,
                padding: '6px 10px',
                marginBottom: 10,
              }}
            >
              <Trash2 size={12} />
              <span>Click <strong>Delete</strong> next to any tagline below to permanently remove it from the database.</span>
            </div>
          )}

          {/* Available Tags / Project Presets (Case-Insensitive, Project-Specific) */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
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
                      borderRadius: 12,
                      background: 'rgba(239, 68, 68, 0.08)',
                      border: '1px dashed rgba(239, 68, 68, 0.4)',
                      padding: '2px 4px 2px 10px',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <span
                      style={{
                        fontSize: 11,
                        fontFamily: 'Outfit, sans-serif',
                        color: 'var(--text-secondary)',
                        marginRight: 6,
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
                      className="h-5 border-red-500/30 px-2 text-[10px] font-semibold hover:bg-red-500 hover:text-white dark:hover:bg-red-500"
                    >
                      <Trash2 size={10} />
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
                  className="rounded-full px-2.5 text-[11px] font-normal"
                  style={{
                    fontFamily: 'Outfit, sans-serif',
                    background: isSelected ? 'rgba(129, 140, 248, 0.22)' : 'rgba(255, 255, 255, 0.03)',
                    color: isSelected ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    border: isSelected
                      ? '1px solid var(--accent-primary)'
                      : '1px solid rgba(255, 255, 255, 0.08)',
                  }}
                >
                  <span style={{ fontSize: 10, fontWeight: 700 }}>{isSelected ? '✓' : '+'}</span>
                  {preset}
                </Button>
              );
            })}
          </div>

          {/* Selected tags */}
          {taskForm.tags.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {taskForm.tags.map((tag) => (
                <Badge
                  key={tag}
                  variant="outline"
                  className="h-auto font-normal"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '2px 8px',
                    borderRadius: 10,
                    fontSize: 11,
                    background: 'rgba(129, 140, 248, 0.15)',
                    color: '#a5b4fc',
                    border: '1px solid rgba(129, 140, 248, 0.3)',
                  }}
                >
                  #{tag}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => onRemoveTag(tag)}
                    className="size-4 rounded-full text-indigo-300 hover:bg-transparent hover:text-indigo-200 dark:hover:bg-transparent"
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
              style={{ flex: 1, fontSize: 13 }}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => onAddTag(newTagInput)}
              className="px-3.5 text-xs"
            >
              Add
            </Button>
          </div>
        </div>

        {/* Subtasks Checklist */}
        <Card className="mb-7 block gap-0 rounded-[12px] border border-white/5 bg-white/[0.02] p-4 ring-0">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <FieldLabel>
              Subtask Checklist {taskForm.checklist.length > 0 && `(${taskForm.checklist.filter(c => c.completed).length}/${taskForm.checklist.length})`}
            </FieldLabel>
            {taskForm.checklist.length > 0 && (
              <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'Outfit, sans-serif' }}>
                {Math.round((taskForm.checklist.filter(c => c.completed).length / taskForm.checklist.length) * 100)}% done
              </span>
            )}
          </div>

          {/* Existing subtasks */}
          {taskForm.checklist.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
              {taskForm.checklist.map((item, idx) => (
                <div
                  key={idx}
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
                  <Checkbox
                    checked={item.completed}
                    onCheckedChange={() => onToggleChecklistItem(idx)}
                    aria-label={`Toggle ${item.title}`}
                    className="cursor-pointer"
                  />
                  <span
                    style={{
                      flex: 1,
                      fontSize: 13,
                      fontFamily: 'Outfit, sans-serif',
                      color: item.completed ? 'var(--text-muted)' : 'var(--text-primary)',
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
              style={{ flex: 1, fontSize: 13 }}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={onAddChecklistItem}
              className="px-3.5 text-xs"
            >
              + Add
            </Button>
          </div>
        </Card>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <Button type="button" variant="outline" size="lg" onClick={onClose} className="px-5">Cancel</Button>
          <Button type="submit" size="lg" disabled={saving} className="px-6">
            {saving ? (editingTask ? 'Saving…' : 'Creating…') : (editingTask ? 'Save Changes' : 'Create Task')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
