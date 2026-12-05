/**
 * Team morale trend from daily energy check-ins (1–5).
 * Team numbers are anonymous: a day is only reported once enough people
 * answered, so no single person's answer can be singled out.
 */
const MIN_RESPONSES = 3;

function round1(n) {
  return Math.round(n * 10) / 10;
}

/**
 * @param {Array<{user:any, day:string, energy:number}>} checkIns
 * @param {string[]} days ordered YYYY-MM-DD keys to report
 * @param {string|null} selfId the viewer, whose own answers are returned separately
 */
function buildMoraleTrend(checkIns, days, selfId = null, minResponses = MIN_RESPONSES) {
  const byDay = new Map(days.map((d) => [d, []]));
  const mine = new Map();
  for (const c of checkIns) {
    if (!byDay.has(c.day)) continue;
    const e = Number(c.energy);
    if (!(e >= 1 && e <= 5)) continue;
    byDay.get(c.day).push(e);
    if (selfId && String(c.user) === String(selfId)) mine.set(c.day, e);
  }

  let total = 0;
  let count = 0;
  const series = days.map((day) => {
    const vals = byDay.get(day);
    const enough = vals.length >= minResponses;
    if (enough) {
      total += vals.reduce((s, v) => s + v, 0);
      count += vals.length;
    }
    return {
      day,
      responses: vals.length,
      average: enough ? round1(vals.reduce((s, v) => s + v, 0) / vals.length) : null,
      lowShare: enough ? round1(vals.filter((v) => v <= 2).length / vals.length) : null,
      mine: mine.has(day) ? mine.get(day) : null,
    };
  });

  // Compare the most recent week against the week before, when both have data.
  const avgOf = (rows) => {
    const r = rows.filter((x) => x.average !== null);
    return r.length ? r.reduce((s, x) => s + x.average, 0) / r.length : null;
  };
  const last = avgOf(series.slice(-7));
  const prev = avgOf(series.slice(-14, -7));

  return {
    minResponses,
    series,
    overallAverage: count ? round1(total / count) : null,
    weekOverWeek: last !== null && prev !== null ? round1(last - prev) : null,
  };
}

module.exports = { buildMoraleTrend, MIN_RESPONSES };
