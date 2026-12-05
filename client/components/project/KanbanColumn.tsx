'use client';
import { useState } from 'react';
import { Task, TaskStatus, ChecklistItem } from '@/lib/api';
import TaskCard from './TaskCard';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export interface KanbanColumnProps {
  col: { key: TaskStatus; label: string; color: string };
  tasks: Task[];
  count: number;
  myRole: 'admin' | 'member';
  currentUserId?: string;
  onDropTask: (taskId: string, targetStatus: TaskStatus) => void;
  onStatusChange: (taskId: string, status: TaskStatus) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onOpenComments: (task: Task) => void;
  onUpdateChecklist?: (taskId: string, checklist: ChecklistItem[]) => void;
}

export default function KanbanColumn({
  col,
  tasks,
  count,
  myRole,
  currentUserId,
  onDropTask,
  onStatusChange,
  onEdit,
  onDelete,
  onOpenComments,
  onUpdateChecklist,
}: KanbanColumnProps) {
  const [isOver, setIsOver] = useState(false);

  return (
    <Card
      className="kanban-column gap-0 overflow-visible py-0 ring-0"
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (!isOver) setIsOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsOver(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsOver(false);
        const taskId = e.dataTransfer.getData('text/plain');
        if (taskId) {
          onDropTask(taskId, col.key);
        }
      }}
      style={{
        background: isOver ? 'var(--color-primary-soft)' : 'var(--color-bg)',
        borderRadius: 12,
        padding: 16,
        border: isOver ? '1px dashed var(--color-primary)' : '1px solid var(--color-border)',
        boxShadow: 'none',
        transition: 'background-color 0.15s ease, border-color 0.15s ease',
        minHeight: 460,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Column Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, padding: '0 4px' }}>
        <div style={{ width: 8, height: 8, borderRadius: '50%', background: col.color }} />
        <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>
          {col.label}
        </span>
        <Badge
          variant="neutral"
          className="border-transparent"
          style={{
            fontSize: 12,
            fontWeight: 500,
            marginLeft: 'auto',
            padding: '2px 10px',
            borderRadius: 999,
          }}
        >
          {count}
        </Badge>
      </div>

      {/* Task Cards list */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        {tasks.map((t) => (
          <TaskCard
            key={t._id}
            task={t}
            myRole={myRole}
            currentUserId={currentUserId}
            onStatusChange={onStatusChange}
            onEdit={onEdit}
            onDelete={onDelete}
            onOpenComments={onOpenComments}
            onUpdateChecklist={onUpdateChecklist}
          />
        ))}

        {tasks.length === 0 && (
          <div
            style={{
              flex: 1,
              minHeight: 120,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 14,
              color: isOver ? 'var(--color-primary)' : 'var(--color-text-muted)',
              border: isOver ? '1px dashed var(--color-primary)' : '1px dashed var(--color-border)',
              borderRadius: 8,
              background: 'transparent',
              transition: 'color 0.15s ease, border-color 0.15s ease',
            }}
          >
            {isOver ? `Drop to move to ${col.label}` : 'No tasks in this stage'}
          </div>
        )}
      </div>
    </Card>
  );
}
