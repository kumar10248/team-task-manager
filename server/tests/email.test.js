const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const nodemailer = require('nodemailer');

const {
  normalizeSender,
  parseSenderIdentity,
  sendPasswordResetEmail,
  sendSignupOtpEmail,
  sendAccountDeleteOtpEmail,
  sendWelcomeEmail,
  sendSubscriptionConfirmationEmail,
} = require('../src/utils/email');

const ENV_KEYS = [
  'RESEND_API_KEY',
  'RESEND_FROM',
  'BREVO_API_KEY',
  'BREVO_SENDER',
  'EMAIL_FROM',
  'EMAIL_REPLY_TO',
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_SECURE',
  'SMTP_SERVICE',
  'SMTP_USER',
  'SMTP_PASS',
];

const ORIGINAL_ENV = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
const originalFetch = global.fetch;
const originalCreateTransport = nodemailer.createTransport;

function clearEmailEnv() {
  for (const k of ENV_KEYS) delete process.env[k];
}

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (ORIGINAL_ENV[k] === undefined) delete process.env[k];
    else process.env[k] = ORIGINAL_ENV[k];
  }
  global.fetch = originalFetch;
  nodemailer.createTransport = originalCreateTransport;
});

describe('Email configuration & password reset delivery', () => {
  it('normalizeSender strips outer quotes and whitespace cleanly', () => {
    assert.equal(
      normalizeSender('  "Karyoflow Security <no-reply@karyoflow.com>"  '),
      'Karyoflow Security <no-reply@karyoflow.com>'
    );
    assert.equal(normalizeSender("'no-reply@karyoflow.com'"), 'no-reply@karyoflow.com');
  });

  it('parseSenderIdentity extracts name and email address for Brevo/SMTP', () => {
    assert.deepEqual(parseSenderIdentity('"Karyoflow Security <no-reply@karyoflow.com>"'), {
      name: 'Karyoflow Security',
      email: 'no-reply@karyoflow.com',
    });
    assert.deepEqual(parseSenderIdentity('no-reply@karyoflow.com'), {
      name: 'Karyoflow Security',
      email: 'no-reply@karyoflow.com',
    });
  });

  it('sends password reset email via Resend with karyoflow.com sender and escaped HTML', async () => {
    clearEmailEnv();
    process.env.RESEND_API_KEY = 're_test_key';
    process.env.RESEND_FROM = '"Karyoflow Security <no-reply@karyoflow.com>"';
    process.env.EMAIL_REPLY_TO = 'support@karyoflow.com';

    let capturedRequest = null;
    global.fetch = async (url, options) => {
      capturedRequest = { url, options, body: JSON.parse(options.body) };
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: 'resend-msg-1' }),
      };
    };

    const result = await sendPasswordResetEmail({
      to: 'alice@example.com',
      name: 'Alice <Admin>',
      code: '482910',
    });

    assert.equal(result.success, true);
    assert.equal(result.provider, 'resend');
    assert.equal(result.messageId, 'resend-msg-1');
    assert.equal(capturedRequest.url, 'https://api.resend.com/emails');
    assert.equal(capturedRequest.body.from, 'Karyoflow Security <no-reply@karyoflow.com>');
    assert.equal(capturedRequest.body.reply_to, 'support@karyoflow.com');
    assert.deepEqual(capturedRequest.body.to, ['alice@example.com']);
    assert.equal(capturedRequest.body.subject, '482910 is your Karyoflow verification code');
    assert.match(capturedRequest.body.html, /Alice &lt;Admin&gt;/);
    assert.doesNotMatch(capturedRequest.body.html, /Alice <Admin>/);
  });

  it('falls back to SMTP when Resend rejects unverified custom domain instead of faking renderBlocked', async () => {
    clearEmailEnv();
    process.env.RESEND_API_KEY = 're_test_key';
    process.env.RESEND_FROM = 'Karyoflow Security <no-reply@karyoflow.com>';
    process.env.SMTP_HOST = 'smtp.gmail.com';
    process.env.SMTP_USER = 'sender@gmail.com';
    process.env.SMTP_PASS = 'abcd efgh ijkl mnop';

    let fetchCount = 0;
    global.fetch = async () => {
      fetchCount += 1;
      return {
        ok: false,
        status: 403,
        json: async () => ({
          message: 'The karyoflow.com domain is not verified. Please, add and verify your domain on https://resend.com/domains',
        }),
      };
    };

    let smtpSent = null;
    nodemailer.createTransport = () => ({
      async sendMail(mail) {
        smtpSent = mail;
        return { messageId: 'smtp-fallback-1' };
      },
    });

    const result = await sendPasswordResetEmail({
      to: 'user@example.com',
      name: 'Bob',
      code: '123456',
    });

    assert.equal(fetchCount, 1);
    assert.equal(result.success, true);
    assert.equal(result.provider, 'smtp');
    assert.equal(smtpSent.to, 'user@example.com');
    assert.match(smtpSent.subject, /123456/);
  });

  it('throws descriptive error when Resend fails and no fallback provider is configured', async () => {
    clearEmailEnv();
    process.env.RESEND_API_KEY = 're_test_key';
    process.env.EMAIL_FROM = 'Karyoflow Security <no-reply@karyoflow.com>';

    global.fetch = async () => ({
      ok: false,
      status: 403,
      json: async () => ({
        message: 'The karyoflow.com domain is not verified.',
      }),
    });

    await assert.rejects(
      () =>
        sendPasswordResetEmail({
          to: 'user@example.com',
          name: 'Bob',
          code: '654321',
        }),
      /Resend: The karyoflow\.com domain is not verified/
    );
  });

  it('sends signup verification OTP email via SMTP/Gmail or Resend', async () => {
    clearEmailEnv();
    process.env.SMTP_HOST = 'smtp.gmail.com';
    process.env.SMTP_USER = 'harshay.131@gmail.com';
    process.env.SMTP_PASS = 'abcd efgh ijkl mnop';

    let smtpSent = null;
    nodemailer.createTransport = () => ({
      async sendMail(mail) {
        smtpSent = mail;
        return { messageId: 'gmail-otp-1' };
      },
    });

    const result = await sendSignupOtpEmail({
      to: 'newuser@gmail.com',
      name: 'New User',
      code: '739201',
    });

    assert.equal(result.success, true);
    assert.equal(result.provider, 'smtp');
    assert.equal(smtpSent.to, 'newuser@gmail.com');
    assert.equal(smtpSent.subject, '739201 is your Karyoflow signup OTP');
    assert.match(smtpSent.html, /Confirm Your Email Address/);
    assert.match(smtpSent.html, /739201/);
  });

  it('sends account deletion confirmation OTP email', async () => {
    clearEmailEnv();
    process.env.RESEND_API_KEY = 're_test_key';
    process.env.RESEND_FROM = 'Karyoflow Security <no-reply@karyoflow.com>';

    let captured = null;
    global.fetch = async (url, options) => {
      captured = JSON.parse(options.body);
      return { ok: true, status: 200, json: async () => ({ id: 'resend-del-email-1' }) };
    };

    const result = await sendAccountDeleteOtpEmail({
      to: 'member@gmail.com',
      name: 'Member',
      code: '918273',
    });

    assert.equal(result.success, true);
    assert.equal(captured.subject, '918273 is your Karyoflow account deletion OTP');
    assert.match(captured.html, /Confirm Account Deletion/);
    assert.match(captured.html, /918273/);
  });

  it('sends styled welcome confirmation email with workspace link after signup', async () => {
    clearEmailEnv();
    process.env.RESEND_API_KEY = 're_test_key';
    process.env.RESEND_FROM = 'Karyoflow Security <no-reply@karyoflow.com>';
    process.env.CLIENT_URL = 'https://karyoflow.kumardevashish.in';

    let captured = null;
    global.fetch = async (url, options) => {
      captured = JSON.parse(options.body);
      return { ok: true, status: 200, json: async () => ({ id: 'resend-welcome-1' }) };
    };

    const result = await sendWelcomeEmail({
      to: 'newmember@gmail.com',
      name: 'Priya <PM>',
    });

    assert.equal(result.success, true);
    assert.equal(result.provider, 'resend');
    assert.equal(captured.subject, 'Welcome to Karyoflow — Your account is ready!');
    assert.deepEqual(captured.to, ['newmember@gmail.com']);
    assert.match(captured.html, /Welcome to Karyoflow/);
    assert.match(captured.html, /Priya &lt;PM&gt;/);
    assert.match(captured.html, /https:\/\/karyoflow\.kumardevashish\.in\/dashboard/);
    assert.match(captured.text, /Welcome to Karyoflow!/);
  });

  it('sends styled subscription confirmation email with plan, amount, and transaction details', async () => {
    clearEmailEnv();
    process.env.RESEND_API_KEY = 're_test_key';
    process.env.RESEND_FROM = 'Karyoflow Security <no-reply@karyoflow.com>';
    process.env.CLIENT_URL = 'https://karyoflow.kumardevashish.in';

    let captured = null;
    global.fetch = async (url, options) => {
      captured = JSON.parse(options.body);
      return { ok: true, status: 200, json: async () => ({ id: 'resend-sub-1' }) };
    };

    const result = await sendSubscriptionConfirmationEmail({
      to: 'owner@example.com',
      name: 'Kumar Devashish',
      planName: 'Pro Plan',
      status: 'active',
      amount: 3000,
      currency: 'INR',
      billingCycle: 'monthly',
      currentPeriodStart: new Date('2026-12-09T00:00:00.000Z'),
      currentPeriodEnd: new Date('2027-01-08T00:00:00.000Z'),
      paymentId: 'pay_pro_123',
      orderId: 'order_pro_123',
      paymentMethod: 'UPI',
    });

    assert.equal(result.success, true);
    assert.equal(captured.subject, 'Karyoflow: Pro Plan is now active!');
    assert.deepEqual(captured.to, ['owner@example.com']);
    assert.match(captured.html, /Pro Plan/);
    assert.match(captured.html, /₹3,000/);
    assert.match(captured.html, /pay_pro_123/);
    assert.match(captured.html, /UPI/);
    assert.match(captured.html, /https:\/\/karyoflow\.kumardevashish\.in\/billing/);
    assert.match(captured.text, /Plan: Pro Plan/);
    assert.match(captured.text, /Transaction ID: pay_pro_123/);
  });

  it('throws clear error when no email provider is configured', async () => {
    clearEmailEnv();
    await assert.rejects(
      () =>
        sendPasswordResetEmail({
          to: 'user@example.com',
          name: 'Bob',
          code: '111222',
        }),
      /Email service is not configured on the server/
    );
  });
});
