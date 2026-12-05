import React from 'react';
import { Label } from '@/components/ui/label';
import { Task, TaskStatus, TaskPriority, ChecklistItem, User as ApiUser } from '@/lib/api';

export const STATUS_COLS: Array<{ key: TaskStatus; label: string; color: string }> = [
  { key: 'backlog',     label: 'Backlog',     color: '#94A3B8' },
  { key: 'todo',        label: 'To Do',       color: '#64748B' },
  { key: 'in_progress', label: 'In Progress', color: '#2547D0' },
  { key: 'in_review',   label: 'In Review',   color: '#D97706' },
  { key: 'done',        label: 'Done',        color: '#16A34A' },
  { key: 'canceled',    label: 'Canceled',    color: '#CBD5E1' },
];

export const PRIORITIES: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];
export const ROLES: Array<'admin' | 'member'> = ['admin', 'member'];
export const DEFAULT_TAG_PRESETS = ['bug', 'feature', 'frontend', 'backend', 'design', 'v1.0'];

export const PRIORITY_COLORS: Record<TaskPriority, string> = {
  low: '#64748B',
  medium: '#D97706',
  high: '#DC2626',
  urgent: '#991B1B',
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
  /** Optional "HH:MM"; with dueTimezone makes the deadline an exact time. */
  dueTime?: string;
  dueTimezone?: string;
  assignedTo: string[];
  status: TaskStatus;
  tags: string[];
  checklist: ChecklistItem[];
  estimatedHours?: number;
  cycle?: string;
  module?: string;
  blockedBy?: string[];
}

export const EMPTY_TASK_FORM: TaskFormState = {
  title: '',
  description: '',
  priority: 'medium',
  dueDate: '',
  dueTime: '',
  dueTimezone: '',
  assignedTo: [],
  status: 'todo',
  tags: [],
  checklist: [],
  estimatedHours: 0,
  cycle: '',
  module: '',
  blockedBy: [],
};

export function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <Label
      className="leading-normal"
      style={{
        display: 'block',
        fontSize: 14,
        color: 'var(--color-text)',
        marginBottom: 8,
        fontWeight: 500,
      }}
    >
      {children}
    </Label>
  );
}
