const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { buildMoraleTrend } = require('../src/utils/morale');

describe('buildMoraleTrend', () => {
  const days = ['2026-12-01', '2026-12-02'];

  it('hides days with too few responses to stay anonymous', () => {
    const res = buildMoraleTrend(
      [
        { user: 'a', day: '2026-12-01', energy: 2 },
        { user: 'b', day: '2026-12-01', energy: 4 },
        { user: 'a', day: '2026-12-02', energy: 1 },
        { user: 'b', day: '2026-12-02', energy: 2 },
        { user: 'c', day: '2026-12-02', energy: 5 },
      ],
      days,
      'a',
    );
    assert.equal(res.series[0].average, null);
    assert.equal(res.series[0].responses, 2);
    assert.equal(res.series[1].average, 2.7);
    assert.equal(res.series[1].lowShare, 0.7);
    assert.equal(res.overallAverage, 2.7);
  });

  it('always returns the viewer their own answers', () => {
    const res = buildMoraleTrend([{ user: 'a', day: '2026-12-01', energy: 4 }], days, 'a');
    assert.equal(res.series[0].mine, 4);
    assert.equal(res.series[1].mine, null);
  });

  it('ignores out-of-range values and unknown days', () => {
    const res = buildMoraleTrend(
      [{ user: 'a', day: '2026-11-01', energy: 3 }, { user: 'a', day: '2026-12-01', energy: 9 }],
      days,
      'a',
      1,
    );
    assert.equal(res.series[0].responses, 0);
  });

  it('computes week-over-week change', () => {
    const many = [];
    const keys = [];
    for (let i = 1; i <= 14; i += 1) {
      const day = `2026-12-${String(i).padStart(2, '0')}`;
      keys.push(day);
      for (const u of ['a', 'b', 'c']) many.push({ user: u, day, energy: i <= 7 ? 2 : 4 });
    }
    assert.equal(buildMoraleTrend(many, keys).weekOverWeek, 2);
  });
});

describe('check-in day validation', () => {
  const { _isPlausibleToday } = require('../src/controllers/checkin.controller');
  const now = new Date('2026-12-06T10:00:00Z');
  it('accepts today and neighbouring days only', () => {
    assert.equal(_isPlausibleToday('2026-12-06', now), true);
    assert.equal(_isPlausibleToday('2026-12-07', now), true);
    assert.equal(_isPlausibleToday('2026-12-05', now), true);
    assert.equal(_isPlausibleToday('2026-12-01', now), false);
    assert.equal(_isPlausibleToday('nope', now), false);
  });
});
