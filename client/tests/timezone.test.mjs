import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dueDayKey, dueInstantMs, isDueOverdue, formatDue, zoneChoices, tzShortName } from '../lib/timezone.ts';
import { formatBlogDate } from '../lib/publicBlog.ts';

const timed = { dueDate: '2026-12-08T11:30:00.000Z', dueTime: '17:00', dueTimezone: 'Asia/Kolkata', status: 'todo' };

describe('client timezone helpers', () => {
  it('reads the form day in the deadline zone, not UTC', () => {
    assert.equal(dueDayKey({ ...timed, dueDate: '2026-12-08T20:00:00.000Z' }), '2026-12-09');
    assert.equal(dueDayKey({ dueDate: '2026-12-08T00:00:00.000Z' }), '2026-12-08');
  });

  it('timed deadlines are overdue after the exact instant', () => {
    assert.equal(isDueOverdue(timed, Date.parse('2026-12-08T11:29:00Z')), false);
    assert.equal(isDueOverdue(timed, Date.parse('2026-12-08T11:31:00Z')), true);
    assert.equal(isDueOverdue({ ...timed, status: 'done' }, Date.parse('2027-01-01')), false);
  });

  it('date-only deadlines last until the end of that day locally', () => {
    const t = { dueDate: '2026-12-08T00:00:00.000Z', status: 'todo' };
    const end = dueInstantMs(t);
    const d = new Date(end);
    assert.equal(d.getDate(), 8);
    assert.equal(d.getHours(), 23);
  });

  it('formats with the deadline zone and the viewer local time when different', () => {
    const f = formatDue(timed, 'America/New_York');
    assert.match(f.short, /^8 Dec, 5:00 PM /);
    assert.match(f.short, new RegExp(tzShortName('Asia/Kolkata', new Date(timed.dueDate)).replace('+', '\\+')));
    assert.match(f.detail, /6:30 AM your time/);
    assert.doesNotMatch(formatDue(timed, 'Asia/Kolkata').detail, /your time/);
    assert.equal(formatDue({ dueDate: null }).short, '—');
  });

  it('lists assignee zones first without duplicates', () => {
    assert.deepEqual(zoneChoices(['Asia/Kolkata', null, 'Asia/Kolkata'], 'Europe/London'), ['Asia/Kolkata', 'Europe/London', 'UTC']);
  });

  it('formats blog publish dates in IST rather than UTC', () => {
    assert.equal(formatBlogDate('2026-12-11T20:00:00.000Z'), '12 December 2026');
    assert.equal(formatBlogDate(null), '');
  });
});
