/**
 * Time-zone helpers (no dependencies; uses the Intl time-zone database).
 */

function isValidTimeZone(tz) {
  if (!tz || typeof tz !== 'string' || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Offset (ms) of `tz` from UTC at the given instant. */
function zoneOffsetMs(instant, tz) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/**
 * The UTC instant for a wall-clock time in a zone, e.g. ("2026-12-08", "17:00", "Asia/Kolkata").
 * Returns null on bad input. DST gaps resolve to the next valid time.
 */
function zonedTimeToUtc(day, time, tz) {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day || '');
  const t = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time || '');
  if (!d || !t || !isValidTimeZone(tz)) return null;
  const guess = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2]));
  // Two passes settle DST transitions.
  let utc = guess - zoneOffsetMs(new Date(guess), tz);
  utc = guess - zoneOffsetMs(new Date(utc), tz);
  return new Date(utc);
}

/** YYYY-MM-DD of an instant in a zone. */
function dayInZone(instant, tz) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant);
}

module.exports = { isValidTimeZone, zonedTimeToUtc, dayInZone };
