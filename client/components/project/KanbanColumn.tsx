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
        background: isOver ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.01)',
        borderRadius: 16,
        padding: 16,
        border: isOver ? `2px dashed ${col.color}` : '1px solid rgba(255,255,255,0.03)',
        boxShadow: isOver ? `0 0 24px -4px ${col.color}35` : 'none',
        transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
        minHeight: 460,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Column Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18, padding: '0 4px' }}>
        <div style={{ width: 10, height: 10, borderRadius: '50%', background: col.color, boxShadow: `0 0 10px ${col.color}` }} />
        <span style={{ fontSize: 13, fontFamily: 'Outfit, sans-serif', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-primary)' }}>
          {col.label}
        </span>
        <Badge
          variant="outline"
          className="border-transparent"
          style={{
            fontSize: 12,
            fontFamily: 'Outfit, sans-serif',
            fontWeight: 600,
            color: count > 0 ? 'var(--text-primary)' : 'var(--text-muted)',
            marginLeft: 'auto',
            background: isOver ? `${col.color}25` : 'rgba(255,255,255,0.05)',
            padding: '2px 10px',
            borderRadius: 12,
            transition: 'all 0.2s',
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
              fontSize: 13,
              fontFamily: 'Outfit, sans-serif',
              color: isOver ? col.color : 'var(--text-muted)',
              border: isOver ? `1px dashed ${col.color}` : '1px dashed rgba(255,255,255,0.05)',
              borderRadius: 12,
              background: isOver ? `${col.color}08` : 'transparent',
              transition: 'all 0.2s',
            }}
          >
            {isOver ? `Drop to move to ${col.label}` : 'No tasks in this stage'}
          </div>
        )}
      </div>
    </Card>
  );
}
