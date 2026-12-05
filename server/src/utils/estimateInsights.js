/**
 * Estimate accuracy insights.
 *
 * Learns, from completed tasks, how each person's actual logged time compares
 * with the task's estimate. A ratio of 1.8 means work usually takes 1.8× the
 * estimate; 0.7 means it usually finishes in 70% of the estimate.
 *
 * Only done tasks with both an estimate and logged time count as samples.
 * Multi-assignee tasks count toward every assignee (estimates are per task).
 * Medians are used so a single runaway task doesn't skew the result.
 */

const MIN_SAMPLES = 3;
// Ignore pathological ratios (e.g. a 0.1h estimate that took 3 days).
const MIN_RATIO = 0.1;
const MAX_RATIO = 10;

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function idOf(ref) {
  if (!ref) return null;
  return (ref._id || ref).toString();
}

function summarize(ratios) {
  return { sampleSize: ratios.length, ratio: round2(median(ratios)) };
}

/**
 * @param {Array<{status:string, estimatedHours:number, loggedMinutes:number, assignedTo:any[], tags?:string[]}>} tasks
 * @returns {{ minSamples:number, users: Record<string, { overall: {sampleSize:number, ratio:number}|null, tags: Record<string,{sampleSize:number, ratio:number}> }> }}
 */
function computeEstimateInsights(tasks) {
  const perUser = new Map(); // userId -> { all: number[], tags: Map<tag, number[]> }

  for (const task of tasks || []) {
    if (!task || task.status !== 'done') continue;
    const estimate = Number(task.estimatedHours) || 0;
    const loggedMinutes = Number(task.loggedMinutes) || 0;
    if (estimate <= 0 || loggedMinutes <= 0) continue;

    const ratio = loggedMinutes / 60 / estimate;
    if (ratio < MIN_RATIO || ratio > MAX_RATIO) continue;

    const assignees = Array.isArray(task.assignedTo) ? task.assignedTo : task.assignedTo ? [task.assignedTo] : [];
    const tags = [...new Set((task.tags || []).map((t) => String(t).trim().toLowerCase()).filter(Boolean))];

    for (const a of assignees) {
      const uid = idOf(a);
      if (!uid) continue;
      if (!perUser.has(uid)) perUser.set(uid, { all: [], tags: new Map() });
      const bucket = perUser.get(uid);
      bucket.all.push(ratio);
      for (const tag of tags) {
        if (!bucket.tags.has(tag)) bucket.tags.set(tag, []);
        bucket.tags.get(tag).push(ratio);
      }
    }
  }

  const users = {};
  for (const [uid, bucket] of perUser) {
    const tags = {};
    for (const [tag, ratios] of bucket.tags) {
      if (ratios.length >= MIN_SAMPLES) tags[tag] = summarize(ratios);
    }
    users[uid] = {
      overall: bucket.all.length >= MIN_SAMPLES ? summarize(bucket.all) : null,
      tags,
    };
  }

  return { minSamples: MIN_SAMPLES, users };
}

module.exports = { computeEstimateInsights, MIN_SAMPLES };
