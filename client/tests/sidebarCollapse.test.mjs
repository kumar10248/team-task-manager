import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readSidebarCollapsed, writeSidebarCollapsed } from '../lib/sidebarCollapse.ts';

describe('sidebarCollapse helpers', () => {
  it('reads and writes persisted collapsed state synchronously without throwing', () => {
    const store = new Map();
    const prevWindow = globalThis.window;

    globalThis.window = {
      localStorage: {
        getItem: (key) => (store.has(key) ? store.get(key) : null),
        setItem: (key, val) => store.set(key, String(val)),
      },
    };

    try {
      const key = 'karyoflow:sidebarCollapsed';
      assert.equal(readSidebarCollapsed(key), false);

      writeSidebarCollapsed(key, true);
      assert.equal(readSidebarCollapsed(key), true);

      writeSidebarCollapsed(key, false);
      assert.equal(readSidebarCollapsed(key), false);
    } finally {
      globalThis.window = prevWindow;
    }
  });

  it('returns false safely on server when window is unavailable', () => {
    const prevWindow = globalThis.window;
    delete globalThis.window;
    try {
      assert.equal(readSidebarCollapsed('karyoflow:sidebarCollapsed'), false);
      assert.doesNotThrow(() => writeSidebarCollapsed('karyoflow:sidebarCollapsed', true));
    } finally {
      globalThis.window = prevWindow;
    }
  });
});
