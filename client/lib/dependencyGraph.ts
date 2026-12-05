/**
 * Dependency graph layout + critical path for project tasks.
 * Pure functions so they can be unit-tested without React.
 */

export interface GraphTaskInput {
  _id: string;
  title: string;
  status: string;
  estimatedHours?: number;
  loggedMinutes?: number;
  blockedBy?: (string | { _id: string })[];
}

export interface GraphNode {
  id: string;
  layer: number;
  row: number;
  remainingHours: number;
  isDone: boolean;
  /** Unfinished and every blocker is done (or it has none). */
  isReady: boolean;
  /** Has at least one unfinished blocker. */
  isBlocked: boolean;
  onCriticalPath: boolean;
}

export interface GraphEdge {
  from: string; // blocker
  to: string; // blocked task
  onCriticalPath: boolean;
}

export interface DependencyGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  layers: number;
  maxRows: number;
  criticalPath: string[]; // ordered, first task to start → last to finish
  criticalHours: number;
  unlinkedCount: number;
}

const DONE = new Set(['done']);

function blockerIds(t: GraphTaskInput): string[] {
  return (t.blockedBy || []).map((b) => (typeof b === 'string' ? b : b._id));
}

/** Remaining work for a task; unestimated unfinished tasks count as 1h so they still matter. */
export function remainingHours(t: GraphTaskInput): number {
  if (DONE.has(t.status)) return 0;
  const est = Number(t.estimatedHours) || 0;
  if (est <= 0) return 1;
  return Math.max(est - (Number(t.loggedMinutes) || 0) / 60, 0.5);
}

export function buildDependencyGraph(allTasks: GraphTaskInput[]): DependencyGraph {
  const tasks = allTasks.filter((t) => t.status !== 'canceled');
  const byId = new Map(tasks.map((t) => [t._id, t]));

  // Keep only edges where both ends exist (ignores deleted/canceled tasks).
  const preds = new Map<string, string[]>();
  const succs = new Map<string, string[]>();
  const linked = new Set<string>();
  for (const t of tasks) {
    for (const b of blockerIds(t)) {
      if (!byId.has(b) || b === t._id) continue;
      if (!preds.has(t._id)) preds.set(t._id, []);
      preds.get(t._id)!.push(b);
      if (!succs.has(b)) succs.set(b, []);
      succs.get(b)!.push(t._id);
      linked.add(t._id);
      linked.add(b);
    }
  }

  const ids = tasks.filter((t) => linked.has(t._id)).map((t) => t._id);

  // Longest-path layering (Kahn order); a stray cycle just stops propagating.
  const indeg = new Map(ids.map((id) => [id, (preds.get(id) || []).length]));
  const layer = new Map(ids.map((id) => [id, 0]));
  const queue = ids.filter((id) => indeg.get(id) === 0);
  const order: string[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    order.push(id);
    for (const s of succs.get(id) || []) {
      layer.set(s, Math.max(layer.get(s)!, layer.get(id)! + 1));
      indeg.set(s, indeg.get(s)! - 1);
      if (indeg.get(s) === 0) queue.push(s);
    }
  }
  for (const id of ids) if (!order.includes(id)) order.push(id);

  // Critical path over unfinished work: dist = own remaining + longest unfinished predecessor chain.
  const dist = new Map<string, number>();
  const via = new Map<string, string | null>();
  for (const id of order) {
    const t = byId.get(id)!;
    const own = remainingHours(t);
    let best = 0;
    let bestPred: string | null = null;
    for (const p of preds.get(id) || []) {
      if (DONE.has(byId.get(p)!.status)) continue;
      const d = dist.get(p) ?? 0;
      if (d > best) { best = d; bestPred = p; }
    }
    dist.set(id, DONE.has(t.status) ? 0 : own + best);
    via.set(id, DONE.has(t.status) ? null : bestPred);
  }
  let end: string | null = null;
  for (const id of ids) {
    if ((dist.get(id) || 0) > (end ? dist.get(end)! : 0)) end = id;
  }
  const criticalPath: string[] = [];
  for (let cur = end; cur; cur = via.get(cur) ?? null) criticalPath.unshift(cur);
  const criticalSet = new Set(criticalPath);
  const criticalEdges = new Set(criticalPath.slice(1).map((id, i) => `${criticalPath[i]}>${id}`));

  // Row order within each layer: sort by average row of predecessors (one barycenter pass).
  const layers = new Map<number, string[]>();
  for (const id of order) {
    const l = layer.get(id)!;
    if (!layers.has(l)) layers.set(l, []);
    layers.get(l)!.push(id);
  }
  const row = new Map<string, number>();
  const layerKeys = [...layers.keys()].sort((a, b) => a - b);
  for (const l of layerKeys) {
    const list = layers.get(l)!;
    const score = (id: string) => {
      const ps = (preds.get(id) || []).filter((p) => row.has(p));
      if (!ps.length) return criticalSet.has(id) ? -1 : Number.MAX_SAFE_INTEGER;
      return ps.reduce((s, p) => s + row.get(p)!, 0) / ps.length;
    };
    list.sort((a, b) => score(a) - score(b) || (criticalSet.has(b) ? 1 : 0) - (criticalSet.has(a) ? 1 : 0));
    list.forEach((id, i) => row.set(id, i));
  }

  const nodes: GraphNode[] = ids.map((id) => {
    const t = byId.get(id)!;
    const isDone = DONE.has(t.status);
    const openBlockers = (preds.get(id) || []).filter((p) => !DONE.has(byId.get(p)!.status));
    return {
      id,
      layer: layer.get(id)!,
      row: row.get(id)!,
      remainingHours: Math.round(remainingHours(t) * 10) / 10,
      isDone,
      isReady: !isDone && openBlockers.length === 0,
      isBlocked: !isDone && openBlockers.length > 0,
      onCriticalPath: criticalSet.has(id),
    };
  });

  const edges: GraphEdge[] = [];
  for (const [to, ps] of preds) {
    for (const from of ps) edges.push({ from, to, onCriticalPath: criticalEdges.has(`${from}>${to}`) });
  }

  return {
    nodes,
    edges,
    layers: layerKeys.length,
    maxRows: Math.max(0, ...[...layers.values()].map((l) => l.length)),
    criticalPath,
    criticalHours: Math.round((end ? dist.get(end)! : 0) * 10) / 10,
    unlinkedCount: tasks.length - ids.length,
  };
}
