const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeBlockedBy, findCycle } = require('../src/utils/dependencies');

const A = 'a'.repeat(24);
const B = 'b'.repeat(24);
const C = 'c'.repeat(24);

describe('normalizeBlockedBy', () => {
  it('dedupes, drops invalid ids and self', () => {
    assert.deepEqual(normalizeBlockedBy([B, B, 'nope', A, { _id: C }], A), [B, C]);
    assert.deepEqual(normalizeBlockedBy(null), []);
  });
});

describe('findCycle', () => {
  // C is blocked by B, B is blocked by A
  const edges = new Map([[A, []], [B, [A]], [C, [B]]]);

  it('detects direct and transitive loops', () => {
    assert.equal(findCycle(A, [C], edges), C); // A <- C <- B <- A
    assert.equal(findCycle(A, [B], edges), B);
  });

  it('allows acyclic additions', () => {
    assert.equal(findCycle(C, [A], edges), null);
    assert.equal(findCycle('d'.repeat(24), [C], edges), null);
  });
});
