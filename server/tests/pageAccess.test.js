const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const User = require('../src/models/User');
const Subscription = require('../src/models/Subscription');
const Notification = require('../src/models/Notification');
const Project = require('../src/models/Project');
const Task = require('../src/models/Task');
const Meeting = require('../src/models/Meeting');
const Cycle = require('../src/models/Cycle');
const Module = require('../src/models/Module');
const Doc = require('../src/models/Doc');
const IntakeTicket = require('../src/models/IntakeTicket');
const ProjectMember = require('../src/models/ProjectMember');
const ProjectInvitation = require('../src/models/ProjectInvitation');
const Blog = require('../src/models/Blog');
const Faq = require('../src/models/Faq');
const adminController = require('../src/controllers/admin.controller');
const { verifyProjectSubscription } = require('../src/controllers/subscription.controller');
const { requirePageAccess } = require('../src/middleware/auth.middleware');
const {
  ALL_PAGE_KEYS,
  normalizePageAccess,
  getUserAllowedPages,
  hasPageAccess,
  hasManualPageGrant,
} = require('../src/utils/pageAccess');
const {
  isManualSubscriptionGrant,
  normalizeSubscriptionOutput,
} = require('../src/utils/subscriptionMeta');
const { runHandler, createStubRegistry, makeQuery } = require('./helpers/httpMock');

const stubs = createStubRegistry();

afterEach(() => {
  stubs.restoreAll();
});

describe('Page-Wise Access Control & Everything Scope', () => {
  it('normalizePageAccess normalizes Everything ("all") and Custom page lists safely', () => {
    const everything = normalizePageAccess('all', ['dashboard']);
    assert.equal(everything.accessScope, 'all');
    assert.deepEqual(everything.allowedPages, ALL_PAGE_KEYS);

    const custom = normalizePageAccess('custom', ['projects', 'unknown_page', 'projects', 'attendance']);
    assert.equal(custom.accessScope, 'custom');
    assert.deepEqual(custom.allowedPages, ['projects', 'attendance']);
  });

  it('hasPageAccess and requirePageAccess enforce custom page restrictions and permit Super Admin / Everything', async () => {
    const restrictedUser = {
      _id: 'u-page-1',
      email: 'member@example.com',
      isSuperAdmin: false,
      accessScope: 'custom',
      allowedPages: ['projects', 'attendance'],
    };

    assert.equal(hasPageAccess(restrictedUser, 'projects'), true);
    assert.equal(hasPageAccess(restrictedUser, 'attendance'), true);
    assert.equal(hasPageAccess(restrictedUser, 'dashboard'), false);
    assert.deepEqual(getUserAllowedPages(restrictedUser), ['projects', 'attendance']);

    const denied = await runHandler(requirePageAccess('dashboard'), { user: restrictedUser });
    assert.equal(denied.statusCode, 403);
    assert.equal(denied.body.code, 'PAGE_ACCESS_DENIED');

    let passed = false;
    const allowed = await runHandler(
      [requirePageAccess('projects'), (req, res) => { passed = true; res.status(200).json({ ok: true }); }],
      { user: restrictedUser }
    );
    assert.equal(allowed.statusCode, 200);
    assert.equal(passed, true);

    let adminPassed = false;
    const superAdmin = await runHandler(
      [requirePageAccess('dashboard'), (req, res) => { adminPassed = true; res.status(200).json({ ok: true }); }],
      { user: { _id: 'sa-1', email: 'superadmin@example.com', isSuperAdmin: true, accessScope: 'custom', allowedPages: [] } }
    );
    assert.equal(superAdmin.statusCode, 200);
    assert.equal(adminPassed, true);
  });

  it('updateUserPageAccess and action="page_access" never activate or mutate Subscription', async () => {
    const fakeUser = {
      _id: 'u-paid-1',
      name: 'Trial User',
      email: 'trial@example.com',
      isSuperAdmin: false,
      isActive: true,
      accessScope: 'all',
      allowedPages: [...ALL_PAGE_KEYS],
      createdAt: new Date(),
      async save() {
        return this;
      },
      toPublicJSON() {
        return {
          _id: this._id,
          name: this.name,
          email: this.email,
          accessScope: this.accessScope,
          allowedPages: this.allowedPages,
        };
      },
    };

    let subMutated = false;
    stubs.stub(User, 'findById', () => Promise.resolve(fakeUser));
    stubs.stub(Subscription, 'findOne', () => makeQuery({ user: 'u-paid-1', plan: 'free', status: 'expired' }));
    stubs.stub(Subscription, 'findOneAndUpdate', () => {
      subMutated = true;
      return Promise.resolve({ user: 'u-paid-1', plan: 'pro', status: 'active' });
    });
    stubs.stub(Subscription, 'create', () => {
      subMutated = true;
      return Promise.resolve({});
    });
    stubs.stub(Subscription, 'updateOne', () => {
      subMutated = true;
      return Promise.resolve({});
    });
    stubs.stub(Notification, 'create', () => Promise.resolve({}));

    // Step 1: Give custom page-wise access via dedicated endpoint
    const res1 = await runHandler(adminController.updateUserPageAccess, {
      params: { id: 'u-paid-1' },
      user: { _id: 'sa-1' },
      body: {
        accessScope: 'custom',
        allowedPages: ['dashboard', 'projects', 'billing'],
      },
    });
    assert.equal(res1.statusCode, 200);
    assert.equal(fakeUser.accessScope, 'custom');
    assert.deepEqual(fakeUser.allowedPages, ['dashboard', 'projects', 'billing']);
    assert.equal(subMutated, false);

    // Step 2: Grant Everything via updateUserPageAccess
    const res2 = await runHandler(adminController.updateUserPageAccess, {
      params: { id: 'u-paid-1' },
      user: { _id: 'sa-1' },
      body: {
        accessScope: 'all',
      },
    });
    assert.equal(res2.statusCode, 200);
    assert.equal(fakeUser.accessScope, 'all');
    assert.deepEqual(fakeUser.allowedPages, ALL_PAGE_KEYS);
    assert.equal(subMutated, false);

    // Step 3: Even via updateUserSubscription with action='page_access', Subscription stays untouched
    const res3 = await runHandler(adminController.updateUserSubscription, {
      params: { id: 'u-paid-1' },
      user: { _id: 'sa-1' },
      body: {
        action: 'page_access',
        accessScope: 'custom',
        allowedPages: ['attendance'],
      },
    });
    assert.equal(res3.statusCode, 200);
    assert.equal(fakeUser.accessScope, 'custom');
    assert.deepEqual(fakeUser.allowedPages, ['attendance']);
    assert.equal(subMutated, false);
  });

  it('verifyProjectSubscription honors Super Admin page-wise access on expired subscription without activating billing', async () => {
    stubs.stub(Project, 'findById', () => makeQuery({ _id: 'proj-9', createdBy: 'owner-9' }));
    stubs.stub(ProjectMember, 'find', () => makeQuery([]));
    stubs.stub(Subscription, 'findOne', () => makeQuery(null));
    stubs.stub(User, 'findOne', () =>
      makeQuery({
        _id: 'owner-9',
        name: 'Granted Owner',
        accessScope: 'custom',
        allowedPages: ['projects'],
        pageAccessOverride: true,
      })
    );

    const coverage = await verifyProjectSubscription('proj-9');
    assert.equal(coverage.hasActiveSubscription, true);
    assert.equal(coverage.plan, 'page_access');
    assert.equal(hasManualPageGrant({ accessScope: 'custom', pageAccessOverride: false }), true);
  });

  it('custom days subscription logs custom history, unlocks all pages, and never increases estimatedMRR', async () => {
    const fakeUser = {
      _id: 'u-custom-1',
      name: 'Custom User',
      email: 'custom@example.com',
      isSuperAdmin: false,
      isActive: true,
      accessScope: 'custom',
      allowedPages: ['attendance'],
      pageAccessOverride: true,
      createdAt: new Date(),
      async save() {
        return this;
      },
      toPublicJSON() {
        return {
          _id: this._id,
          name: this.name,
          email: this.email,
          accessScope: this.accessScope,
          allowedPages: this.allowedPages,
          pageAccessOverride: this.pageAccessOverride,
        };
      },
    };

    let savedSubUpdate = null;
    stubs.stub(User, 'findById', () => Promise.resolve(fakeUser));
    stubs.stub(Subscription, 'findOne', () => makeQuery({ user: 'u-custom-1', status: 'expired', amount: 0 }));
    stubs.stub(Subscription, 'findOneAndUpdate', async (_f, update) => {
      savedSubUpdate = update;
      return { user: 'u-custom-1', ...update };
    });
    stubs.stub(Notification, 'create', () => Promise.resolve({}));

    const grantRes = await runHandler(adminController.updateUserSubscription, {
      params: { id: 'u-custom-1' },
      user: { _id: 'sa-1' },
      body: {
        action: 'custom_access',
        plan: 'pro',
        status: 'active',
        days: 45,
        mode: 'set_from_now',
      },
    });

    assert.equal(grantRes.statusCode, 200);
    assert.equal(fakeUser.accessScope, 'all');
    assert.deepEqual(fakeUser.allowedPages, ALL_PAGE_KEYS);
    assert.equal(fakeUser.pageAccessOverride, false);
    assert.equal(savedSubUpdate.billingCycle, 'custom');
    assert.equal(savedSubUpdate.isManualGrant, true);
    assert.equal(savedSubUpdate.isCustomGrant, true);
    assert.equal(savedSubUpdate.customDays, 45);
    assert.equal(savedSubUpdate.amount, 0);
    assert.match(savedSubUpdate.$push.history.plan, /Custom Subscription \(45 days\) — Granted by Super Admin/);

    // Verify getMetrics ignores manual admin grants (custom days, lifetime, zero amount) in estimatedMRR
    const future = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);
    stubs.stub(User, 'countDocuments', () => Promise.resolve(3));
    stubs.stub(Project, 'countDocuments', () => Promise.resolve(1));
    stubs.stub(Task, 'countDocuments', () => Promise.resolve(0));
    stubs.stub(Task, 'aggregate', () => ({ option: () => Promise.resolve([]) }));
    stubs.stub(Meeting, 'countDocuments', () => Promise.resolve(0));
    stubs.stub(Cycle, 'countDocuments', () => Promise.resolve(0));
    stubs.stub(Module, 'countDocuments', () => Promise.resolve(0));
    stubs.stub(Doc, 'countDocuments', () => Promise.resolve(0));
    stubs.stub(IntakeTicket, 'countDocuments', () => Promise.resolve(0));
    stubs.stub(ProjectMember, 'countDocuments', () => Promise.resolve(0));
    stubs.stub(ProjectInvitation, 'countDocuments', () => Promise.resolve(0));
    stubs.stub(Blog, 'countDocuments', () => Promise.resolve(0));
    stubs.stub(Faq, 'countDocuments', () => Promise.resolve(0));
    stubs.stub(User, 'find', () =>
      makeQuery([
        { _id: 'u-paid-1', name: 'Paid', email: 'paid@example.com', isSuperAdmin: false, accessScope: 'all' },
        { _id: 'u-custom-1', name: 'Custom', email: 'custom@example.com', isSuperAdmin: false, accessScope: 'custom', allowedPages: ['projects'] },
        { _id: 'u-vip-1', name: 'VIP', email: 'vip@example.com', isSuperAdmin: false, accessScope: 'all' },
        { _id: 'u-deleted-1', name: 'Deleted Trial', email: 'deleted@example.com', isSuperAdmin: false, isDeleted: true, accessScope: 'all' },
      ])
    );
    stubs.stub(Subscription, 'find', () =>
      makeQuery([
        {
          user: 'u-paid-1',
          plan: 'standard',
          status: 'active',
          amount: 2000,
          billingCycle: 'monthly',
          isManualGrant: false,
          currentPeriodEnd: future,
          history: [
            {
              paymentId: 'pay_1',
              orderId: 'order_1',
              amount: 2000,
              plan: 'Standard Plan',
              paidAt: new Date(),
              gateway: 'Razorpay',
              method: 'upi',
            },
          ],
        },
        { user: 'u-custom-1', plan: 'pro', status: 'active', amount: 0, billingCycle: 'custom', isManualGrant: true, isCustomGrant: true, customDays: 45, currentPeriodEnd: future, history: [{ paymentId: 'admin_45', amount: 0, plan: 'Custom Subscription (45d)', paidAt: new Date(), gateway: 'Admin Panel', method: 'custom_days' }] },
        { user: 'u-vip-1', plan: 'pro', status: 'active', amount: 0, billingCycle: 'custom', isLifetime: true, isManualGrant: true, isCustomGrant: true, currentPeriodEnd: null, history: [] },
        { user: 'u-deleted-1', plan: 'free', status: 'trialing', amount: 0, currentPeriodEnd: future, history: [] },
        { user: 'u-orphan-1', plan: 'pro', status: 'active', amount: 3000, currentPeriodEnd: future, history: [] },
      ])
    );

    const metricsRes = await runHandler(adminController.getMetrics, {});
    assert.equal(metricsRes.statusCode, 200);
    // Only the real paid ₹2,000 Standard plan is counted toward estimatedMRR!
    assert.equal(metricsRes.body.metrics.estimatedMRR, 2000);
    // Manual custom grants, lifetime VIPs, page-wise users, soft-deleted trials, and orphans never inflate Pro/Trial counts
    assert.equal(metricsRes.body.metrics.subscriptions.total, 3);
    assert.equal(metricsRes.body.metrics.subscriptions.active, 1);
    assert.equal(metricsRes.body.metrics.subscriptions.activeStandard, 1);
    assert.equal(metricsRes.body.metrics.subscriptions.activePro, 0);
    assert.equal(metricsRes.body.metrics.subscriptions.trialing, 0);
    assert.equal(metricsRes.body.metrics.subscriptions.lifetime, 1);
    assert.equal(metricsRes.body.metrics.subscriptions.pageWiseOnly, 1);
    assert.equal(metricsRes.body.metrics.recentPayments.length, 2);
    const customTx = metricsRes.body.metrics.recentPayments.find((p) => p.userId === 'u-custom-1');
    const paidTx = metricsRes.body.metrics.recentPayments.find((p) => p.userId === 'u-paid-1');
    assert.deepEqual(customTx.userAllowedPages, ['projects']);
    assert.equal('userAllowedPages' in paidTx, false);
  });

  it('normalizes legacy Admin Panel grants even when DB lacks isCustomGrant/isManualGrant flags', () => {
    const legacyAdminGrant = {
      plan: 'pro',
      status: 'active',
      amount: 3000,
      billingCycle: 'monthly',
      isLifetime: false,
      razorpayPaymentId: null,
      history: [
        {
          paymentId: 'admin_days_15_1796200000',
          orderId: 'admin_custom_1796200000',
          amount: 0,
          plan: 'Pro Plan (15d custom)',
          gateway: 'Admin Panel',
          method: 'custom_days',
        },
      ],
    };

    assert.equal(isManualSubscriptionGrant(legacyAdminGrant), true);
    const normalized = normalizeSubscriptionOutput(legacyAdminGrant);
    assert.equal(normalized.isManualGrant, true);
    assert.equal(normalized.isCustomGrant, true);
    assert.equal(normalized.customDays, 15);
    assert.equal(normalized.amount, 0);
    assert.equal(normalized.billingCycle, 'custom');

    const realPaidSub = {
      plan: 'pro',
      status: 'active',
      amount: 3000,
      billingCycle: 'monthly',
      isLifetime: false,
      razorpayPaymentId: 'pay_live_987654',
      history: [
        {
          paymentId: 'pay_live_987654',
          amount: 3000,
          plan: 'Pro Plan',
          gateway: 'Razorpay',
          method: 'UPI',
        },
      ],
    };

    assert.equal(isManualSubscriptionGrant(realPaidSub), false);
    const normalizedPaid = normalizeSubscriptionOutput(realPaidSub);
    assert.equal(normalizedPaid.isCustomGrant, false);
    assert.equal(normalizedPaid.amount, 3000);
    assert.equal(normalizedPaid.billingCycle, 'monthly');
  });

  it('suppresses custom subscription grant display when user only has page-wise access without paid Razorpay sub', () => {
    const staleAdminGrant = {
      plan: 'pro',
      status: 'active',
      amount: 0,
      billingCycle: 'custom',
      isLifetime: false,
      isManualGrant: true,
      isCustomGrant: true,
      customDays: 30,
      razorpayPaymentId: null,
      history: [],
    };
    const pageWiseUser = { accessScope: 'custom', allowedPages: ['dashboard', 'tasks'] };

    const normalized = normalizeSubscriptionOutput(staleAdminGrant, pageWiseUser);
    assert.equal(normalized.isPageWiseOnly, true);
    assert.equal(normalized.isCustomGrant, false);
    assert.equal(normalized.isManualGrant, false);
    assert.equal(normalized.isLifetime, false);
    assert.equal(normalized.customDays, null);
    assert.equal(normalized.amount, 0);
  });
});
