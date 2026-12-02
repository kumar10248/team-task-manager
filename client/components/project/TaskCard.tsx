'use client';
import { useState } from 'react';
import { Task, TaskStatus, ChecklistItem } from '@/lib/api';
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
  const isOverdue = !!task.dueDate && task.status !== 'done' && new Date() > new Date(task.dueDate);
  const pColor = PRIORITY_COLORS[task.priority] || 'var(--accent-primary)';
  const assignees = getTaskAssignees(task);
  const isAssignedToMe = currentUserId ? (assignees.length === 0 || assignees.some((u) => u._id === currentUserId)) : true;
  const canUpdateStatus = myRole === 'admin' || isAssignedToMe;

  return (
    <div
      className="glass-panel"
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
        transition: 'all 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        position: 'relative',
        overflow: 'hidden',
        cursor: canUpdateStatus ? (isDragging ? 'grabbing' : 'grab') : 'default',
        opacity: isDragging ? 0.35 : 1,
        transform: isDragging ? 'scale(0.97)' : undefined,
        borderColor: isDragging ? pColor : undefined,
      }}
      onMouseEnter={(e) => {
        if (isDragging) return;
        e.currentTarget.style.transform = 'translateY(-3px)';
        e.currentTarget.style.borderColor = 'rgba(255,255,255,0.12)';
        e.currentTarget.style.boxShadow = `0 8px 30px -10px ${pColor}30`;
      }}
      onMouseLeave={(e) => {
        if (isDragging) return;
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.borderColor = 'rgba(255,255,255,0.05)';
        e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(0, 0, 0, 0.1)';
      }}
    >
      {/* Subtle priority glow line at the left */}
      <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: 3, background: pColor, boxShadow: `0 0 10px ${pColor}` }} />

      {/* Title + priority */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, flex: '1 1 160px', minWidth: 0 }}>
          {canUpdateStatus && (
            <span style={{ color: 'var(--text-muted)', opacity: 0.45, cursor: 'grab', display: 'flex', paddingTop: 2 }} title="Drag to move card">
              <GripVertical size={14} />
            </span>
          )}
          <span
            onClick={() => onOpenComments(task)}
            style={{ fontSize: 14, fontFamily: 'Outfit, sans-serif', color: 'var(--text-primary)', fontWeight: 500, lineHeight: 1.4, cursor: 'pointer' }}
            onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--accent-primary)')}
            onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
            title="Click to view details & subtasks"
          >
            {task.title}
          </span>
        </div>
        <span className={`badge badge-${task.priority}`}>{task.priority}</span>
      </div>

      {/* Agile Sprints & Feature Modules badges */}
      {(task.cycle || task.module) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
          {task.cycle && (
            <span
              style={{
                fontSize: 10,
                fontFamily: 'Outfit, sans-serif',
                fontWeight: 600,
                padding: '2px 7px',
                borderRadius: 6,
                background: 'rgba(234, 179, 8, 0.1)',
                color: '#facc15',
                border: '1px solid rgba(234, 179, 8, 0.25)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
              title="Assigned Sprint Cycle"
            >
              <span>⚡</span>
              {typeof task.cycle === 'object' && task.cycle ? task.cycle.name : 'Cycle'}
            </span>
          )}
          {task.module && (
            <span
              style={{
                fontSize: 10,
                fontFamily: 'Outfit, sans-serif',
                fontWeight: 600,
                padding: '2px 7px',
                borderRadius: 6,
                background: 'rgba(168, 85, 247, 0.1)',
                color: '#c084fc',
                border: '1px solid rgba(168, 85, 247, 0.25)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
              title="Feature Module"
            >
              <span>📦</span>
              {typeof task.module === 'object' && task.module ? task.module.name : 'Module'}
            </span>
          )}
        </div>
      )}

      {/* Tags chips */}
      {task.tags && task.tags.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
          {task.tags.map((tag) => (
            <span
              key={tag}
              style={{
                fontSize: 10,
                fontFamily: 'Outfit, sans-serif',
                fontWeight: 500,
                padding: '2px 8px',
                borderRadius: 10,
                background: 'rgba(129, 140, 248, 0.08)',
                color: '#a5b4fc',
                border: '1px solid rgba(129, 140, 248, 0.18)',
                letterSpacing: '0.02em',
              }}
            >
              #{tag}
            </span>
          ))}
        </div>
      )}

      {/* Description */}
      {task.description && (
        <p style={{ fontSize: 12, fontFamily: 'Outfit, sans-serif', color: 'var(--text-secondary)', marginBottom: 10, lineHeight: 1.5 }}>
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
            <div style={{ marginBottom: 12, padding: '8px 10px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: 8, border: '1px solid rgba(255, 255, 255, 0.04)' }}>
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  setShowChecklist((prev) => !prev);
                }}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: showChecklist ? 8 : 5, fontSize: 11, fontFamily: 'Outfit, sans-serif', cursor: 'pointer', userSelect: 'none' }}
                title="Click to expand/collapse subtasks"
              >
                <span style={{ color: doneCount === total ? '#4ade80' : 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 5, fontWeight: 500 }}>
                  <CheckSquare size={12} color={doneCount === total ? '#4ade80' : 'var(--accent-primary)'} />
                  {doneCount}/{total} subtasks
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--text-muted)' }}>
                  <span>{pct}%</span>
                  {showChecklist ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </span>
              </div>
              <div style={{ height: 3, background: 'rgba(255, 255, 255, 0.06)', borderRadius: 2, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${pct}%`, background: doneCount === total ? '#4ade80' : 'var(--accent-primary)', transition: 'width 0.3s' }} />
              </div>

              {showChecklist && (
                <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 8, borderTop: '1px solid rgba(255, 255, 255, 0.04)' }}>
                  {task.checklist.map((item, idx) => (
                    <label
                      key={item._id || idx}
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        fontSize: 12,
                        fontFamily: 'Outfit, sans-serif',
                        color: item.completed ? 'var(--text-muted)' : 'var(--text-primary)',
                        cursor: canUpdateStatus ? 'pointer' : 'default',
                        textDecoration: item.completed ? 'line-through' : 'none',
                        transition: 'color 0.2s',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={item.completed}
                        disabled={!canUpdateStatus}
                        onChange={(e) => {
                          e.stopPropagation();
                          if (!canUpdateStatus) return;
                          const nextChecklist = task.checklist!.map((c, i) =>
                            i === idx ? { ...c, completed: !c.completed } : c
                          );
                          onUpdateChecklist?.(task._id, nextChecklist);
                        }}
                        style={{
                          width: 14,
                          height: 14,
                          cursor: canUpdateStatus ? 'pointer' : 'default',
                          accentColor: 'var(--accent-primary)',
                        }}
                      />
                      <span style={{ flex: 1, wordBreak: 'break-word', lineHeight: 1.3 }}>
                        {item.title}
                      </span>
                    </label>
                  ))}

                  {canUpdateStatus && (
                    <div style={{ marginTop: 4, display: 'flex', gap: 6 }} onClick={(e) => e.stopPropagation()}>
                      <input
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
                        style={{
                          flex: 1,
                          fontSize: 11,
                          padding: '4px 8px',
                          background: 'rgba(255,255,255,0.03)',
                          border: '1px solid rgba(255,255,255,0.06)',
                          borderRadius: 6,
                          color: 'var(--text-primary)',
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const val = newSubtaskTitle.trim();
                          if (!val) return;
                          const nextChecklist = [...(task.checklist || []), { title: val, completed: false }];
                          onUpdateChecklist?.(task._id, nextChecklist);
                          setNewSubtaskTitle('');
                        }}
                        style={{
                          background: 'rgba(129, 140, 248, 0.15)',
                          border: '1px solid rgba(129, 140, 248, 0.3)',
                          borderRadius: 6,
                          color: '#a5b4fc',
                          fontSize: 11,
                          padding: '0 8px',
                          cursor: 'pointer',
                        }}
                      >
                        +
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()
      )}

      {/* Assignees + due date */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
        {assignees.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              {assignees.slice(0, 3).map((u, i) => (
                <div
                  key={u._id || i}
                  title={u.name}
                  style={{
                    width: 24, height: 24, borderRadius: '50%',
                    background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 11, color: '#fff', fontWeight: 600, fontFamily: 'Outfit, sans-serif',
                    marginLeft: i > 0 ? -8 : 0,
                    border: '2px solid rgba(15, 23, 42, 0.9)',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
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
                  title={assignees.slice(3).map((u) => u.name).join(', ')}
                  style={{
                    width: 24, height: 24, borderRadius: '50%',
                    background: 'rgba(255, 255, 255, 0.1)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 10, color: 'var(--text-secondary)', fontWeight: 600, fontFamily: 'Outfit, sans-serif',
                    marginLeft: -8,
                    border: '2px solid rgba(15, 23, 42, 0.9)',
                  }}
                >
                  +{assignees.length - 3}
                </div>
              )}
            </div>
            <span style={{ fontSize: 12, fontFamily: 'Outfit, sans-serif', color: 'var(--text-secondary)' }}>
              {assignees.length === 1
                ? assignees[0].name.split(' ')[0]
                : `${assignees.length} assigned`}
            </span>
          </div>
        )}
        {task.dueDate && (
          <span style={{ fontSize: 11, fontFamily: 'Outfit, sans-serif', fontWeight: 500, color: isOverdue ? '#f87171' : 'var(--text-muted)' }}>
            {isOverdue ? '⚠ ' : ''}{new Date(task.dueDate).toLocaleDateString()}
          </span>
        )}
        {Boolean((task.loggedMinutes && task.loggedMinutes > 0) || (task.estimatedHours && task.estimatedHours > 0)) && (
          <span
            onClick={() => onOpenComments(task)}
            style={{
              fontSize: 11,
              fontFamily: 'Outfit, sans-serif',
              fontWeight: 500,
              padding: '2px 7px',
              borderRadius: 6,
              background: 'rgba(56, 189, 248, 0.08)',
              color: '#38bdf8',
              border: '1px solid rgba(56, 189, 248, 0.2)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              cursor: 'pointer',
            }}
            title={`Time Logged: ${formatMinutes(task.loggedMinutes || 0)}${task.estimatedHours ? ` / Estimated: ${task.estimatedHours}h` : ''}`}
          >
            <Clock size={11} />
            {formatMinutes(task.loggedMinutes || 0)}{task.estimatedHours ? ` / ${task.estimatedHours}h` : ''}
          </span>
        )}
      </div>

      {/* Status + actions */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: 12 }}>
        <select
          value={task.status}
          disabled={!canUpdateStatus}
          onChange={(e) => onStatusChange(task._id, e.target.value as TaskStatus)}
          style={{
            fontSize: 12,
            padding: '4px 8px',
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

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            onClick={() => onOpenComments(task)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 5, padding: '4px 8px', borderRadius: 6, transition: 'all 0.2s' }}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-primary)'; e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'transparent'; }}
            title="Subtasks & details"
          >
            <CheckSquare size={14} color={task.checklist && task.checklist.length > 0 ? 'var(--accent-primary)' : 'var(--text-muted)'} />
            {task.checklist && task.checklist.length > 0 && (
              <span style={{ fontSize: 12, fontFamily: 'Outfit, sans-serif' }}>
                {task.checklist.filter(c => c.completed).length}/{task.checklist.length}
              </span>
            )}
          </button>

          <button
            onClick={() => onOpenComments(task)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px', borderRadius: 6, transition: 'all 0.2s' }}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-primary)'; e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'transparent'; }}
            title="Comments"
          >
            <MessageSquare size={14} />
            {task.comments?.length > 0 && (
              <span style={{ fontSize: 12, fontFamily: 'Outfit, sans-serif' }}>{task.comments.length}</span>
            )}
          </button>

          {myRole === 'admin' && (
            <>
              <button
                onClick={() => onEdit(task)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', padding: 6, borderRadius: 6, transition: 'all 0.2s' }}
                onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--accent-primary)'; e.currentTarget.style.background = 'rgba(129, 140, 248, 0.1)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'transparent'; }}
                title="Edit task"
              >
                <Pencil size={14} />
              </button>
              <button
                onClick={() => onDelete(task)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', padding: 6, borderRadius: 6, transition: 'all 0.2s' }}
                onMouseEnter={(e) => { e.currentTarget.style.color = '#f87171'; e.currentTarget.style.background = 'rgba(248, 113, 113, 0.1)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'transparent'; }}
                title="Delete task"
              >
                <Trash2 size={14} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
