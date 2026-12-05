/**
 * Task dependencies: "A is blocked by B" edges within one project.
 */
const MAX_BLOCKERS = 20;

function normalizeBlockedBy(raw, selfId = null) {
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const self = selfId ? String(selfId) : null;
  const ids = list
    .map((v) => String((v && v._id) || v || '').trim())
    .filter((id) => /^[a-f0-9]{24}$/i.test(id) && id !== self);
  return [...new Set(ids)].slice(0, MAX_BLOCKERS);
}

/**
 * Would making `taskId` blocked by `blockers` create a loop?
 * `edges` maps every task id in the project to its current blockedBy ids.
 * Returns the id of a blocker that already (transitively) waits on taskId, or null.
 */
function findCycle(taskId, blockers, edges) {
  const target = String(taskId);
  for (const start of blockers) {
    const stack = [String(start)];
    const seen = new Set();
    while (stack.length) {
      const cur = stack.pop();
      if (cur === target) return String(start);
      if (seen.has(cur)) continue;
      seen.add(cur);
      for (const next of edges.get(cur) || []) stack.push(String(next));
    }
  }
  return null;
}

module.exports = { normalizeBlockedBy, findCycle, MAX_BLOCKERS };
