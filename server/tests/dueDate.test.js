const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { resolveDueFields } = require('../src/utils/dueDate');

describe('resolveDueFields', () => {
  it('leaves due fields alone when none are sent', () => {
    assert.deepEqual(resolveDueFields({ title: 'x' }), { ok: true, fields: {} });
  });

  it('keeps date-only deadlines as before', () => {
    const r = resolveDueFields({ dueDate: '2026-12-08' });
    assert.deepEqual(r.fields, { dueDate: '2026-12-08', dueTime: null, dueTimezone: null });
  });

  it('stores timed deadlines as the instant in the chosen zone', () => {
    const r = resolveDueFields({ dueDate: '2026-12-08', dueTime: '17:00', dueTimezone: 'Asia/Kolkata' });
    assert.equal(r.fields.dueDate.toISOString(), '2026-12-08T11:30:00.000Z');
    assert.equal(r.fields.dueTime, '17:00');
  });

  it('moving only the day keeps the existing time and zone', () => {
    const existing = { dueDate: new Date('2026-12-08T11:30:00Z'), dueTime: '17:00', dueTimezone: 'Asia/Kolkata' };
    const r = resolveDueFields({ dueDate: '2026-12-10' }, existing);
    assert.equal(r.fields.dueDate.toISOString(), '2026-12-10T11:30:00.000Z');
  });

  it('changing only the zone keeps the wall-clock day and time', () => {
    const existing = { dueDate: new Date('2026-12-08T11:30:00Z'), dueTime: '17:00', dueTimezone: 'Asia/Kolkata' };
    const r = resolveDueFields({ dueTimezone: 'America/New_York' }, existing);
    assert.equal(r.fields.dueDate.toISOString(), '2026-12-08T22:00:00.000Z');
  });

  it('clearing the time makes it date-only; clearing the date clears everything', () => {
    const existing = { dueDate: new Date('2026-12-08T11:30:00Z'), dueTime: '17:00', dueTimezone: 'Asia/Kolkata' };
    assert.deepEqual(resolveDueFields({ dueTime: null }, existing).fields, { dueDate: '2026-12-08', dueTime: null, dueTimezone: null });
    assert.deepEqual(resolveDueFields({ dueDate: '' }, existing).fields, { dueDate: null, dueTime: null, dueTimezone: null });
  });

  it('rejects bad zones and times', () => {
    assert.equal(resolveDueFields({ dueDate: '2026-12-08', dueTime: '17:00', dueTimezone: 'Nope' }).ok, false);
    assert.equal(resolveDueFields({ dueDate: '2026-12-08', dueTime: '5pm', dueTimezone: 'UTC' }).ok, false);
  });
});
