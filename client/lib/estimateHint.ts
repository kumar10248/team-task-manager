import type { EstimateInsights, EstimateStat } from './api';

export interface EstimateSuggestion {
  userId: string;
  ratio: number;
  sampleSize: number;
  /** Tag the ratio came from, or null when based on all of the person's tasks. */
  tag: string | null;
  suggestedHours: number | null;
}

// Within ±15% of the estimate is accurate enough not to mention.
const TOLERANCE = 0.15;

function roundToHalf(n: number): number {
  return Math.max(0.5, Math.round(n * 2) / 2);
}

/**
 * For each assignee, picks the most specific track record we have (a matching
 * tag with enough samples, else their overall history) and suggests a
 * corrected estimate when they habitually over- or under-estimate.
 */
export function getEstimateSuggestions(
  insights: EstimateInsights | null,
  assigneeIds: string[],
  tags: string[],
  estimatedHours: number | undefined,
): EstimateSuggestion[] {
  if (!insights) return [];
  const wantedTags = tags.map((t) => t.trim().toLowerCase()).filter(Boolean);
  const out: EstimateSuggestion[] = [];

  for (const userId of assigneeIds) {
    const record = insights.users[userId];
    if (!record) continue;

    let best: EstimateStat | null = null;
    let bestTag: string | null = null;
    for (const tag of wantedTags) {
      const stat = record.tags[tag];
      if (stat && (!best || stat.sampleSize > best.sampleSize)) {
        best = stat;
        bestTag = tag;
      }
    }
    if (!best) best = record.overall;
    if (!best || Math.abs(best.ratio - 1) <= TOLERANCE) continue;

    out.push({
      userId,
      ratio: best.ratio,
      sampleSize: best.sampleSize,
      tag: bestTag,
      suggestedHours: estimatedHours && estimatedHours > 0 ? roundToHalf(estimatedHours * best.ratio) : null,
    });
  }
  return out;
}
