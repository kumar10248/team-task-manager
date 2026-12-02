'use client';
import { STATUS_COLS } from './projectShared';
import KanbanColumn from './KanbanColumn';
import { Task, TaskStatus, ChecklistItem } from '@/lib/api';

interface BoardTabProps {
  tasksByStatus: Record<TaskStatus, Task[]>;
  isLocked: boolean;
  myRole: 'admin' | 'member';
  currentUserId?: string;
  onDropTask: (taskId: string, status: TaskStatus) => void;
  onStatusChange: (taskId: string, status: TaskStatus) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onOpenComments: (task: Task) => void;
  onUpdateChecklist: (taskId: string, checklist: ChecklistItem[]) => void;
}

export default function BoardTab({
  tasksByStatus,
  isLocked,
  myRole,
  currentUserId,
  onDropTask,
  onStatusChange,
  onEdit,
  onDelete,
  onOpenComments,
  onUpdateChecklist,
}: BoardTabProps) {
  return (
    <div
      className="kanban-board-container"
      style={isLocked ? { filter: 'blur(5px)', opacity: 0.35, pointerEvents: 'none', userSelect: 'none' } : undefined}
    >
      {STATUS_COLS.map((col) => (
        <KanbanColumn
          key={col.key}
          col={col}
          tasks={tasksByStatus[col.key] || []}
          count={tasksByStatus[col.key]?.length ?? 0}
          myRole={myRole}
          currentUserId={currentUserId}
          onDropTask={onDropTask}
          onStatusChange={onStatusChange}
          onEdit={onEdit}
          onDelete={onDelete}
          onOpenComments={onOpenComments}
          onUpdateChecklist={onUpdateChecklist}
        />
      ))}
    </div>
  );
}
