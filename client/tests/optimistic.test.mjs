import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getErrorMessage, runOptimistic } from '../lib/optimistic.ts';

describe('runOptimistic', () => {
  it('applies optimistic state immediately before commit finishes and calls onSuccess without rollback', async () => {
    let tasks = [{ id: 't1', status: 'todo' }];
    let rolledBack = false;
    let successPayload = null;
    let observedDuringCommit = null;

    const res = await runOptimistic({
      snapshot: () => tasks,
      apply: () => {
        tasks = tasks.map((t) => (t.id === 't1' ? { ...t, status: 'done' } : t));
      },
      commit: async () => {
        observedDuringCommit = tasks[0].status;
        return { saved: true, serverStatus: 'done' };
      },
      rollback: (prev) => {
        rolledBack = true;
        tasks = prev;
      },
      onSuccess: (data, prev) => {
        successPayload = { data, prevStatus: prev[0].status };
      },
    });

    assert.equal(observedDuringCommit, 'done');
    assert.equal(rolledBack, false);
    assert.deepEqual(res, { ok: true, data: { saved: true, serverStatus: 'done' } });
    assert.deepEqual(successPayload, {
      data: { saved: true, serverStatus: 'done' },
      prevStatus: 'todo',
    });
    assert.equal(tasks[0].status, 'done');
  });

  it('rolls back exact snapshot state and invokes onError when commit fails', async () => {
    let items = [
      { id: '1', title: 'Alpha' },
      { id: '2', title: 'Beta' },
    ];
    let draftInput = 'Gamma';
    let onSuccessCalled = false;
    let errorMessage = '';
    let observedDuringCommit = null;

    const serverErr = new Error('Server rejected mutation');
    const res = await runOptimistic({
      snapshot: () => ({ prevItems: items, prevInput: draftInput }),
      apply: () => {
        items = [...items, { id: 'temp-3', title: draftInput }];
        draftInput = '';
      },
      commit: async () => {
        observedDuringCommit = { count: items.length, draftInput };
        throw serverErr;
      },
      rollback: (snap) => {
        items = snap.prevItems;
        draftInput = snap.prevInput;
      },
      onSuccess: () => {
        onSuccessCalled = true;
      },
      onError: (err) => {
        errorMessage = getErrorMessage(err, 'Fallback error');
      },
    });

    assert.deepEqual(observedDuringCommit, { count: 3, draftInput: '' });
    assert.equal(onSuccessCalled, false);
    assert.equal(res.ok, false);
    assert.equal(res.error, serverErr);
    assert.equal(errorMessage, 'Server rejected mutation');
    assert.deepEqual(items, [
      { id: '1', title: 'Alpha' },
      { id: '2', title: 'Beta' },
    ]);
    assert.equal(draftInput, 'Gamma');
  });

  it('uses fallback message in getErrorMessage for non-Error values and empty Error messages', () => {
    assert.equal(getErrorMessage(new Error(''), 'Default msg'), 'Default msg');
    assert.equal(getErrorMessage('string error', 'Default msg'), 'Default msg');
    assert.equal(getErrorMessage(new Error('Boom'), 'Default msg'), 'Boom');
  });
});
