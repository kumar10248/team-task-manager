import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { formatRefreshedAgo, formatTimeAgo } from '../lib/format.ts';
import { fetchClientIp, tokenHelpers, authApi, dashboardApi, adminApi, notificationsApi, subscriptionApi } from '../lib/api.ts';
import { buildUrlWithParams } from '../lib/urlNav.ts';
import { getSubscriptionDisplayMeta } from '../lib/subscriptionMeta.ts';

const origWindow = globalThis.window;
const origFetch = globalThis.fetch;
const origLocalStorage = globalThis.localStorage;
const origDocument = globalThis.document;
const origApiUrl = process.env.NEXT_PUBLIC_API_URL;
const origCookieDomain = process.env.NEXT_PUBLIC_COOKIE_DOMAIN;

afterEach(() => {
  if (origApiUrl === undefined) {
    delete process.env.NEXT_PUBLIC_API_URL;
  } else {
    process.env.NEXT_PUBLIC_API_URL = origApiUrl;
  }
  if (origCookieDomain === undefined) {
    delete process.env.NEXT_PUBLIC_COOKIE_DOMAIN;
  } else {
    process.env.NEXT_PUBLIC_COOKIE_DOMAIN = origCookieDomain;
  }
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

  it('formats refresh button timestamps as just now under 60s and x mins ago thereafter', () => {
    const now = Date.now();
    assert.equal(formatRefreshedAgo(null, now), '');
    assert.equal(formatRefreshedAgo(now - 15 * 1000, now), 'just now');
    assert.equal(formatRefreshedAgo(now - 60 * 1000, now), '1 min ago');
    assert.equal(formatRefreshedAgo(now - 7 * 60 * 1000, now), '7 mins ago');
    assert.equal(formatRefreshedAgo(now - 60 * 60 * 1000, now), '1 hr ago');
    assert.equal(formatRefreshedAgo(now - 3 * 60 * 60 * 1000, now), '3 hrs ago');
  });
});

describe('api client token, IP fallback & attendance payload helpers', () => {
  it('tokenHelpers stores, reads, and syncs HttpOnly session cookie safely', async () => {
    const store = new Map();
    const sessionCalls = [];
    globalThis.window = { location: { pathname: '/dashboard', protocol: 'https:' } };
    globalThis.document = { cookie: '' };
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    };
    globalThis.fetch = async (url, init = {}) => {
      sessionCalls.push({ url: String(url), method: init.method, body: init.body });
      return { ok: true, async json() { return { success: true }; } };
    };

    assert.equal(tokenHelpers.get(), null);
    await tokenHelpers.setSession('jwt-sample-123');
    assert.equal(tokenHelpers.get(), 'jwt-sample-123');
    assert.doesNotMatch(globalThis.document.cookie, /token=jwt-sample-123/);
    assert.match(globalThis.document.cookie, /expires=Thu, 01 Jan 1970/);
    assert.match(globalThis.document.cookie, /Secure/);
    assert.equal(sessionCalls[0].url, '/api/auth/session');
    assert.equal(sessionCalls[0].method, 'POST');
    assert.equal(sessionCalls[0].body, JSON.stringify({ token: 'jwt-sample-123' }));

    await tokenHelpers.clearSession();
    assert.equal(tokenHelpers.get(), null);
    assert.equal(sessionCalls[1].url, '/api/auth/session');
    assert.equal(sessionCalls[1].method, 'DELETE');

    process.env.NEXT_PUBLIC_COOKIE_DOMAIN = '.example.com';
    await tokenHelpers.setSession('jwt-shared-456');
    assert.equal(sessionCalls[2].url, '/api/auth/session');
    assert.equal(sessionCalls[2].method, 'DELETE');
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
    process.env.NEXT_PUBLIC_API_URL = 'http://localhost:8000';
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

  it('dashboardApi serializes attendance filters and updates office IP policy via PUT', async () => {
    process.env.NEXT_PUBLIC_API_URL = 'http://localhost:8000';
    const requests = [];
    globalThis.fetch = async (url, init = {}) => {
      requests.push({ url: String(url), init });
      return {
        ok: true,
        async json() {
          return { success: true, logs: [], policy: { allowedOfficeIps: ['192.168.1.0/24'], strictEnforcement: true } };
        },
      };
    };

    await dashboardApi.getAttendanceLogs({
      startDate: '2026-12-01',
      endDate: '2026-12-02',
      scope: 'mine',
      search: '103.211',
      page: 2,
      limit: 10,
    });
    assert.ok(requests[0].url.includes('/api/dashboard/attendance-logs?'));
    assert.ok(requests[0].url.includes('startDate=2026-12-01'));
    assert.ok(requests[0].url.includes('endDate=2026-12-02'));
    assert.ok(requests[0].url.includes('scope=mine'));
    assert.ok(requests[0].url.includes('page=2'));
    assert.ok(requests[0].url.includes('limit=10'));

    await dashboardApi.updateAttendancePolicy({
      allowedOfficeIps: ['192.168.1.0/24'],
      strictEnforcement: true,
    });
    assert.ok(requests[1].url.endsWith('/api/dashboard/attendance-policy'));
    assert.equal(requests[1].init.method, 'PUT');
    assert.equal(
      requests[1].init.body,
      JSON.stringify({ allowedOfficeIps: ['192.168.1.0/24'], strictEnforcement: true })
    );
  });

  it('adminApi sends page-wise and Everything access payloads properly', async () => {
    process.env.NEXT_PUBLIC_API_URL = 'http://localhost:8000';
    const requests = [];
    globalThis.fetch = async (url, init = {}) => {
      requests.push({ url: String(url), init });
      return {
        ok: true,
        async json() {
          return { success: true, user: { _id: 'u-1', accessScope: 'custom', allowedPages: ['projects'] } };
        },
      };
    };

    await adminApi.updatePageAccess('u-1', {
      accessScope: 'custom',
      allowedPages: ['projects', 'tasks'],
    });
    assert.ok(requests[0].url.endsWith('/api/admin/users/u-1/page-access'));
    assert.equal(requests[0].init.method, 'PATCH');
    assert.equal(
      requests[0].init.body,
      JSON.stringify({ accessScope: 'custom', allowedPages: ['projects', 'tasks'] })
    );

    await adminApi.updateSubscription('u-1', {
      action: 'custom_access',
      plan: 'pro',
      status: 'active',
      days: 30,
      accessScope: 'all',
      allowedPages: ['dashboard', 'projects', 'tasks', 'attendance', 'meetings', 'billing', 'settings'],
    });
    assert.ok(requests[1].url.endsWith('/api/admin/users/u-1/subscription'));
    assert.equal(requests[1].init.method, 'PATCH');
    assert.ok(requests[1].init.body.includes('"accessScope":"all"'));

    await adminApi.getActivity({ category: 'CREATE', method: 'POST', status: '2xx', page: 1 });
    assert.ok(requests[2].url.includes('/api/admin/activity?'));
    assert.ok(requests[2].url.includes('category=CREATE'));
    assert.ok(requests[2].url.includes('method=POST'));
    assert.ok(requests[2].url.includes('status=2xx'));
  });

  it('buildUrlWithParams updates URL query params for tabs, filters, and pagination cleanly', () => {
    const tabUrl = buildUrlWithParams('/projects/p1', 'priority=high&tab=board', { tab: 'cycles' });
    assert.equal(tabUrl, '/projects/p1?priority=high&tab=cycles');

    const clearedUrl = buildUrlWithParams('/projects/p1', 'priority=high&tab=cycles', {
      priority: null,
      tab: null,
    });
    assert.equal(clearedUrl, '/projects/p1');

    const pageUrl = buildUrlWithParams('/admin/attendance', 'userId=u1&page=1', { page: 2 });
    assert.equal(pageUrl, '/admin/attendance?userId=u1&page=2');
  });

  it('getSubscriptionDisplayMeta suppresses custom 30d grant badge when user has page-wise access without paid Razorpay sub', () => {
    const sub = {
      plan: 'pro',
      status: 'active',
      amount: 0,
      isLifetime: false,
      isManualGrant: true,
      isCustomGrant: true,
      customDays: 30,
      daysRemaining: 30,
      history: [],
    };
    const metaCustomPages = getSubscriptionDisplayMeta(sub, 'custom');
    assert.equal(metaCustomPages.isPageWiseOnly, true);
    assert.equal(metaCustomPages.isCustomGrant, false);
    assert.equal(metaCustomPages.isManualGrant, false);
    assert.equal(metaCustomPages.customDays, null);
    assert.equal(metaCustomPages.isPaidActivePlan('pro'), false);

    const metaAllPages = getSubscriptionDisplayMeta(sub, 'all');
    assert.equal(metaAllPages.isPageWiseOnly, false);
    assert.equal(metaAllPages.isCustomGrant, true);
    assert.equal(metaAllPages.customDays, 30);
    assert.equal(metaAllPages.isPaidActivePlan('pro'), false);
  });

  it('subscriptionApi.downloadInvoice sends bearer auth and extracts filename from Content-Disposition', async () => {
    process.env.NEXT_PUBLIC_API_URL = 'http://localhost:8000';
    const store = new Map([['token', 'jwt_tok_123']]);
    globalThis.window = { location: { pathname: '/billing', protocol: 'http:' } };
    globalThis.document = { cookie: '' };
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    };

    const requests = [];
    const expectedBlob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    globalThis.fetch = async (url, init = {}) => {
      requests.push({ url: String(url), init });
      return {
        ok: true,
        status: 200,
        headers: new Headers({
          'content-disposition': 'attachment; filename="Karyoflow-INV-202612-PAY123.pdf"',
        }),
        async blob() {
          return expectedBlob;
        },
      };
    };

    const result = await subscriptionApi.downloadInvoice('pay_123');
    assert.equal(requests[0].url, 'http://localhost:8000/api/subscriptions/invoices/pay_123');
    assert.equal(requests[0].init.headers.Authorization, 'Bearer jwt_tok_123');
    assert.equal(result.filename, 'Karyoflow-INV-202612-PAY123.pdf');
    assert.equal(result.blob, expectedBlob);

    const adminResult = await adminApi.downloadInvoice('u-cust-9', 'pay_123');
    assert.equal(requests[1].url, 'http://localhost:8000/api/admin/payments/u-cust-9/invoices/pay_123');
    assert.equal(adminResult.filename, 'Karyoflow-INV-202612-PAY123.pdf');
  });

  it('notificationsApi and adminApi.getNotifications serialize 20-item chunk pagination cleanly', async () => {
    process.env.NEXT_PUBLIC_API_URL = 'http://localhost:8000';
    globalThis.window = { location: { pathname: '/admin', protocol: 'http:' } };
    globalThis.document = { cookie: '' };
    globalThis.localStorage = { getItem: () => 'tok_admin', setItem: () => {}, removeItem: () => {} };

    const calls = [];
    globalThis.fetch = async (url, init = {}) => {
      calls.push({ url: String(url), method: init.method || 'GET' });
      return {
        ok: true,
        status: 200,
        async json() {
          return { success: true, notifications: [], totalCount: 45, unreadCount: 6, hasMore: true, page: 1, limit: 20 };
        },
      };
    };

    await notificationsApi.list({ page: 2, limit: 20 });
    await adminApi.getNotifications({ page: 1, limit: 20, filter: 'auth' });
    await adminApi.markNotificationsRead();

    assert.equal(calls[0].url, 'http://localhost:8000/api/notifications?page=2&limit=20');
    assert.equal(calls[1].url, 'http://localhost:8000/api/admin/notifications?page=1&limit=20&filter=auth');
    assert.equal(calls[2].url, 'http://localhost:8000/api/admin/notifications/read');
    assert.equal(calls[2].method, 'PATCH');
  });

  it('rejects cleanly when NEXT_PUBLIC_API_URL is missing', async () => {
    delete process.env.NEXT_PUBLIC_API_URL;
    await assert.rejects(
      () => authApi.getMe(),
      /API base URL is not configured/
    );
  });
});
