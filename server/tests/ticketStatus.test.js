const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { buildPublicTicketStatus, generateTrackingToken } = require('../src/utils/ticketStatus');

const project = { name: 'Acme', color: '#f00' };
const base = { _id: '65f0c0ffee00000000abc123', title: 'Export to CSV', category: 'feature_request', createdAt: new Date('2026-12-01') };

describe('buildPublicTicketStatus', () => {
  it('starts at received while pending review', () => {
    const s = buildPublicTicketStatus({ ...base, status: 'pending_review' }, project, null, null);
    assert.equal(s.stage, 'received');
    assert.equal(s.outcome, null);
    assert.equal(s.ticket.reference, 'ABC123');
  });

  it('shows decline reason only when declined', () => {
    const s = buildPublicTicketStatus({ ...base, status: 'declined', declineReason: 'Out of scope' }, project, null, null);
    assert.equal(s.stage, 'reviewed');
    assert.equal(s.outcome, 'declined');
    assert.equal(s.declineReason, 'Out of scope');
  });

  it('follows the linked task and falls back to the cycle end date', () => {
    const task = {
      status: 'in_review',
      dueDate: null,
      checklist: [{ completed: true }, { completed: false }],
      assignedTo: ['secret'],
      title: 'internal name',
    };
    const s = buildPublicTicketStatus({ ...base, status: 'accepted' }, project, task, { endDate: new Date('2026-12-20') });
    assert.equal(s.stage, 'in_progress');
    assert.deepEqual(s.progress, { completed: 1, total: 2 });
    assert.equal(s.expectedBy.toISOString().slice(0, 10), '2026-12-20');
    assert.ok(!JSON.stringify(s).includes('secret'));
    assert.ok(!JSON.stringify(s).includes('internal name'));
  });

  it('reports done and canceled tasks without an expected date', () => {
    const done = buildPublicTicketStatus({ ...base, status: 'accepted' }, project, { status: 'done', completedAt: new Date(), dueDate: new Date() }, null);
    assert.equal(done.stage, 'done');
    assert.equal(done.expectedBy, null);
    const canceled = buildPublicTicketStatus({ ...base, status: 'accepted' }, project, { status: 'canceled' }, null);
    assert.equal(canceled.outcome, 'canceled');
  });

  it('generates long distinct tokens', () => {
    const a = generateTrackingToken();
    assert.equal(a.length, 32);
    assert.notEqual(a, generateTrackingToken());
  });
});
