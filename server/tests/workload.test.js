const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { computeWorkload, dayKey } = require('../src/utils/workload');

const now = new Date('2026-12-06T10:00:00Z');
const members = [
  { _id: 'u1', name: 'Asha' },
  { _id: 'u2', name: 'Ben' },
];

describe('computeWorkload', () => {
  it('buckets attendance and time logs by day in the viewer time zone', () => {
    // 2026-12-05T20:00Z is already Dec 6 in IST (UTC+5:30 → offset -330)
    const res = computeWorkload({
      members,
      attendance: [{ user: 'u1', clockIn: new Date('2026-12-05T20:00:00Z'), durationMinutes: 480 }],
      timeLogs: [{ user: 'u1', minutes: 90, loggedAt: new Date('2026-12-05T20:00:00Z') }],
      openTasks: [],
      now,
      days: 3,
      tzOffsetMinutes: -330,
    });
    assert.deepEqual(res.days, ['2026-12-04', '2026-12-05', '2026-12-06']);
    const asha = res.people.find((p) => p.user._id === 'u1');
    assert.equal(asha.days[2].workedHours, 8);
    assert.equal(asha.days[2].loggedHours, 1.5);
    assert.equal(asha.days[1].workedHours, 0);
  });

  it('splits remaining estimates across assignees and flags overload against capacity', () => {
    const res = computeWorkload({
      members,
      attendance: [{ user: 'u1', clockIn: new Date('2026-12-05T04:00:00Z'), durationMinutes: 360 }], // 6h/day capacity
      timeLogs: [],
      openTasks: [
        { status: 'in_progress', assignedTo: ['u1'], estimatedHours: 30, loggedMinutes: 0, dueDate: new Date('2026-12-08') },
        { status: 'todo', assignedTo: ['u1', 'u2'], estimatedHours: 10, loggedMinutes: 120, dueDate: new Date('2026-12-09') },
        { status: 'todo', assignedTo: ['u2'], estimatedHours: 0, dueDate: null },
        { status: 'done', assignedTo: ['u2'], estimatedHours: 50, dueDate: new Date('2026-12-07') },
      ],
      now,
      days: 7,
    });
    const [asha, ben] = res.people;
    assert.equal(asha.user._id, 'u1');
    assert.equal(asha.dailyCapacity, 6);
    assert.equal(asha.dueSoonHours, 34); // 30 + (10 - 2) / 2
    assert.equal(asha.status, 'overloaded'); // 34 > 6 * 5
    assert.equal(ben.remainingHours, 4);
    assert.equal(ben.unestimatedCount, 1);
    assert.equal(ben.capacityIsDefault, true);
    assert.equal(ben.status, 'ok');
  });

  it('marks people with no open tasks as idle and counts overdue work', () => {
    const res = computeWorkload({
      members,
      attendance: [],
      timeLogs: [],
      openTasks: [{ status: 'todo', assignedTo: ['u2'], estimatedHours: 1, dueDate: new Date('2026-12-01') }],
      now,
      days: 1,
    });
    assert.equal(res.people.find((p) => p.user._id === 'u1').status, 'idle');
    const ben = res.people.find((p) => p.user._id === 'u2');
    assert.equal(ben.overdueCount, 1);
    assert.equal(ben.status, 'busy');
  });

  it('dayKey shifts by the browser offset', () => {
    assert.equal(dayKey(new Date('2026-12-06T02:00:00Z'), 300), '2026-12-05'); // UTC-5
  });
});
