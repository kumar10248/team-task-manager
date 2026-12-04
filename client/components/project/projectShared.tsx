import React from 'react';
import { Label } from '@/components/ui/label';
import { Task, TaskStatus, TaskPriority, ChecklistItem, User as ApiUser } from '@/lib/api';

export const STATUS_COLS: Array<{ key: TaskStatus; label: string; color: string }> = [
  { key: 'backlog',     label: 'Backlog',     color: '#94a3b8' },
  { key: 'todo',        label: 'To Do',       color: '#cbd5e1' },
  { key: 'in_progress', label: 'In Progress', color: '#818cf8' },
  { key: 'in_review',   label: 'In Review',   color: '#38bdf8' },
  { key: 'done',        label: 'Done',        color: '#4ade80' },
  { key: 'canceled',    label: 'Canceled',    color: '#64748b' },
];

export const PRIORITIES: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];
export const ROLES: Array<'admin' | 'member'> = ['admin', 'member'];
export const DEFAULT_TAG_PRESETS = ['bug', 'feature', 'frontend', 'backend', 'design', 'v1.0'];

export const PRIORITY_COLORS: Record<TaskPriority, string> = {
  low: '#4ade80',
  medium: '#fbbf24',
  high: '#fb923c',
  urgent: '#f87171',
};

export function formatMinutes(min?: number): string {
  if (!min || min <= 0) return '0m';
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

export function getTaskAssignees(task: Task): ApiUser[] {
  if (!task.assignedTo) return [];
  if (Array.isArray(task.assignedTo)) return task.assignedTo.filter(Boolean) as unknown as ApiUser[];
  if (typeof task.assignedTo === 'object') return [task.assignedTo as unknown as ApiUser];
  return [];
}

export interface TaskFormState {
  title: string;
  description: string;
  priority: TaskPriority;
  dueDate: string;
  assignedTo: string[];
  status: TaskStatus;
  tags: string[];
  checklist: ChecklistItem[];
  estimatedHours?: number;
  cycle?: string;
  module?: string;
}

export const EMPTY_TASK_FORM: TaskFormState = {
  title: '',
  description: '',
  priority: 'medium',
  dueDate: '',
  assignedTo: [],
  status: 'todo',
  tags: [],
  checklist: [],
  estimatedHours: 0,
  cycle: '',
  module: '',
};

export function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <Label
      className="leading-normal"
      style={{
        display: 'block',
        fontSize: 12,
        fontFamily: 'Outfit, sans-serif',
        letterSpacing: '0.06em',
        color: 'var(--text-secondary)',
        textTransform: 'uppercase',
        marginBottom: 8,
        fontWeight: 500,
      }}
    >
      {children}
    </Label>
  );
}
