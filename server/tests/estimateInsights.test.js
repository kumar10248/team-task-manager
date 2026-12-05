const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { computeEstimateInsights } = require('../src/utils/estimateInsights');

const done = (estimatedHours, loggedMinutes, assignedTo, tags = []) => ({
  status: 'done',
  estimatedHours,
  loggedMinutes,
  assignedTo,
  tags,
});

describe('computeEstimateInsights', () => {
  it('computes a median ratio per user once there are enough samples', () => {
    const { users } = computeEstimateInsights([
      done(2, 240, ['u1']), // 2.0
      done(4, 360, ['u1']), // 1.5
      done(1, 60, ['u1']), // 1.0
      done(1, 600, ['u1']), // 10.0 — outlier, median ignores it
    ]);
    assert.equal(users.u1.overall.sampleSize, 4);
    assert.equal(users.u1.overall.ratio, 1.75);
  });

  it('returns null overall below the sample threshold', () => {
    const { users } = computeEstimateInsights([done(2, 120, ['u1']), done(2, 120, ['u1'])]);
    assert.equal(users.u1.overall, null);
  });

  it('skips unfinished tasks, missing estimates, missing logs, and extreme ratios', () => {
    const { users } = computeEstimateInsights([
      { ...done(2, 120, ['u1']), status: 'in_progress' },
      done(0, 120, ['u1']),
      done(2, 0, ['u1']),
      done(0.1, 6000, ['u1']), // ratio 1000
    ]);
    assert.deepEqual(users, {});
  });

  it('credits every assignee and groups by lower-cased tag', () => {
    const { users } = computeEstimateInsights([
      done(1, 120, ['u1', { _id: 'u2' }], ['Backend']),
      done(1, 120, ['u1', 'u2'], ['backend']),
      done(1, 120, ['u1'], ['backend', 'api']),
    ]);
    assert.equal(users.u1.tags.backend.ratio, 2);
    assert.equal(users.u1.tags.backend.sampleSize, 3);
    assert.equal(users.u1.tags.api, undefined);
    assert.equal(users.u2.overall, null);
  });
});
