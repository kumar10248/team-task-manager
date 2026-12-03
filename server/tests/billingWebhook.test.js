const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const Subscription = require('../src/models/Subscription');
const User = require('../src/models/User');
const subscriptionController = require('../src/controllers/subscription.controller');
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
      return { _id: id, ...update };
    });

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
  });
});
