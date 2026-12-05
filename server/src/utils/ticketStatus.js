const crypto = require('crypto');

/** Unguessable, URL-safe token for a client's public status link. */
function generateTrackingToken() {
  return crypto.randomBytes(24).toString('base64url');
}

const STAGES = ['received', 'reviewed', 'in_progress', 'done'];

/**
 * Builds what a client may see about their ticket. Deliberately excludes
 * internal details: assignees, comments, internal task title, emails.
 */
function buildPublicTicketStatus(ticket, project, task, cycle) {
  let stage = 'received';
  let outcome = null; // 'declined' | 'canceled' | null
  let progress = null;
  let expectedBy = null;
  let completedAt = null;

  if (ticket.status === 'declined') {
    stage = 'reviewed';
    outcome = 'declined';
  } else if (ticket.status === 'accepted') {
    stage = 'reviewed';
    if (task) {
      if (task.status === 'canceled') {
        outcome = 'canceled';
      } else if (task.status === 'done') {
        stage = 'done';
        completedAt = task.completedAt || null;
      } else if (task.status === 'in_progress' || task.status === 'in_review') {
        stage = 'in_progress';
      }

      const items = Array.isArray(task.checklist) ? task.checklist : [];
      if (items.length) {
        progress = { completed: items.filter((i) => i.completed).length, total: items.length };
      }
      if (stage !== 'done' && !outcome) {
        expectedBy = task.dueDate || (cycle && cycle.endDate) || null;
      }
    }
  }

  return {
    project: { name: project?.name || '', color: project?.color || null },
    ticket: {
      reference: String(ticket._id).slice(-6).toUpperCase(),
      title: ticket.title,
      category: ticket.category,
      submittedAt: ticket.createdAt,
      reviewedAt: ticket.reviewedAt || null,
    },
    stages: STAGES,
    stage,
    outcome,
    declineReason: outcome === 'declined' ? ticket.declineReason || '' : '',
    progress,
    expectedBy,
    completedAt,
  };
}

module.exports = { generateTrackingToken, buildPublicTicketStatus, STAGES };
