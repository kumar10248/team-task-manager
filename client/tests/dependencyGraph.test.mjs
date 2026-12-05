import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildDependencyGraph, remainingHours } from '../lib/dependencyGraph.ts';

const t = (id, blockedBy = [], extra = {}) => ({ _id: id, title: id, status: 'todo', estimatedHours: 2, loggedMinutes: 0, blockedBy, ...extra });

describe('buildDependencyGraph', () => {
  it('layers tasks by longest chain and excludes unlinked/canceled tasks', () => {
    const g = buildDependencyGraph([
      t('design'),
      t('api', ['design']),
      t('ui', ['design']),
      t('launch', ['api', 'ui']),
      t('loner'),
      t('dropped', ['design'], { status: 'canceled' }),
    ]);
    const layer = Object.fromEntries(g.nodes.map((n) => [n.id, n.layer]));
    assert.deepEqual(layer, { design: 0, api: 1, ui: 1, launch: 2 });
    assert.equal(g.unlinkedCount, 1);
    assert.equal(g.edges.length, 4);
  });

  it('follows the heaviest unfinished chain for the critical path', () => {
    const g = buildDependencyGraph([
      t('design', [], { estimatedHours: 4 }),
      t('api', ['design'], { estimatedHours: 10 }),
      t('ui', ['design'], { estimatedHours: 3 }),
      t('launch', ['api', 'ui'], { estimatedHours: 1 }),
    ]);
    assert.deepEqual(g.criticalPath, ['design', 'api', 'launch']);
    assert.equal(g.criticalHours, 15);
    assert.equal(g.edges.find((e) => e.from === 'api' && e.to === 'launch').onCriticalPath, true);
    assert.equal(g.edges.find((e) => e.from === 'ui').onCriticalPath, false);
  });

  it('drops finished work from the critical path and marks ready/blocked', () => {
    const g = buildDependencyGraph([
      t('design', [], { status: 'done' }),
      t('api', ['design']),
      t('launch', ['api']),
    ]);
    assert.deepEqual(g.criticalPath, ['api', 'launch']);
    const byId = Object.fromEntries(g.nodes.map((n) => [n.id, n]));
    assert.equal(byId.api.isReady, true);
    assert.equal(byId.launch.isBlocked, true);
    assert.equal(byId.design.isDone, true);
  });

  it('ignores links to deleted tasks and survives a cycle', () => {
    const g = buildDependencyGraph([t('a', ['b']), t('b', ['a']), t('c', ['ghost'])]);
    assert.equal(g.nodes.length, 2);
    assert.equal(g.unlinkedCount, 1);
  });

  it('counts unestimated work as 1h and partially logged work as the remainder', () => {
    assert.equal(remainingHours(t('x', [], { estimatedHours: 0 })), 1);
    assert.equal(remainingHours(t('x', [], { estimatedHours: 3, loggedMinutes: 60 })), 2);
    assert.equal(remainingHours(t('x', [], { status: 'done' })), 0);
  });
});
