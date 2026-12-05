/**
 * Pure helpers for kudos: deciding who can be thanked for a piece of work,
 * and summarising a person's month for their recap.
 */

function idOf(ref) {
  if (!ref) return null;
  return (ref._id || ref).toString();
}

/**
 * Works out the eligible recipients for a kudos target.
 * Returns { ok: true, recipients, title } or { ok: false, message }.
 */
function eligibleRecipients({ targetType, task, comment, doc }) {
  if (targetType === 'task') {
    if (!task) return { ok: false, message: 'Task not found' };
    if (task.status !== 'done') return { ok: false, message: 'Kudos can only be given on finished tasks' };
    const assignees = (Array.isArray(task.assignedTo) ? task.assignedTo : [task.assignedTo]).map(idOf).filter(Boolean);
    if (!assignees.length) return { ok: false, message: 'This task has no assignees to thank' };
    return { ok: true, recipients: assignees, title: task.title };
  }
  if (targetType === 'comment') {
    if (!task) return { ok: false, message: 'Task not found' };
    if (!comment || comment.isDeleted) return { ok: false, message: 'Comment not found' };
    if (comment.type === 'activity') return { ok: false, message: 'Kudos can only be given on written comments' };
    return { ok: true, recipients: [idOf(comment.user)], title: `Comment on "${task.title}"` };
  }
  if (targetType === 'doc') {
    if (!doc) return { ok: false, message: 'Doc not found' };
    const authors = [...new Set([idOf(doc.createdBy), idOf(doc.lastEditedBy)].filter(Boolean))];
    return { ok: true, recipients: authors, title: doc.title };
  }
  return { ok: false, message: 'Invalid kudos target' };
}

/** "2026-12" → [start, end) in UTC. Falls back to the current month. */
function monthRange(month, now = new Date()) {
  const m = /^(\d{4})-(\d{2})$/.exec(month || '');
  const year = m ? Number(m[1]) : now.getUTCFullYear();
  const mon = m ? Number(m[2]) - 1 : now.getUTCMonth();
  const start = new Date(Date.UTC(year, mon, 1));
  const end = new Date(Date.UTC(year, mon + 1, 1));
  const key = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, '0')}`;
  return { start, end, key };
}

/**
 * @param {Array<{from:any,to:any,targetType:string,project:any,createdAt:Date}>} received kudos received in the month
 * @param {number} givenCount kudos the person gave in the month
 */
function buildKudosRecap(received, givenCount) {
  const byType = { task: 0, comment: 0, doc: 0 };
  const givers = new Map();
  for (const k of received) {
    byType[k.targetType] = (byType[k.targetType] || 0) + 1;
    const g = k.from && typeof k.from === 'object' && k.from.name ? k.from : null;
    const gid = idOf(k.from);
    if (!givers.has(gid)) givers.set(gid, { user: g ? { _id: gid, name: g.name, avatar: g.avatar || null } : { _id: gid }, count: 0 });
    givers.get(gid).count += 1;
  }
  const topGivers = [...givers.values()].sort((a, b) => b.count - a.count).slice(0, 5);
  return { receivedCount: received.length, givenCount, byType, uniqueGivers: givers.size, topGivers };
}

module.exports = { eligibleRecipients, monthRange, buildKudosRecap };
