'use client';

import { useMemo } from 'react';
import { GitBranch, Flame } from 'lucide-react';
import type { Task } from '@/lib/api';
import { buildDependencyGraph } from '@/lib/dependencyGraph';
import { Card } from '@/components/ui/card';

const NODE_W = 220;
const NODE_H = 64;
const COL_GAP = 90;
const ROW_GAP = 22;
const PAD = 24;

const STATUS_LABEL: Record<string, string> = {
  backlog: 'Backlog',
  todo: 'To do',
  in_progress: 'In progress',
  in_review: 'In review',
  done: 'Done',
};

interface GraphTabProps {
  tasks: Task[];
  onOpenTask: (task: Task) => void;
  canEdit: boolean;
}

export default function GraphTab({ tasks, onOpenTask, canEdit }: GraphTabProps) {
  const graph = useMemo(() => buildDependencyGraph(tasks), [tasks]);
  const taskById = useMemo(() => new Map(tasks.map((t) => [t._id, t])), [tasks]);

  if (graph.nodes.length === 0) {
    return (
      <Card className="items-center gap-3 p-10 text-center">
        <GitBranch size={32} color="var(--color-text-muted)" />
        <div className="text-base font-semibold text-foreground">No task dependencies yet</div>
        <p className="max-w-md text-sm text-muted-foreground">
          Open a task and use <strong>Blocked by</strong> to say which tasks must finish first. The graph then shows the
          order of work and highlights the <span style={{ color: 'var(--color-danger-text)' }}>critical path</span>, the
          longest chain of remaining work that sets your finish date.
        </p>
        {!canEdit && <p className="text-xs text-muted-foreground">Project admins can add dependencies.</p>}
      </Card>
    );
  }

  const pos = (layer: number, row: number) => ({
    x: PAD + layer * (NODE_W + COL_GAP),
    y: PAD + row * (NODE_H + ROW_GAP),
  });
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
  const width = PAD * 2 + graph.layers * NODE_W + Math.max(graph.layers - 1, 0) * COL_GAP;
  const height = PAD * 2 + graph.maxRows * NODE_H + Math.max(graph.maxRows - 1, 0) * ROW_GAP;
  const readyCount = graph.nodes.filter((n) => n.isReady).length;
  const blockedCount = graph.nodes.filter((n) => n.isBlocked).length;

  return (
    <div className="flex flex-col gap-3">
      <Card className="flex-row flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 text-sm">
        <span className="inline-flex items-center gap-2 font-medium" style={{ color: 'var(--color-danger-text)' }}>
          <Flame size={16} />
          Critical path: {graph.criticalPath.length} task{graph.criticalPath.length === 1 ? '' : 's'} · ~{graph.criticalHours}h of work left
        </span>
        <span className="text-muted-foreground">{readyCount} ready to start</span>
        <span className="text-muted-foreground">{blockedCount} waiting on others</span>
        {graph.unlinkedCount > 0 && (
          <span className="text-muted-foreground">{graph.unlinkedCount} tasks without dependencies hidden</span>
        )}
        <span className="ml-auto flex items-center gap-3 text-xs text-muted-foreground">
          <Legend color="var(--color-danger)" label="Critical" />
          <Legend color="var(--color-success)" label="Ready" />
          <Legend color="var(--color-warning)" label="Blocked" />
          <Legend color="var(--color-border)" label="Done" />
        </span>
      </Card>

      <Card className="overflow-auto p-0">
        <svg width={width} height={height} role="img" aria-label="Task dependency graph" style={{ display: 'block' }}>
          <defs>
            {['normal', 'critical'].map((kind) => (
              <marker key={kind} id={`arrow-${kind}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill={kind === 'critical' ? 'var(--color-danger)' : 'var(--color-text-muted)'} />
              </marker>
            ))}
          </defs>

          {/* Edges first so nodes sit on top */}
          {graph.edges.map((e) => {
            const a = nodeById.get(e.from);
            const b = nodeById.get(e.to);
            if (!a || !b) return null;
            const p1 = pos(a.layer, a.row);
            const p2 = pos(b.layer, b.row);
            const x1 = p1.x + NODE_W;
            const y1 = p1.y + NODE_H / 2;
            const x2 = p2.x - 2;
            const y2 = p2.y + NODE_H / 2;
            const mid = (x1 + x2) / 2;
            return (
              <path
                key={`${e.from}-${e.to}`}
                d={`M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`}
                fill="none"
                stroke={e.onCriticalPath ? 'var(--color-danger)' : 'var(--color-text-muted)'}
                strokeOpacity={e.onCriticalPath ? 0.9 : 0.35}
                strokeWidth={e.onCriticalPath ? 2.5 : 1.25}
                markerEnd={`url(#arrow-${e.onCriticalPath ? 'critical' : 'normal'})`}
              />
            );
          })}

          {graph.nodes.map((n) => {
            const t = taskById.get(n.id);
            if (!t) return null;
            const { x, y } = pos(n.layer, n.row);
            const accent = n.isDone
              ? 'var(--color-border)'
              : n.onCriticalPath
              ? 'var(--color-danger)'
              : n.isReady
              ? 'var(--color-success)'
              : 'var(--color-warning)';
            const assignees = (Array.isArray(t.assignedTo) ? t.assignedTo : t.assignedTo ? [t.assignedTo] : [])
              .map((a) => (typeof a === 'object' && a ? a.name : ''))
              .filter(Boolean);
            return (
              <g
                key={n.id}
                transform={`translate(${x}, ${y})`}
                onClick={() => onOpenTask(t)}
                onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') onOpenTask(t); }}
                tabIndex={0}
                role="button"
                aria-label={`${t.title}, ${STATUS_LABEL[t.status] || t.status}${n.onCriticalPath ? ', on critical path' : ''}`}
                style={{ cursor: 'pointer', opacity: n.isDone ? 0.55 : 1 }}
              >
                <title>{`${t.title}\n${STATUS_LABEL[t.status] || t.status} · ${n.remainingHours}h left${assignees.length ? `\n${assignees.join(', ')}` : ''}`}</title>
                <rect
                  width={NODE_W}
                  height={NODE_H}
                  rx={10}
                  fill="var(--color-surface)"
                  stroke={accent}
                  strokeWidth={n.onCriticalPath ? 2 : 1.25}
                />
                <rect width={4} height={NODE_H - 16} x={0} y={8} rx={2} fill={accent} />
                <foreignObject x={12} y={8} width={NODE_W - 20} height={NODE_H - 16}>
                  <div style={{ fontSize: 12, lineHeight: 1.3, color: 'var(--color-text)', overflow: 'hidden' }}>
                    <div
                      style={{
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        textDecoration: n.isDone ? 'line-through' : undefined,
                      }}
                    >
                      {t.title}
                    </div>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: 11, marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {n.isDone ? 'Done' : n.isReady ? 'Ready' : 'Blocked'} · {STATUS_LABEL[t.status] || t.status}
                      {!n.isDone && ` · ${n.remainingHours}h`}
                      {assignees.length > 0 && ` · ${assignees[0].split(' ')[0]}${assignees.length > 1 ? ` +${assignees.length - 1}` : ''}`}
                    </div>
                  </div>
                </foreignObject>
              </g>
            );
          })}
        </svg>
      </Card>
      <p className="text-xs text-muted-foreground">
        Arrows point from a task to the work it unblocks. Click a task to open it. Unestimated tasks count as 1h.
      </p>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span style={{ width: 10, height: 10, borderRadius: 3, border: `2px solid ${color}` }} />
      {label}
    </span>
  );
}
