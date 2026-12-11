const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const Subscription = require('../src/models/Subscription');
const User = require('../src/models/User');
const subscriptionController = require('../src/controllers/subscription.controller');
const adminController = require('../src/controllers/admin.controller');
const { buildPaymentInvoicePdf } = require('../src/utils/invoicePdf');
const { classifyApiActivity } = require('../src/utils/activityClassifier');
const { runHandler, createStubRegistry, makeQuery } = require('./helpers/httpMock');

const stubs = createStubRegistry();
const origWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

afterEach(() => {
  stubs.restoreAll();
  if (origWebhookSecret === undefined) {
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
  } else {
    process.env.RAZORPAY_WEBHOOK_SECRET = origWebhookSecret;
  }
});

function signPayload(secret, payloadObj) {
  const rawBody = Buffer.from(JSON.stringify(payloadObj));
  const signature = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return { rawBody, signature };
}

describe('Billing & Razorpay Webhook Security', () => {
  it('handleWebhook rejects missing x-razorpay-signature header with 400', async () => {
    process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test_123';
    const { statusCode, body } = await runHandler(subscriptionController.handleWebhook, {
      headers: {},
      body: { event: 'payment.captured' },
    });
    assert.equal(statusCode, 400);
    assert.equal(body.status, 'rejected');
  });

  it('handleWebhook returns 500 if RAZORPAY_WEBHOOK_SECRET is not configured', async () => {
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    const { statusCode, body } = await runHandler(subscriptionController.handleWebhook, {
      headers: { 'x-razorpay-signature': 'deadbeef' },
      body: { event: 'payment.captured' },
    });
    assert.equal(statusCode, 500);
    assert.equal(body.status, 'error');
  });

  it('handleWebhook rejects forged HMAC signature with 400 invalid_signature', async () => {
    process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test_123';
    const payload = { event: 'payment.captured', payload: {} };
    const { rawBody } = signPayload('wrong_secret', payload);

    const { statusCode, body } = await runHandler(subscriptionController.handleWebhook, {
      headers: { 'x-razorpay-signature': '0'.repeat(64) },
      body: payload,
      rawBody,
    });
    assert.equal(statusCode, 400);
    assert.equal(body.status, 'invalid_signature');
  });

  it('handleWebhook rejects underpaid payment amount with 400 amount_mismatch', async () => {
    const secret = 'whsec_test_123';
    process.env.RAZORPAY_WEBHOOK_SECRET = secret;
    const payload = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_underpaid',
            order_id: 'order_1',
            amount: 500, // standard requires 200000 paise
            notes: { userId: 'u-1', plan: 'standard' },
          },
        },
      },
    };
    const { rawBody, signature } = signPayload(secret, payload);

    const { statusCode, body } = await runHandler(subscriptionController.handleWebhook, {
      headers: { 'x-razorpay-signature': signature },
      body: payload,
      rawBody,
    });
    assert.equal(statusCode, 400);
    assert.equal(body.status, 'amount_mismatch');
  });

  it('handleWebhook enforces idempotency for already processed payment IDs', async () => {
    const secret = 'whsec_test_123';
    process.env.RAZORPAY_WEBHOOK_SECRET = secret;
    const payload = {
      event: 'order.paid',
      payload: {
        payment: {
          entity: {
            id: 'pay_dup_1',
            order_id: 'order_dup_1',
            amount: 200000,
            notes: { userId: 'u-1', plan: 'standard' },
          },
        },
      },
    };
    const { rawBody, signature } = signPayload(secret, payload);

    stubs.stub(Subscription, 'findOne', () => makeQuery({ _id: 'sub-1', razorpayPaymentId: 'pay_dup_1' }));

    const { statusCode, body } = await runHandler(subscriptionController.handleWebhook, {
      headers: { 'x-razorpay-signature': signature },
      body: payload,
      rawBody,
    });
    assert.equal(statusCode, 200);
    assert.equal(body.status, 'already_processed');
  });

  it('handleWebhook activates subscription with valid HMAC signature and full payment amount', async () => {
    const secret = 'whsec_test_123';
    process.env.RAZORPAY_WEBHOOK_SECRET = secret;
    const payload = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_valid_99',
            order_id: 'order_valid_99',
            amount: 200000,
            notes: { userId: 'u-sub-99', plan: 'standard' },
          },
        },
      },
    };
    const { rawBody, signature } = signPayload(secret, payload);

    let updatedFilter = null;
    let updatedDoc = null;
    let unlockedUserId = null;
    let unlockedUserPayload = null;
    stubs.stub(Subscription, 'findOne', () => makeQuery(null));
    stubs.stub(Subscription, 'findOneAndUpdate', async (filter, update) => {
      updatedFilter = filter;
      updatedDoc = update;
      return { user: 'u-sub-99', status: 'active' };
    });
    stubs.stub(User, 'findByIdAndUpdate', async (id, update) => {
      unlockedUserId = id;
      unlockedUserPayload = update;
      return { _id: id, name: 'Sub Owner', email: 'subowner@example.com', ...update };
    });

    const prevFetch = global.fetch;
    const prevKey = process.env.RESEND_API_KEY;
    const prevFrom = process.env.RESEND_FROM;
    process.env.RESEND_API_KEY = 're_test_key';
    process.env.RESEND_FROM = 'Karyoflow Security <no-reply@karyoflow.com>';
    const sentEmails = [];
    global.fetch = async (url, options) => {
      sentEmails.push(JSON.parse(options.body));
      return { ok: true, status: 200, json: async () => ({ id: 'sub-email-1' }) };
    };

    try {
      const { statusCode, body } = await runHandler(subscriptionController.handleWebhook, {
        headers: { 'x-razorpay-signature': signature },
        body: payload,
        rawBody,
      });

      assert.equal(statusCode, 200);
      assert.equal(body.status, 'ok');
      assert.deepEqual(updatedFilter, { user: 'u-sub-99' });
      assert.equal(updatedDoc.plan, 'standard');
      assert.equal(updatedDoc.status, 'active');
      assert.equal(updatedDoc.amount, 2000);
      assert.equal(updatedDoc.razorpayPaymentId, 'pay_valid_99');
      assert.equal(unlockedUserId, 'u-sub-99');
      assert.equal(unlockedUserPayload.accessScope, 'all');

      await new Promise((r) => setTimeout(r, 15));
      assert.equal(sentEmails.length, 1);
      assert.equal(sentEmails[0].to[0], 'subowner@example.com');
      assert.equal(sentEmails[0].subject, 'Karyoflow: Standard Plan is now active!');
      assert.match(sentEmails[0].html, /pay_valid_99/);
    } finally {
      global.fetch = prevFetch;
      if (prevKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevKey;
      if (prevFrom === undefined) delete process.env.RESEND_FROM;
      else process.env.RESEND_FROM = prevFrom;
    }
  });

  it('handleWebhook falls back to order.entity.notes and resets cancelAtPeriodEnd & manual grant flags', async () => {
    const secret = 'whsec_test_123';
    process.env.RAZORPAY_WEBHOOK_SECRET = secret;
    const payload = {
      event: 'order.paid',
      payload: {
        order: {
          entity: {
            id: 'order_fallback_1',
            notes: { userId: 'u-order-note', plan: 'pro' },
          },
        },
        payment: {
          entity: {
            id: 'pay_order_note_1',
            order_id: 'order_fallback_1',
            amount: 300000,
            method: 'upi',
            notes: {},
          },
        },
      },
    };
    const { rawBody, signature } = signPayload(secret, payload);

    let updatedDoc = null;
    let unlockedPayload = null;
    stubs.stub(Subscription, 'findOne', () => makeQuery(null));
    stubs.stub(Subscription, 'findOneAndUpdate', async (_filter, update) => {
      updatedDoc = update;
      return { user: 'u-order-note', status: 'active', plan: 'pro' };
    });
    stubs.stub(User, 'findByIdAndUpdate', async (id, update) => {
      unlockedPayload = update;
      return { _id: id, name: 'Pro Owner', email: 'pro@example.com', ...update };
    });

    const { statusCode, body } = await runHandler(subscriptionController.handleWebhook, {
      headers: { 'x-razorpay-signature': signature },
      body: payload,
      rawBody,
    });

    assert.equal(statusCode, 200);
    assert.equal(body.status, 'ok');
    assert.equal(updatedDoc.plan, 'pro');
    assert.equal(updatedDoc.status, 'active');
    assert.equal(updatedDoc.cancelAtPeriodEnd, false);
    assert.equal(updatedDoc.isLifetime, false);
    assert.equal(updatedDoc.isManualGrant, false);
    assert.equal(updatedDoc.isCustomGrant, false);
    assert.equal(updatedDoc.customDays, null);
    assert.equal(unlockedPayload.accessScope, 'all');
    assert.equal(unlockedPayload.pageAccessOverride, false);
  });

  it('activatePaidSubscription updates Subscription, clears overrides, unlocks User pages, and normalizes cleanly', async () => {
    let subUpdate = null;
    let userUpdate = null;
    stubs.stub(Subscription, 'findOneAndUpdate', async (_filter, update) => {
      subUpdate = update;
      return {
        _id: 'sub-act-1',
        user: 'u-act-1',
        plan: update.plan,
        status: update.status,
        amount: update.amount,
        cancelAtPeriodEnd: update.cancelAtPeriodEnd,
        isLifetime: update.isLifetime,
        isManualGrant: update.isManualGrant,
        isCustomGrant: update.isCustomGrant,
        customDays: update.customDays,
        currentPeriodEnd: update.currentPeriodEnd,
      };
    });
    stubs.stub(User, 'findByIdAndUpdate', async (id, update) => {
      userUpdate = update;
      return { _id: id, name: 'Activated User', email: 'act@example.com', ...update };
    });

    const { updatedSub, unlockedUser } = await subscriptionController.activatePaidSubscription({
      userId: 'u-act-1',
      selectedPlan: { id: 'pro', name: 'Pro Plan', price: 3000 },
      orderId: 'order_act_1',
      paymentId: 'pay_act_1',
      signature: 'sig_act_1',
      paymentMethod: 'UPI',
    });

    assert.equal(subUpdate.plan, 'pro');
    assert.equal(subUpdate.status, 'active');
    assert.equal(subUpdate.cancelAtPeriodEnd, false);
    assert.equal(subUpdate.razorpayOrderId, 'order_act_1');
    assert.equal(subUpdate.razorpaySignature, 'sig_act_1');
    assert.equal(userUpdate.accessScope, 'all');
    assert.equal(userUpdate.pageAccessOverride, false);
    assert.equal(updatedSub.status, 'active');
    assert.equal(unlockedUser.accessScope, 'all');
  });

  it('buildPaymentInvoicePdf generates valid PDF bytes with payment metadata and escaped strings', () => {
    const { pdfBuffer, invoiceNumber } = buildPaymentInvoicePdf({
      user: { name: 'Kumar (Dev)', email: 'kumar@karyoflow.com' },
      subscription: { billingCycle: 'monthly' },
      entry: {
        paymentId: 'pay_inv_987654',
        orderId: 'order_inv_123456',
        amount: 3000,
        plan: 'Pro Plan — Monthly',
        paidAt: '2026-12-09T10:00:00.000Z',
        gateway: 'Razorpay',
        paymentMethod: 'UPI',
      },
    });

    assert.ok(Buffer.isBuffer(pdfBuffer));
    const text = pdfBuffer.toString('utf8');
    assert.match(invoiceNumber, /^INV-202612-/);
    assert.ok(text.startsWith('%PDF-1.4\n'));
    assert.ok(text.includes('%%EOF'));
    assert.ok(text.includes('xref'));
    assert.ok(text.includes('Kumar \\(Dev\\)'));
    assert.ok(text.includes('pay_inv_987654'));
    assert.ok(text.includes('INR 3,000.00'));
    assert.ok(text.includes('Pro Plan - Monthly'));
    assert.ok(text.includes('karyoflowofficial@gmail.com'));
  });

  it('buildPaymentInvoicePdf preserves long admin grant metadata without truncation', () => {
    const { pdfBuffer } = buildPaymentInvoicePdf({
      user: { name: 'Dev Admin', email: 'dev@karyoflow.com' },
      subscription: { billingCycle: 'custom' },
      entry: {
        paymentId: 'admin_days_2_1796303812345_9988',
        orderId: 'admin_custom_1796303812345_7766',
        amount: 0,
        plan: 'Custom 2 Days Grant',
        paidAt: '2026-12-09T10:00:00.000Z',
        gateway: 'Admin Panel',
        paymentMethod: '2 Days (Super Admin Grant)',
      },
    });
    const text = pdfBuffer.toString('utf8');
    assert.ok(text.includes('2 Days \\(Super Admin Grant\\)'));
    assert.ok(text.includes('admin_days_2_1796303812345_9988'));
    assert.ok(text.includes('admin_custom_1796303812345_7766'));
    assert.ok(!text.includes('admin_days_2_17963038...'));
  });

  it('downloadInvoice streams application/pdf for matching paymentId or index and returns 404 when missing', async () => {
    const subDoc = {
      user: 'u-inv-1',
      billingCycle: 'monthly',
      history: [
        {
          paymentId: 'pay_abc_111',
          orderId: 'order_abc_111',
          amount: 2000,
          plan: 'Standard Plan',
          paidAt: '2026-12-01T00:00:00.000Z',
          gateway: 'Razorpay',
          paymentMethod: 'CARD',
        },
        {
          orderId: 'order_no_pid',
          amount: 0,
          plan: 'Lifetime VIP Subscription — Granted by Super Admin',
          paidAt: '2026-12-05T00:00:00.000Z',
          gateway: 'Admin Panel',
          paymentMethod: 'Admin Grant',
        },
      ],
    };

    stubs.stub(Subscription, 'findOne', () => makeQuery(subDoc));

    const resByPid = await runHandler(subscriptionController.downloadInvoice, {
      method: 'GET',
      params: { paymentRef: 'pay_abc_111' },
      user: { _id: 'u-inv-1', name: 'Priya', email: 'priya@example.com' },
    });
    assert.equal(resByPid.statusCode, 200);
    assert.equal(resByPid.res.headers['content-type'], 'application/pdf');
    assert.match(resByPid.res.headers['content-disposition'], /attachment; filename="Karyoflow-INV-202612-/);
    assert.ok(Buffer.isBuffer(resByPid.body));
    assert.ok(resByPid.body.toString('utf8').includes('pay_abc_111'));

    const resByIdx = await runHandler(subscriptionController.downloadInvoice, {
      method: 'GET',
      params: { paymentRef: 'idx-1' },
      user: { _id: 'u-inv-1', name: 'Priya', email: 'priya@example.com' },
    });
    assert.equal(resByIdx.statusCode, 200);
    assert.equal(resByIdx.res.headers['content-type'], 'application/pdf');
    assert.ok(resByIdx.body.toString('utf8').includes('ADMIN GRANT'));

    const resMissing = await runHandler(subscriptionController.downloadInvoice, {
      method: 'GET',
      params: { paymentRef: 'pay_unknown' },
      user: { _id: 'u-inv-1', name: 'Priya', email: 'priya@example.com' },
    });
    assert.equal(resMissing.statusCode, 404);

    assert.deepEqual(classifyApiActivity('GET', '/api/subscriptions/invoices/pay_abc_111'), {
      category: 'READ',
      actionLabel: 'Payment Invoice Downloaded',
    });
  });

  it('admin downloadUserInvoice generates PDF for any user (including soft-deleted owners) and rejects invalid userId', async () => {
    const invalidRes = await runHandler(adminController.downloadUserInvoice, {
      method: 'GET',
      params: { userId: 'bad-id', paymentRef: 'pay_1' },
    });
    assert.equal(invalidRes.statusCode, 400);

    const targetId = '507f1f77bcf86cd799439011';
    stubs.stub(User, 'findById', () => makeQuery({ _id: targetId, name: 'Archived Customer', email: 'arch@example.com' }));
    stubs.stub(Subscription, 'findOne', () =>
      makeQuery({
        user: targetId,
        billingCycle: 'monthly',
        history: [
          {
            paymentId: 'pay_admin_view_1',
            orderId: 'order_admin_view_1',
            amount: 3000,
            plan: 'Pro Plan',
            paidAt: '2026-12-08T12:00:00.000Z',
            gateway: 'Razorpay',
            paymentMethod: 'UPI',
          },
        ],
      })
    );

    const pdfRes = await runHandler(adminController.downloadUserInvoice, {
      method: 'GET',
      params: { userId: targetId, paymentRef: 'pay_admin_view_1' },
    });
    assert.equal(pdfRes.statusCode, 200);
    assert.equal(pdfRes.res.headers['content-type'], 'application/pdf');
    const text = pdfRes.body.toString('utf8');
    assert.ok(text.includes('Archived Customer'));
    assert.ok(text.includes('pay_admin_view_1'));

    assert.deepEqual(classifyApiActivity('GET', `/api/admin/payments/${targetId}/invoices/pay_admin_view_1`), {
      category: 'READ',
      actionLabel: 'Admin Payment Invoice Downloaded',
    });
  });
});
