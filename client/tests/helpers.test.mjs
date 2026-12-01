import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { formatTimeAgo } from '../lib/format.ts';
import { fetchClientIp, tokenHelpers, authApi } from '../lib/api.ts';

const origWindow = globalThis.window;
const origFetch = globalThis.fetch;
const origLocalStorage = globalThis.localStorage;
const origDocument = globalThis.document;

afterEach(() => {
  if (origWindow === undefined) {
    delete globalThis.window;
  } else {
    globalThis.window = origWindow;
  }
  globalThis.fetch = origFetch;
  if (origLocalStorage === undefined) {
    delete globalThis.localStorage;
  } else {
    globalThis.localStorage = origLocalStorage;
  }
  if (origDocument === undefined) {
    delete globalThis.document;
  } else {
    globalThis.document = origDocument;
  }
});

describe('formatTimeAgo helper', () => {
  it('returns empty string for null, undefined, or invalid dates', () => {
    assert.equal(formatTimeAgo(null), '');
    assert.equal(formatTimeAgo(undefined), '');
    assert.equal(formatTimeAgo('not-a-date'), '');
  });

  it('formats recent seconds, minutes, hours, and yesterday', () => {
    const now = Date.now();
    assert.equal(formatTimeAgo(new Date(now - 3 * 1000)), 'just now');
    assert.equal(formatTimeAgo(new Date(now - 30 * 1000)), '30s ago');
    assert.equal(formatTimeAgo(new Date(now - 5 * 60 * 1000)), '5m ago');
    assert.equal(formatTimeAgo(new Date(now - 2 * 60 * 60 * 1000)), '2h ago');
    assert.equal(formatTimeAgo(new Date(now - 26 * 60 * 60 * 1000)), 'yesterday');
    assert.equal(formatTimeAgo(new Date(now - 3 * 24 * 60 * 60 * 1000)), '3d ago');
  });
});

describe('api client token, IP fallback & attendance payload helpers', () => {
  it('tokenHelpers stores, reads, and clears localStorage tokens and cookie safely', () => {
    const store = new Map();
    globalThis.window = { location: { pathname: '/dashboard' } };
    globalThis.document = { cookie: '' };
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    };

    assert.equal(tokenHelpers.get(), null);
    tokenHelpers.set('jwt-sample-123');
    assert.equal(tokenHelpers.get(), 'jwt-sample-123');
    assert.match(globalThis.document.cookie, /token=jwt-sample-123/);
    tokenHelpers.clear();
    assert.equal(tokenHelpers.get(), null);
    assert.match(globalThis.document.cookie, /expires=Thu, 01 Jan 1970/);
  });

  it('fetchClientIp falls back to IPv6-capable endpoint when IPv4 ipify fails', async () => {
    globalThis.window = { location: { pathname: '/attendance' } };
    const seenUrls = [];
    globalThis.fetch = async (url) => {
      seenUrls.push(String(url));
      if (String(url).includes('api.ipify.org')) {
        throw new Error('IPv4 lookup blocked');
      }
      return {
        ok: true,
        async json() {
          return { ip: '2409:40e3:406e:72:3de2:f66d:b34a:e65' };
        },
      };
    };

    const resolved = await fetchClientIp(true);
    assert.equal(resolved, '2409:40e3:406e:72:3de2:f66d:b34a:e65');
    assert.equal(seenUrls.length, 2);
    assert.ok(seenUrls[0].includes('api.ipify.org'));
    assert.ok(seenUrls[1].includes('api64.ipify.org'));
  });

  it('clockIn sends resolved IP payload and Authorization header without double /api prefix', async () => {
    const store = new Map([['token', 'tok_abc']]);
    globalThis.window = { location: { pathname: '/attendance' } };
    globalThis.document = { cookie: '' };
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    };

    const requests = [];
    globalThis.fetch = async (url, init = {}) => {
      requests.push({ url: String(url), init });
      return {
        ok: true,
        async json() {
          return {
            success: true,
            user: { _id: 'u1', isClockedIn: true },
            ip: '103.211.17.206',
          };
        },
      };
    };

    const res = await authApi.clockIn('103.211.17.206');
    assert.equal(res.success, true);
    assert.equal(requests.length, 1);
    assert.ok(requests[0].url.endsWith('/api/auth/clock-in'));
    assert.ok(!requests[0].url.includes('/api/api/'));
    assert.equal(requests[0].init.headers.Authorization, 'Bearer tok_abc');
    assert.equal(requests[0].init.body, JSON.stringify({ ip: '103.211.17.206' }));
  });
});
