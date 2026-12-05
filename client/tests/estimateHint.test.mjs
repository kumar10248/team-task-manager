import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getEstimateSuggestions } from '../lib/estimateHint.ts';

const insights = {
  minSamples: 3,
  users: {
    u1: { overall: { sampleSize: 8, ratio: 1.3 }, tags: { backend: { sampleSize: 4, ratio: 1.8 } } },
    u2: { overall: { sampleSize: 5, ratio: 1.05 }, tags: {} },
    u3: { overall: { sampleSize: 3, ratio: 0.6 }, tags: {} },
  },
};

describe('getEstimateSuggestions', () => {
  it('prefers a matching tag over overall history', () => {
    const [s] = getEstimateSuggestions(insights, ['u1'], ['Backend'], 3);
    assert.equal(s.tag, 'backend');
    assert.equal(s.ratio, 1.8);
    assert.equal(s.suggestedHours, 5.5);
  });

  it('falls back to overall history and handles over-estimators', () => {
    const [s] = getEstimateSuggestions(insights, ['u3'], ['frontend'], 4);
    assert.equal(s.tag, null);
    assert.equal(s.suggestedHours, 2.5);
  });

  it('stays quiet for accurate estimators, unknown users, and missing insights', () => {
    assert.deepEqual(getEstimateSuggestions(insights, ['u2', 'nobody'], [], 2), []);
    assert.deepEqual(getEstimateSuggestions(null, ['u1'], [], 2), []);
  });

  it('omits the suggested number when no estimate is entered yet', () => {
    const [s] = getEstimateSuggestions(insights, ['u1'], [], 0);
    assert.equal(s.suggestedHours, null);
  });
});
