/**
 * Team workload heatmap.
 *
 * Joins two signals other tools keep apart:
 *   - hours actually worked (attendance clock-ins, and time logged on tasks)
 *   - hours of work still assigned (remaining estimates on open tasks)
 * and flags people whose near-term work exceeds their typical capacity.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_DAILY_CAPACITY = 8;
const DUE_SOON_DAYS = 7;
const WORKDAYS_IN_WINDOW = 5;
const OPEN_STATUSES = new Set(['todo', 'in_progress', 'in_review']);

function idOf(ref) {
  if (!ref) return null;
  return (ref._id || ref).toString();
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

/** Calendar day (YYYY-MM-DD) of a timestamp in the viewer's time zone. */
function dayKey(date, tzOffsetMinutes) {
  const t = new Date(date).getTime() - tzOffsetMinutes * 60 * 1000;
  return new Date(t).toISOString().slice(0, 10);
}

/** The last `days` calendar days ending today, oldest first. */
function dayRange(now, days, tzOffsetMinutes) {
  const keys = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    keys.push(dayKey(new Date(now.getTime() - i * DAY_MS), tzOffsetMinutes));
  }
  return keys;
}

/**
 * @param {object} input
 * @param {Array<{_id:any,name:string,avatar?:string}>} input.members
 * @param {Array<{user:any, clockIn:Date, durationMinutes:number}>} input.attendance
 * @param {Array<{user:any, minutes:number, loggedAt:Date}>} input.timeLogs
 * @param {Array<{_id:any,title:string,status:string,assignedTo:any[],estimatedHours:number,loggedMinutes:number,dueDate?:Date|null}>} input.openTasks
 * @param {Date} input.now
 * @param {number} input.days
 * @param {number} input.tzOffsetMinutes  value of Date#getTimezoneOffset() in the viewer's browser
 */
function computeWorkload({ members, attendance, timeLogs, openTasks, now, days, tzOffsetMinutes = 0 }) {
  const dayKeys = dayRange(now, days, tzOffsetMinutes);
  const daySet = new Set(dayKeys);
  const dueSoonCutoff = new Date(now.getTime() + DUE_SOON_DAYS * DAY_MS);

  const rows = new Map();
  for (const m of members) {
    const uid = idOf(m);
    if (!uid || rows.has(uid)) continue;
    const blankDays = {};
    for (const k of dayKeys) blankDays[k] = { workedHours: 0, loggedHours: 0 };
    rows.set(uid, {
      user: { _id: uid, name: m.name, avatar: m.avatar || null },
      days: blankDays,
      openTaskCount: 0,
      unestimatedCount: 0,
      remainingHours: 0,
      dueSoonHours: 0,
      overdueCount: 0,
    });
  }

  for (const a of attendance) {
    const row = rows.get(idOf(a.user));
    const key = dayKey(a.clockIn, tzOffsetMinutes);
    if (!row || !daySet.has(key)) continue;
    row.days[key].workedHours += (Number(a.durationMinutes) || 0) / 60;
  }

  for (const l of timeLogs) {
    const row = rows.get(idOf(l.user));
    const key = dayKey(l.loggedAt, tzOffsetMinutes);
    if (!row || !daySet.has(key)) continue;
    row.days[key].loggedHours += (Number(l.minutes) || 0) / 60;
  }

  for (const t of openTasks) {
    if (!OPEN_STATUSES.has(t.status)) continue;
    const assignees = (Array.isArray(t.assignedTo) ? t.assignedTo : [t.assignedTo]).map(idOf).filter(Boolean);
    if (!assignees.length) continue;

    const estimate = Number(t.estimatedHours) || 0;
    const remaining = Math.max(estimate - (Number(t.loggedMinutes) || 0) / 60, 0);
    const share = remaining / assignees.length;
    const due = t.dueDate ? new Date(t.dueDate) : null;
    const isDueSoon = due && due <= dueSoonCutoff;
    const isOverdue = due && due < now;

    for (const uid of assignees) {
      const row = rows.get(uid);
      if (!row) continue;
      row.openTaskCount += 1;
      if (estimate <= 0) row.unestimatedCount += 1;
      row.remainingHours += share;
      if (isDueSoon) row.dueSoonHours += share;
      if (isOverdue) row.overdueCount += 1;
    }
  }

  const people = [];
  for (const row of rows.values()) {
    const dayList = dayKeys.map((date) => ({
      date,
      workedHours: round1(row.days[date].workedHours),
      loggedHours: round1(row.days[date].loggedHours),
    }));

    // Typical capacity = average hours on days the person actually clocked in.
    const workedDays = dayList.filter((d) => d.workedHours > 0);
    const dailyCapacity = workedDays.length
      ? workedDays.reduce((s, d) => s + d.workedHours, 0) / workedDays.length
      : DEFAULT_DAILY_CAPACITY;
    const weeklyCapacity = dailyCapacity * WORKDAYS_IN_WINDOW;
    const loadRatio = weeklyCapacity > 0 ? row.dueSoonHours / weeklyCapacity : 0;

    let status = 'ok';
    if (loadRatio > 1 || row.overdueCount >= 3) status = 'overloaded';
    else if (loadRatio > 0.75 || row.overdueCount > 0) status = 'busy';
    else if (row.openTaskCount === 0) status = 'idle';

    people.push({
      user: row.user,
      days: dayList,
      totalWorkedHours: round1(dayList.reduce((s, d) => s + d.workedHours, 0)),
      totalLoggedHours: round1(dayList.reduce((s, d) => s + d.loggedHours, 0)),
      dailyCapacity: round1(dailyCapacity),
      capacityIsDefault: workedDays.length === 0,
      openTaskCount: row.openTaskCount,
      unestimatedCount: row.unestimatedCount,
      overdueCount: row.overdueCount,
      remainingHours: round1(row.remainingHours),
      dueSoonHours: round1(row.dueSoonHours),
      loadRatio: Math.round(loadRatio * 100) / 100,
      status,
    });
  }

  const order = { overloaded: 0, busy: 1, ok: 2, idle: 3 };
  people.sort((a, b) => order[a.status] - order[b.status] || b.loadRatio - a.loadRatio || a.user.name.localeCompare(b.user.name));

  return { days: dayKeys, dueSoonDays: DUE_SOON_DAYS, people };
}

module.exports = { computeWorkload, dayKey };
