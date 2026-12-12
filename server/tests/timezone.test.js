const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  isValidTimeZone,
  zonedTimeToUtc,
  dayInZone,
  resolveDisplayTimeZone,
  formatDateTimeInZone,
  formatMeetingWindowInZone,
} = require('../src/utils/timezone');

describe('timezone utils', () => {
  it('validates IANA zones', () => {
    assert.equal(isValidTimeZone('Asia/Kolkata'), true);
    assert.equal(isValidTimeZone('Mars/Olympus'), false);
    assert.equal(isValidTimeZone(''), false);
  });

  it('converts wall time in a zone to UTC', () => {
    assert.equal(zonedTimeToUtc('2026-12-08', '17:00', 'Asia/Kolkata').toISOString(), '2026-12-08T11:30:00.000Z');
    assert.equal(zonedTimeToUtc('2026-12-08', '17:00', 'America/New_York').toISOString(), '2026-12-08T22:00:00.000Z');
    // Summer time in New York (UTC-4)
    assert.equal(zonedTimeToUtc('2026-07-01', '09:00', 'America/New_York').toISOString(), '2026-07-01T13:00:00.000Z');
  });

  it('rejects malformed input', () => {
    assert.equal(zonedTimeToUtc('2026-12-08', '25:00', 'UTC'), null);
    assert.equal(zonedTimeToUtc('12/08/2026', '10:00', 'UTC'), null);
    assert.equal(zonedTimeToUtc('2026-12-08', '10:00', 'Nope/Zone'), null);
  });

  it('reads the calendar day in a zone', () => {
    assert.equal(dayInZone(new Date('2026-12-08T20:00:00Z'), 'Asia/Kolkata'), '2026-12-09');
    assert.equal(dayInZone(new Date('2026-12-08T20:00:00Z'), 'UTC'), '2026-12-08');
  });

  it('formats meeting date-times and windows in IST by default instead of UTC', () => {
    assert.equal(resolveDisplayTimeZone(undefined), 'Asia/Kolkata');
    assert.equal(resolveDisplayTimeZone('Bad/Zone'), 'Asia/Kolkata');
    assert.equal(resolveDisplayTimeZone('America/New_York'), 'America/New_York');

    const start = '2026-12-12T08:10:00.000Z';
    const end = '2026-12-12T08:55:00.000Z';
    assert.equal(formatDateTimeInZone(start), '12 Dec 2026, 01:40 pm IST');
    assert.equal(formatMeetingWindowInZone(start, end), '12 Dec 2026, 01:40 pm – 02:25 pm IST');
  });
});
