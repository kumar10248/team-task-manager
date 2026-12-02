'use client';

import Modal from '@/components/Model';
import { Cycle, Module, ProjectMember, Task, TaskPriority, TaskStatus } from '@/lib/api';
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
          <input required placeholder="Task title" value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} />
        </div>

        {/* Description */}
        <div style={{ marginBottom: 20 }}>
          <FieldLabel>Description</FieldLabel>
          <textarea placeholder="Details…" rows={3} value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })} style={{ resize: 'none' }} />
        </div>

        <div className="tf-grid-2" style={{ gap: 20, marginBottom: 20 }}>
          {/* Priority */}
          <div>
            <FieldLabel>Priority</FieldLabel>
            <select value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value as TaskPriority })}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>

          {/* Status */}
          <div>
            <FieldLabel>Status</FieldLabel>
            <select value={taskForm.status} onChange={(e) => setTaskForm({ ...taskForm, status: e.target.value as TaskStatus })}>
              <option value="backlog">Backlog</option>
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="in_review">In Review</option>
              <option value="done">Done</option>
              <option value="canceled">Canceled</option>
            </select>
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
            <input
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
            <input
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
            <select
              value={taskForm.cycle || ''}
              onChange={(e) => setTaskForm({ ...taskForm, cycle: e.target.value })}
            >
              <option value="">No Cycle (Backlog)</option>
              {cycles.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} ({c.status === 'current' ? '⚡ Active' : c.status})
                </option>
              ))}
            </select>
          </div>

          {/* Feature Module */}
          <div>
            <FieldLabel>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Package size={13} color="#c084fc" /> Feature Module
              </span>
            </FieldLabel>
            <select
              value={taskForm.module || ''}
              onChange={(e) => setTaskForm({ ...taskForm, module: e.target.value })}
            >
              <option value="">No Module</option>
              {modules.map((m) => (
                <option key={m._id} value={m._id}>
                  {m.name} ({m.status})
                </option>
              ))}
            </select>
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
                <button
                  type="button"
                  onClick={() => setTaskForm((prev) => ({ ...prev, assignedTo: members.map((m) => m.user._id) }))}
                  style={{
                    background: 'none',
                    border: 'none',
                    fontSize: 11,
                    fontFamily: 'Outfit, sans-serif',
                    color: 'var(--accent-primary)',
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  Select All
                </button>
              )}
              {taskForm.assignedTo.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTaskForm((prev) => ({ ...prev, assignedTo: [] }))}
                  style={{
                    background: 'none',
                    border: 'none',
                    fontSize: 11,
                    fontFamily: 'Outfit, sans-serif',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  Clear
                </button>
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
                  <span
                    key={userId}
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
                    <span
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 10,
                        fontWeight: 600,
                        color: '#fff',
                        overflow: 'hidden',
                      }}
                    >
                      {member?.user?.avatar ? (
                        <img src={member.user.avatar} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        name[0]?.toUpperCase()
                      )}
                    </span>
                    {name}
                    <button
                      type="button"
                      onClick={() =>
                        setTaskForm((prev) => ({
                          ...prev,
                          assignedTo: prev.assignedTo.filter((id) => id !== userId),
                        }))
                      }
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        fontSize: 14,
                        lineHeight: 1,
                        padding: 0,
                        marginLeft: 2,
                      }}
                      title="Remove"
                    >
                      ×
                    </button>
                  </span>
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
                  <label
                    key={m.user._id}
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
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {
                          setTaskForm((prev) => ({
                            ...prev,
                            assignedTo: isSelected
                              ? prev.assignedTo.filter((id) => id !== m.user._id)
                              : [...prev.assignedTo, m.user._id],
                          }));
                        }}
                        style={{ width: 14, height: 14, cursor: 'pointer', margin: 0, accentColor: 'var(--accent-primary)' }}
                      />
                      <div
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: '50%',
                          background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 10,
                          fontWeight: 600,
                          color: '#fff',
                          overflow: 'hidden',
                        }}
                      >
                        {m.user?.avatar ? (
                          <img src={m.user.avatar} alt={m.user.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          m.user.name?.[0]?.toUpperCase()
                        )}
                      </div>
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
                    <span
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
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </div>

        {/* Tags / Categories */}
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <FieldLabel>Tags / Labels</FieldLabel>
            <button
              type="button"
              onClick={() => setIsTagDeleteMode((prev) => !prev)}
              style={{
                background: isTagDeleteMode ? 'rgba(239, 68, 68, 0.15)' : 'rgba(255, 255, 255, 0.04)',
                border: isTagDeleteMode ? '1px solid rgba(239, 68, 68, 0.4)' : '1px solid rgba(255, 255, 255, 0.08)',
                color: isTagDeleteMode ? '#f87171' : 'var(--text-secondary)',
                fontSize: 11,
                fontFamily: 'Outfit, sans-serif',
                fontWeight: 500,
                padding: '3px 10px',
                borderRadius: 6,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                transition: 'all 0.2s ease',
              }}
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
            </button>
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
                  <div
                    key={preset}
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
                    <button
                      type="button"
                      onClick={() => onDeleteTaglineFromDb(preset)}
                      title={`Permanently delete tagline "${preset}" from database`}
                      style={{
                        background: 'rgba(239, 68, 68, 0.15)',
                        border: '1px solid rgba(239, 68, 68, 0.3)',
                        color: '#f87171',
                        cursor: 'pointer',
                        padding: '2px 8px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: 8,
                        fontSize: 10,
                        fontWeight: 600,
                        gap: 4,
                        transition: 'all 0.15s ease',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = '#ef4444';
                        e.currentTarget.style.color = '#fff';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = 'rgba(239, 68, 68, 0.15)';
                        e.currentTarget.style.color = '#f87171';
                      }}
                    >
                      <Trash2 size={10} />
                      Delete
                    </button>
                  </div>
                );
              }

              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onToggleTag(preset)}
                  title={isSelected ? 'Click to deselect tag' : 'Click to select tag for this task'}
                  style={{
                    fontSize: 11,
                    fontFamily: 'Outfit, sans-serif',
                    padding: '3px 10px',
                    borderRadius: 12,
                    background: isSelected ? 'rgba(129, 140, 248, 0.22)' : 'rgba(255, 255, 255, 0.03)',
                    color: isSelected ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    border: isSelected
                      ? '1px solid var(--accent-primary)'
                      : '1px solid rgba(255, 255, 255, 0.08)',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    transition: 'all 0.15s ease',
                  }}
                >
                  <span style={{ fontSize: 10, fontWeight: 700 }}>{isSelected ? '✓' : '+'}</span>
                  {preset}
                </button>
              );
            })}
          </div>

          {/* Selected tags */}
          {taskForm.tags.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {taskForm.tags.map((tag) => (
                <span
                  key={tag}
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
                  <button
                    type="button"
                    onClick={() => onRemoveTag(tag)}
                    style={{ background: 'none', border: 'none', color: '#a5b4fc', cursor: 'pointer', padding: 0, display: 'flex' }}
                    title="Remove tag"
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8 }}>
            <input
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
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onAddTag(newTagInput)}
              style={{ padding: '0 14px', fontSize: 12 }}
            >
              Add
            </button>
          </div>
        </div>

        {/* Subtasks Checklist */}
        <div style={{ marginBottom: 28, padding: 16, background: 'rgba(255, 255, 255, 0.02)', borderRadius: 12, border: '1px solid rgba(255, 255, 255, 0.05)' }}>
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
                  <input
                    type="checkbox"
                    checked={item.completed}
                    onChange={() => onToggleChecklistItem(idx)}
                    style={{ width: 16, height: 16, cursor: 'pointer', accentColor: 'var(--accent-primary)' }}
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
                  <button
                    type="button"
                    onClick={() => onRemoveChecklistItem(idx)}
                    style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 2, display: 'flex' }}
                    title="Remove subtask"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8 }}>
            <input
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
            <button
              type="button"
              className="btn-secondary"
              onClick={onAddChecklistItem}
              style={{ padding: '0 14px', fontSize: 12 }}
            >
              + Add
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button type="button" className="btn-ghost" onClick={onClose} style={{ padding: '10px 20px' }}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving} style={{ padding: '10px 24px' }}>
            {saving ? (editingTask ? 'Saving…' : 'Creating…') : (editingTask ? 'Save Changes' : 'Create Task')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
