const { isValidTimeZone, zonedTimeToUtc, dayInZone } = require('./timezone');

const hasOwn = (o, k) => Boolean(o) && Object.prototype.hasOwnProperty.call(o, k);

/**
 * Works out the stored due fields for a task create/update.
 * - Date only: stored as before (calendar day), dueTime/dueTimezone cleared.
 * - Date + time + zone: stored as the exact UTC instant of that wall time in that zone.
 * Fields not sent keep their existing values, so changing just the day keeps the time.
 * Returns { ok: true, fields } (fields may be empty) or { ok: false, message }.
 */
function resolveDueFields(input, existing = null) {
  const sentDate = hasOwn(input, 'dueDate');
  const sentTime = hasOwn(input, 'dueTime');
  const sentTz = hasOwn(input, 'dueTimezone');
  if (!sentDate && !sentTime && !sentTz) return { ok: true, fields: {} };

  const existingTimed = existing && existing.dueDate && existing.dueTime && existing.dueTimezone;
  let day;
  if (sentDate) {
    day = input.dueDate ? String(input.dueDate).slice(0, 10) : null;
  } else if (existingTimed) {
    day = dayInZone(new Date(existing.dueDate), existing.dueTimezone);
  } else {
    day = existing && existing.dueDate ? new Date(existing.dueDate).toISOString().slice(0, 10) : null;
  }

  const time = sentTime ? input.dueTime || null : (existing && existing.dueTime) || null;
  const tz = sentTz ? input.dueTimezone || null : (existing && existing.dueTimezone) || null;

  if (!day) return { ok: true, fields: { dueDate: null, dueTime: null, dueTimezone: null } };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { ok: false, message: 'Invalid due date' };

  if (!time) {
    return {
      ok: true,
      fields: { dueDate: sentDate ? input.dueDate : day, dueTime: null, dueTimezone: null },
    };
  }

  if (!isValidTimeZone(tz)) return { ok: false, message: 'A valid time zone is required for a due time' };
  const instant = zonedTimeToUtc(day, time, tz);
  if (!instant) return { ok: false, message: 'Invalid due time (use HH:MM)' };
  return { ok: true, fields: { dueDate: instant, dueTime: time, dueTimezone: tz } };
}

module.exports = { resolveDueFields };
