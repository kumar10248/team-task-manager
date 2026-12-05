const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { eligibleRecipients, monthRange, buildKudosRecap } = require('../src/utils/kudos');

describe('eligibleRecipients', () => {
  it('only allows finished tasks and returns their assignees', () => {
    assert.equal(eligibleRecipients({ targetType: 'task', task: { status: 'in_progress', assignedTo: ['a'] } }).ok, false);
    const r = eligibleRecipients({ targetType: 'task', task: { status: 'done', title: 'Ship', assignedTo: ['a', { _id: 'b' }] } });
    assert.deepEqual(r.recipients, ['a', 'b']);
    assert.equal(eligibleRecipients({ targetType: 'task', task: { status: 'done', assignedTo: [] } }).ok, false);
  });

  it('thanks comment authors but not activity entries or deleted comments', () => {
    const task = { title: 'T' };
    assert.deepEqual(eligibleRecipients({ targetType: 'comment', task, comment: { user: 'c', type: 'comment' } }).recipients, ['c']);
    assert.equal(eligibleRecipients({ targetType: 'comment', task, comment: { user: 'c', type: 'activity' } }).ok, false);
    assert.equal(eligibleRecipients({ targetType: 'comment', task, comment: { user: 'c', isDeleted: true } }).ok, false);
  });

  it('thanks doc creator and last editor once each', () => {
    const r = eligibleRecipients({ targetType: 'doc', doc: { title: 'Spec', createdBy: 'a', lastEditedBy: 'a' } });
    assert.deepEqual(r.recipients, ['a']);
    assert.equal(eligibleRecipients({ targetType: 'nope' }).ok, false);
  });
});

describe('monthRange & buildKudosRecap', () => {
  it('parses months and falls back to the current one', () => {
    const r = monthRange('2026-02');
    assert.equal(r.start.toISOString(), '2026-02-01T00:00:00.000Z');
    assert.equal(r.end.toISOString(), '2026-03-01T00:00:00.000Z');
    assert.equal(monthRange('garbage', new Date('2026-12-06')).key, '2026-12');
  });

  it('summarises received kudos by type and giver', () => {
    const recap = buildKudosRecap(
      [
        { from: { _id: 'x', name: 'X' }, targetType: 'task' },
        { from: { _id: 'x', name: 'X' }, targetType: 'doc' },
        { from: { _id: 'y', name: 'Y' }, targetType: 'task' },
      ],
      4,
    );
    assert.equal(recap.receivedCount, 3);
    assert.equal(recap.givenCount, 4);
    assert.deepEqual(recap.byType, { task: 2, comment: 0, doc: 1 });
    assert.equal(recap.uniqueGivers, 2);
    assert.equal(recap.topGivers[0].user.name, 'X');
    assert.equal(recap.topGivers[0].count, 2);
  });
});
