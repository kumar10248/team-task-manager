import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';
import {
  DARK_MODE_STORAGE_KEY,
  applyDarkMode,
  clearStoredDarkMode,
  readStoredDarkMode,
} from '../lib/theme.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const origWindow = globalThis.window;
const origDocument = globalThis.document;

afterEach(() => {
  globalThis.window = origWindow;
  globalThis.document = origDocument;
});

describe('Dark mode CSS tokens and theme helpers', () => {
  it('compiles globals.css without self-referential color tokens and with .dark overrides', async () => {
    const cssPath = resolve(__dirname, '../app/globals.css');
    const source = readFileSync(cssPath, 'utf8');
    const result = await postcss([tailwindcss()]).process(source, { from: cssPath });
    const compiled = result.css;

    const selfRefs = compiled.match(/--color-[a-z-]+:\s*var\(--color-[a-z-]+\)/g) || [];
    assert.deepEqual(selfRefs, []);

    assert.match(compiled, /\.dark\s*\{[\s\S]*--tf-bg:\s*#0B1120;/);
    assert.match(compiled, /\.dark\s*\{[\s\S]*--tf-surface:\s*#111827;/);
    assert.match(compiled, /\.dark\s*\{[\s\S]*--tf-heading:\s*#F8FAFC;/);
    assert.match(compiled, /\.dark\s*\{[\s\S]*--tf-neutral-text:\s*#CBD5E1;/);
    assert.match(compiled, /\.dark\s*\{[\s\S]*--sidebar:\s*var\(--color-navy\);/);
    assert.match(compiled, /--tf-glass-bg:\s*rgba\(255,\s*255,\s*255/);
    assert.match(compiled, /\.dark\s*\{[\s\S]*--tf-glass-bg:\s*rgba\(17,\s*24,\s*39/);
    assert.match(compiled, /\[data-slot="card"\]/);
    assert.match(compiled, /backdrop-filter:\s*blur\(/);
    assert.match(compiled, /&:where\(\.dark, \.dark \*\)/);
  });

  it('toggles .dark on documentElement and persists state in localStorage', () => {
    const classes = new Set();
    const store = new Map();

    globalThis.document = {
      documentElement: {
        classList: {
          toggle(name, force) {
            if (force) classes.add(name);
            else classes.delete(name);
            return classes.has(name);
          },
        },
      },
    };
    globalThis.window = {
      localStorage: {
        getItem(k) {
          return store.has(k) ? store.get(k) : null;
        },
        setItem(k, v) {
          store.set(k, String(v));
        },
        removeItem(k) {
          store.delete(k);
        },
      },
    };

    assert.equal(readStoredDarkMode(), null);

    applyDarkMode(true, true);
    assert.equal(classes.has('dark'), true);
    assert.equal(store.get(DARK_MODE_STORAGE_KEY), '1');
    assert.equal(readStoredDarkMode(), true);

    applyDarkMode(false, true);
    assert.equal(classes.has('dark'), false);
    assert.equal(store.get(DARK_MODE_STORAGE_KEY), '0');
    assert.equal(readStoredDarkMode(), false);

    clearStoredDarkMode();
    assert.equal(readStoredDarkMode(), null);
  });
});
