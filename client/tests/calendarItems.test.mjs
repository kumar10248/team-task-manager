import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { dueDayKey } from '../lib/timezone.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadCalendarItemsModule() {
  const source = readFileSync(resolve(__dirname, '../lib/calendarItems.ts'), 'utf8')
    .replace(/import\s*\{[^}]*\}\s*from\s*['"]\.\/timezone['"];?\s*/g, '');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const mod = { exports: {} };
  const fn = new Function('exports', 'module', 'dueDayKey', outputText);
  fn(mod.exports, mod, dueDayKey);
  return mod.exports;
}

const { buildCalendarDayBuckets, calendarDateKey, localDayKey } = loadCalendarItemsModule();

describe('calendarItems day bucketing for tasks, meetings, cycles, and modules', () => {
  it('groups tasks, meetings, cycles, and modules accurately by calendar day', () => {
    const meetingStart = new Date(2026, 11, 12, 10, 30, 0).toISOString();
    const cancelledStart = new Date(2026, 11, 12, 14, 0, 0).toISOString();
    const expectedMeetingKey = localDayKey(meetingStart);

    const buckets = buildCalendarDayBuckets({
      tasks: [
        {
          _id: 't1',
          title: 'Write specs',
          dueDate: '2026-12-10T00:00:00.000Z',
          status: 'todo',
          priority: 'medium',
        },
        {
          _id: 't2',
          title: 'Deploy hotfix',
          dueDate: '2026-12-11T17:30:00.000Z',
          dueTime: '23:00',
          dueTimezone: 'Asia/Kolkata',
          status: 'in_progress',
          priority: 'high',
        },
      ],
      meetings: [
        {
          _id: 'm1',
          title: 'Design Sync',
          startTime: meetingStart,
          endTime: new Date(2026, 11, 12, 11, 0, 0).toISOString(),
          status: 'scheduled',
        },
        {
          _id: 'm2',
          title: 'Cancelled Sync',
          startTime: cancelledStart,
          endTime: new Date(2026, 11, 12, 14, 30, 0).toISOString(),
          status: 'cancelled',
        },
      ],
      cycles: [
        {
          _id: 'c1',
          name: 'Sprint 4',
          project: 'p1',
          startDate: '2026-12-08T00:00:00.000Z',
          endDate: '2026-12-22T00:00:00.000Z',
          status: 'current',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      modules: [
        {
          _id: 'mod1',
          name: 'Auth Revamp',
          project: 'p1',
          status: 'in_progress',
          startDate: '2026-12-09T00:00:00.000Z',
          targetDate: '2026-12-19T00:00:00.000Z',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
        {
          _id: 'mod2',
          name: 'Dropped Scope',
          project: 'p1',
          status: 'canceled',
          startDate: '2026-12-14T00:00:00.000Z',
          targetDate: '2026-12-15T00:00:00.000Z',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
    });

    assert.equal(calendarDateKey('2026-12-08T00:00:00.000Z'), '2026-12-08');
    assert.deepEqual(buckets.tasksByDate['2026-12-10'].map((t) => t._id), ['t1']);
    assert.deepEqual(buckets.tasksByDate['2026-12-11'].map((t) => t._id), ['t2']);

    assert.deepEqual(buckets.meetingsByDate[expectedMeetingKey].map((m) => m._id), ['m1']);

    assert.equal(buckets.cycleMilestonesByDate['2026-12-08'][0].kind, 'start');
    assert.equal(buckets.cycleMilestonesByDate['2026-12-22'][0].kind, 'end');
    assert.equal(buckets.cycleRanges.length, 1);
    assert.equal(buckets.cycleRanges[0].startKey, '2026-12-08');
    assert.equal(buckets.cycleRanges[0].endKey, '2026-12-22');

    assert.equal(buckets.moduleMilestonesByDate['2026-12-09'][0].kind, 'start');
    assert.equal(buckets.moduleMilestonesByDate['2026-12-19'][0].kind, 'target');
    assert.equal(buckets.moduleMilestonesByDate['2026-12-14'], undefined);
  });

  it('respects cycleFilter and moduleFilter selections', () => {
    const cycles = [
      { _id: 'c1', name: 'Sprint 1', project: 'p1', startDate: '2026-12-01T00:00:00.000Z', endDate: '2026-12-07T00:00:00.000Z', status: 'completed', createdAt: '', updatedAt: '' },
      { _id: 'c2', name: 'Sprint 2', project: 'p1', startDate: '2026-12-08T00:00:00.000Z', endDate: '2026-12-14T00:00:00.000Z', status: 'current', createdAt: '', updatedAt: '' },
    ];
    const modules = [
      { _id: 'm1', name: 'Payments', project: 'p1', status: 'planned', targetDate: '2026-12-10T00:00:00.000Z', createdAt: '', updatedAt: '' },
      { _id: 'm2', name: 'Analytics', project: 'p1', status: 'planned', targetDate: '2026-12-18T00:00:00.000Z', createdAt: '', updatedAt: '' },
    ];

    const filtered = buildCalendarDayBuckets({
      tasks: [],
      meetings: [],
      cycles,
      modules,
      cycleFilter: 'c2',
      moduleFilter: 'unassigned',
    });

    assert.equal(filtered.cycleMilestonesByDate['2026-12-01'], undefined);
    assert.equal(filtered.cycleMilestonesByDate['2026-12-08'][0].cycle._id, 'c2');
    assert.deepEqual(filtered.moduleMilestonesByDate, {});
  });
});
