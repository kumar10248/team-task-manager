const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const User = require('../src/models/User');
const Subscription = require('../src/models/Subscription');
const AttendanceLog = require('../src/models/AttendanceLog');
const ApiActivityLog = require('../src/models/ApiActivityLog');
const WorkspaceSetting = require('../src/models/WorkspaceSetting');
const authController = require('../src/controllers/auth.controller');
const { apiActivityLogger } = require('../src/middleware/activityLogger.middleware');
const { cleanResponseMiddleware, cleanApiPayload } = require('../src/middleware/cleanResponse.middleware');
const { serializePublicUser } = require('../src/utils/userSerializer');
const { resolveIpPair, sanitizeIp } = require('../src/utils/ip');
const { JWT_SECRET } = require('../src/config/jwt');
const { runHandler, createStubRegistry, makeQuery } = require('./helpers/httpMock');

const stubs = createStubRegistry();

afterEach(() => {
  stubs.restoreAll();
});

describe('Auth, Exponential Lockout, IP Attribution & Activity Logging', () => {
  it('signup rejects missing required fields with 400', async () => {
    const { statusCode, body } = await runHandler(authController.signup, {
      body: { email: 'alice@example.com' },
    });
    assert.equal(statusCode, 400);
    assert.equal(body.success, false);
  });

  it('signup rejects duplicate email (including soft-deleted accounts) and attaches req.attemptedUser', async () => {
    const existing = { _id: 'u-del', email: 'alice@example.com', name: 'Alice', isDeleted: true };
    let capturedOpts = null;
    stubs.stub(User, 'findOne', () => {
      const q = makeQuery(existing);
      const origSetOpts = q.setOptions;
      q.setOptions = (opts) => {
        capturedOpts = opts;
        return origSetOpts(opts);
      };
      return q;
    });

    const { req, statusCode, body } = await runHandler(authController.signup, {
      body: { name: 'Alice', email: 'ALICE@example.com', password: 'password123' },
    });

    assert.equal(statusCode, 409);
    assert.deepEqual(capturedOpts, { includeDeleted: true });
    assert.equal(req.attemptedUser, existing);
    assert.match(body.message, /previously deleted/i);
    assert.doesNotMatch(body.message, /Super Admin|restore/i);
  });

  it('signup sends email OTP without issuing JWT until verified via verifySignupOtp', async () => {
    const prevFetch = global.fetch;
    const prevKey = process.env.RESEND_API_KEY;
    const prevFrom = process.env.RESEND_FROM;
    process.env.RESEND_API_KEY = 're_test_key';
    process.env.RESEND_FROM = 'Karyoflow Security <no-reply@karyoflow.com>';

    let sentOtpMatch = null;
    const sentSubjects = [];
    global.fetch = async (url, options) => {
      const payload = JSON.parse(options.body);
      sentSubjects.push(payload.subject);
      const otpMatch = payload.text.match(/Verification Code:\s*(\d{6})/);
      if (otpMatch) sentOtpMatch = otpMatch;
      return { ok: true, status: 200, json: async () => ({ id: 'resend-signup-1' }) };
    };

    try {
      let createdPayload = null;
      let savedCount = 0;
      const createdUser = {
        _id: 'u-new-1',
        name: 'Bob Builder',
        email: 'bob@example.com',
        isSuperAdmin: false,
        isActive: true,
        isDeleted: false,
        isEmailVerified: false,
        emailVerificationCode: null,
        emailVerificationExpires: null,
        emailVerificationAttempts: 0,
        async save() {
          savedCount += 1;
        },
        toPublicJSON() {
          return { _id: this._id, name: this.name, email: this.email, isSuperAdmin: this.isSuperAdmin };
        },
      };

      stubs.stub(User, 'findOne', () => makeQuery(null));
      stubs.stub(User, 'create', async (doc) => {
        createdPayload = doc;
        createdUser.isEmailVerified = doc.isEmailVerified;
        createdUser.emailVerificationCode = doc.emailVerificationCode;
        createdUser.emailVerificationExpires = doc.emailVerificationExpires;
        createdUser.emailVerificationAttempts = doc.emailVerificationAttempts;
        return createdUser;
      });

      const signupRes = await runHandler(authController.signup, {
        body: { name: 'Bob Builder', email: 'Bob@Example.com ', password: 'password123' },
      });

      assert.equal(signupRes.statusCode, 201);
      assert.equal(signupRes.body.success, true);
      assert.equal(signupRes.body.requiresVerification, true);
      assert.equal(signupRes.body.email, 'bob@example.com');
      assert.equal(signupRes.body.token, undefined);
      assert.equal(signupRes.cookies.token, undefined);
      assert.equal(createdPayload.email, 'bob@example.com');
      assert.equal(createdPayload.isEmailVerified, false);
      assert.ok(sentOtpMatch && sentOtpMatch[1].length === 6);
      assert.equal(signupRes.res.locals.activityNote, 'Signup OTP sent; awaiting email verification');

      // Login before OTP verification is blocked with requiresVerification
      createdUser.comparePassword = async () => true;
      stubs.stub(User, 'findOne', () => makeQuery(createdUser));
      const blockedLoginRes = await runHandler(authController.login, {
        body: { email: 'bob@example.com', password: 'password123' },
      });
      assert.equal(blockedLoginRes.statusCode, 403);
      assert.equal(blockedLoginRes.body.requiresVerification, true);

      // Wrong OTP increments attempts and returns 400
      const wrongOtpRes = await runHandler(authController.verifySignupOtp, {
        body: { email: 'bob@example.com', code: '000000' === sentOtpMatch[1] ? '999999' : '000000' },
      });
      assert.equal(wrongOtpRes.statusCode, 400);
      assert.equal(createdUser.emailVerificationAttempts, 1);

      // Valid OTP verifies account and issues signed httpOnly JWT
      const verifyRes = await runHandler(authController.verifySignupOtp, {
        body: { email: 'bob@example.com', code: sentOtpMatch[1] },
      });
      assert.equal(verifyRes.statusCode, 200);
      assert.equal(verifyRes.body.success, true);
      assert.equal(createdUser.isEmailVerified, true);
      assert.equal(createdUser.emailVerificationCode, undefined);
      assert.ok(verifyRes.body.token);
      const decoded = jwt.verify(verifyRes.body.token, JWT_SECRET);
      assert.equal(decoded.id, 'u-new-1');
      assert.equal(verifyRes.cookies.token.options.httpOnly, true);
      assert.equal(verifyRes.res.locals.activityNote, 'Email verified and account registered');
      assert.ok(savedCount >= 2);
      assert.ok(sentSubjects.some((s) => /Welcome to Karyoflow/i.test(s)));
    } finally {
      global.fetch = prevFetch;
      if (prevKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevKey;
      if (prevFrom === undefined) delete process.env.RESEND_FROM;
      else process.env.RESEND_FROM = prevFrom;
    }

    const prevDomain = process.env.COOKIE_DOMAIN;
    const prevSameSite = process.env.COOKIE_SAMESITE;
    process.env.COOKIE_DOMAIN = '.example.com';
    process.env.COOKIE_SAMESITE = 'lax';
    try {
      const opts = authController.buildAuthCookieOptions({ headers: { 'x-forwarded-proto': 'https' } });
      assert.equal(opts.domain, '.example.com');
      assert.equal(opts.sameSite, 'lax');
      assert.equal(opts.secure, true);
      assert.equal(opts.httpOnly, true);
    } finally {
      if (prevDomain === undefined) delete process.env.COOKIE_DOMAIN;
      else process.env.COOKIE_DOMAIN = prevDomain;
      if (prevSameSite === undefined) delete process.env.COOKIE_SAMESITE;
      else process.env.COOKIE_SAMESITE = prevSameSite;
    }
  });

  it('login tracks failed password attempts, triggers 5m lock on 5th failure, and rejects locked accounts with 429', async () => {
    let savedCount = 0;
    const userDoc = {
      _id: 'u-lock-1',
      name: 'Carol',
      email: 'carol@example.com',
      isDeleted: false,
      isActive: true,
      failedLoginAttempts: 3,
      lastFailedLoginAt: new Date(),
      lockUntil: null,
      async comparePassword(pw) {
        return pw === 'CorrectPass!1';
      },
      async save() {
        savedCount += 1;
      },
      toPublicJSON() {
        return { _id: this._id, name: this.name, email: this.email };
      },
    };

    stubs.stub(User, 'findOne', () => makeQuery(userDoc));
    stubs.stub(User, 'countDocuments', async () => 1);

    // 4th failed attempt -> 401
    const attempt4 = await runHandler(authController.login, {
      body: { email: 'carol@example.com', password: 'wrong' },
    });
    assert.equal(attempt4.statusCode, 401);
    assert.equal(userDoc.failedLoginAttempts, 4);
    assert.equal(userDoc.lockUntil, null);

    // 5th failed attempt -> locks for 5 minutes with 429
    const attempt5 = await runHandler(authController.login, {
      body: { email: 'carol@example.com', password: 'wrong' },
    });
    assert.equal(attempt5.statusCode, 429);
    assert.equal(userDoc.failedLoginAttempts, 5);
    assert.ok(userDoc.lockUntil instanceof Date);
    assert.match(attempt5.body.message, /locked for 5 minutes/i);

    // Immediate retry even with correct password is blocked while lockUntil is active
    const blocked = await runHandler(authController.login, {
      body: { email: 'carol@example.com', password: 'CorrectPass!1' },
    });
    assert.equal(blocked.statusCode, 429);
    assert.match(blocked.body.message, /Too many failed login attempts/i);

    // Expired lock + valid password clears lockout counters
    userDoc.lockUntil = new Date(Date.now() - 1000);
    const unlocked = await runHandler(authController.login, {
      body: { email: 'carol@example.com', password: 'CorrectPass!1' },
    });
    assert.equal(unlocked.statusCode, 200);
    assert.equal(unlocked.body.message, 'Logged in successfully');
    assert.equal(userDoc.failedLoginAttempts, 0);
    assert.equal(userDoc.lockUntil, null);
    assert.ok(savedCount >= 3);
  });

  it('resolveIpPair & clockIn/clockOut isolate spoofed client IP from authoritative server IP', async () => {
    assert.equal(sanitizeIp('::ffff:103.211.17.206'), '103.211.17.206');
    assert.equal(sanitizeIp('::1'), '127.0.0.1');
    assert.equal(sanitizeIp('not-an-ip'), null);

    const pair = resolveIpPair({
      ip: '::ffff:49.36.10.22',
      body: { ip: '1.2.3.4' },
      headers: { 'x-client-ip': '8.8.8.8' },
    });
    assert.equal(pair.serverIp, '49.36.10.22');
    assert.equal(pair.clientReportedIp, '1.2.3.4');

    const userDoc = {
      _id: 'u-att-1',
      name: 'Harsha',
      email: 'harsha@example.com',
      isClockedIn: false,
      lastClockIn: null,
      lastClockInIp: null,
      lastClockInReportedIp: null,
      lastClockOut: null,
      lastClockOutIp: null,
      lastClockOutReportedIp: null,
      async save() {},
      toPublicJSON() {
        return { _id: this._id, isClockedIn: this.isClockedIn, lastClockInIp: this.lastClockInIp };
      },
    };

    let createdAttendance = null;
    stubs.stub(User, 'findById', async () => userDoc);
    stubs.stub(WorkspaceSetting, 'findOne', () => makeQuery(null));
    stubs.stub(AttendanceLog, 'create', async (doc) => {
      createdAttendance = doc;
      return doc;
    });

    const inRes = await runHandler(authController.clockIn, {
      user: { _id: 'u-att-1' },
      ip: '::ffff:103.211.17.206',
      body: { ip: '9.9.9.9' },
    });
    assert.equal(inRes.statusCode, 200);
    assert.equal(inRes.body.ip, '103.211.17.206');
    assert.equal(inRes.body.reportedIp, '9.9.9.9');
    assert.equal(userDoc.lastClockInIp, '103.211.17.206');
    assert.equal(userDoc.lastClockInReportedIp, '9.9.9.9');

    // Move clock-in 15 minutes into the past
    userDoc.lastClockIn = new Date(Date.now() - 15 * 60 * 1000);
    const outRes = await runHandler(authController.clockOut, {
      user: { _id: 'u-att-1' },
      ip: '2409:40e3:406e:72:3de2:f66d:b34a:e65',
      body: { ip: '10.0.0.1' },
    });
    assert.equal(outRes.statusCode, 200);
    assert.equal(createdAttendance.clockInIp, '103.211.17.206');
    assert.equal(createdAttendance.clockInReportedIp, '9.9.9.9');
    assert.equal(createdAttendance.clockOutIp, '2409:40e3:406e:72:3de2:f66d:b34a:e65');
    assert.equal(createdAttendance.clockOutReportedIp, '10.0.0.1');
    assert.equal(createdAttendance.durationMinutes, 15);
  });

  it('apiActivityLogger records failed auth attempts and redacts sensitive query parameters', async () => {
    const logged = [];
    stubs.stub(ApiActivityLog, 'create', async (doc) => {
      logged.push(doc);
      return doc;
    });

    await runHandler(
      [
        apiActivityLogger,
        (req, res) => res.status(401).json({ success: false, message: 'Invalid email or password' }),
      ],
      {
        method: 'POST',
        originalUrl: '/api/auth/login?token=secret123&code=999999&ref=web',
        query: { token: 'secret123', code: '999999', ref: 'web' },
        ip: '::ffff:203.0.113.8',
        body: { email: 'Attacker@Example.com', password: 'SuperSecretPassword!' },
        headers: { 'user-agent': 'node-test' },
      }
    );

    assert.equal(logged.length, 1);
    assert.equal(logged[0].category, 'AUTH');
    assert.equal(logged[0].actionLabel, 'User Login');
    assert.equal(logged[0].statusCode, 401);
    assert.equal(logged[0].ip, '203.0.113.8');
    assert.equal(logged[0].serverIp, '203.0.113.8');
    assert.equal(logged[0].userEmail, 'attacker@example.com');
    assert.equal(logged[0].outcomeMessage, 'Invalid email or password');
    assert.ok(logged[0].path.includes('token=%5Bredacted%5D'));
    assert.ok(logged[0].path.includes('code=%5Bredacted%5D'));
    assert.ok(!logged[0].path.includes('secret123'));
    assert.deepEqual(logged[0].requestPayload, {
      query: { token: '[redacted]', code: '[redacted]', ref: 'web' },
      body: { email: 'Attacker@Example.com', password: '[redacted]' },
    });
    assert.deepEqual(logged[0].responsePayload, {
      success: false,
      message: 'Invalid email or password',
    });
  });

  it('serializePublicUser & cleanResponseMiddleware omit allowedPages/null/boilerplate fields cleanly', async () => {
    const adminPayload = serializePublicUser({
      _id: 'sa-1',
      name: 'Super Admin',
      email: 'superadmin@example.com',
      avatar: null,
      isClockedIn: false,
      lastClockIn: null,
      lastClockOutIp: null,
      projectAddPrivacy: 'anyone',
      isSuperAdmin: true,
      accessScope: 'all',
      allowedPages: ['dashboard', 'projects'],
      pageAccessOverride: false,
      isActive: true,
      createdAt: new Date('2026-12-03T10:11:52.600Z'),
    });

    assert.equal(adminPayload.isSuperAdmin, true);
    assert.equal('allowedPages' in adminPayload, false);
    assert.equal('accessScope' in adminPayload, false);
    assert.equal('pageAccessOverride' in adminPayload, false);
    assert.equal('avatar' in adminPayload, false);
    assert.equal('lastClockIn' in adminPayload, false);

    const standardUserPayload = serializePublicUser({
      _id: 'u-std',
      name: 'Standard User',
      email: 'std@example.com',
      isSuperAdmin: false,
      accessScope: 'all',
      allowedPages: ['dashboard', 'projects'],
      pageAccessOverride: false,
      isActive: true,
    });
    assert.equal(standardUserPayload.accessScope, 'all');
    assert.equal('allowedPages' in standardUserPayload, false);

    const customUserPayload = serializePublicUser({
      _id: 'u-custom',
      name: 'Custom User',
      email: 'custom@example.com',
      isSuperAdmin: false,
      accessScope: 'custom',
      allowedPages: ['projects', 'tasks'],
      pageAccessOverride: true,
      isActive: true,
    });
    assert.equal(customUserPayload.accessScope, 'custom');
    assert.deepEqual(customUserPayload.allowedPages, ['projects', 'tasks']);
    assert.equal(customUserPayload.pageAccessOverride, true);

    const cleanedResponse = cleanApiPayload({
      success: true,
      __v: 0,
      isDeleted: false,
      nullableField: null,
      count: 0,
      items: [{ _id: '1', __v: 0, isDeleted: false, dueDate: null, title: 'Keep zero count' }],
    });
    assert.deepEqual(cleanedResponse, {
      success: true,
      count: 0,
      items: [{ _id: '1', title: 'Keep zero count' }],
    });

    const partialPopulatedRef = {
      toJSON() {
        return { _id: 'u-pop', name: 'Ref User', email: 'ref@example.com', avatar: null };
      },
      toPublicJSON() {
        throw new Error('Should not inflate partial populated user via toPublicJSON');
      },
    };
    const cleanedPopulated = cleanApiPayload({ createdBy: partialPopulatedRef });
    assert.deepEqual(cleanedPopulated, {
      createdBy: { _id: 'u-pop', name: 'Ref User', email: 'ref@example.com' },
    });

    const logged = [];
    stubs.stub(ApiActivityLog, 'create', async (doc) => {
      logged.push(doc);
      return doc;
    });

    const { body } = await runHandler(
      [
        apiActivityLogger,
        cleanResponseMiddleware,
        (_req, res) =>
          res.status(200).json({
            success: true,
            user: {
              _id: 'sa-1',
              name: 'Admin',
              email: 'superadmin@example.com',
              avatar: null,
              isSuperAdmin: true,
              accessScope: 'all',
              allowedPages: ['dashboard'],
              pageAccessOverride: false,
            },
          }),
      ],
      { method: 'GET', originalUrl: '/api/auth/me', headers: {} }
    );

    assert.equal(body.message, 'Fetched successfully');
    assert.equal('allowedPages' in body.user, false);
    assert.equal('avatar' in body.user, false);
    assert.equal(logged[0].responsePayload.message, 'Fetched successfully');
    assert.equal('allowedPages' in logged[0].responsePayload.user, false);
  });

  it('sendPasswordResetEmail throws clear configuration error when no email provider is configured', async () => {
    const { sendPasswordResetEmail } = require('../src/utils/email');
    const prevEnv = {
      RESEND_API_KEY: process.env.RESEND_API_KEY,
      BREVO_API_KEY: process.env.BREVO_API_KEY,
      SMTP_HOST: process.env.SMTP_HOST,
      SMTP_USER: process.env.SMTP_USER,
      SMTP_PASS: process.env.SMTP_PASS,
    };
    delete process.env.RESEND_API_KEY;
    delete process.env.BREVO_API_KEY;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;

    try {
      await assert.rejects(
        () => sendPasswordResetEmail({ to: 'user@example.com', name: 'User', code: '123456' }),
        /Email service is not configured on the server/
      );
    } finally {
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  it('login honors DB isSuperAdmin directly without relying on env vars and signup defaults to regular user', async () => {
    const loginDoc = {
      _id: 'sa-db-1',
      name: 'DB Admin',
      email: 'dbadmin@example.com',
      isSuperAdmin: true,
      isDeleted: false,
      isActive: true,
      async comparePassword() {
        return true;
      },
      async save() {},
      toPublicJSON() {
        return { _id: this._id, email: this.email, isSuperAdmin: true };
      },
    };
    stubs.stub(User, 'findOne', () => makeQuery(loginDoc));
    const loginRes = await runHandler(authController.login, {
      body: { email: 'dbadmin@example.com', password: 'StrongPassword!1' },
    });
    assert.equal(loginRes.statusCode, 200);
    assert.equal(loginRes.body.user.isSuperAdmin, true);

    const prevFetch = global.fetch;
    const prevKey = process.env.RESEND_API_KEY;
    const prevFrom = process.env.RESEND_FROM;
    process.env.RESEND_API_KEY = 're_test_key';
    process.env.RESEND_FROM = 'Karyoflow Security <no-reply@karyoflow.com>';
    global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ id: 'resend-reg-1' }) });

    try {
      let createdSignupPayload = null;
      stubs.stub(User, 'findOne', () => makeQuery(null));
      stubs.stub(User, 'create', async (doc) => {
        createdSignupPayload = doc;
        return {
          _id: 'u-reg-1',
          ...doc,
          isSuperAdmin: false,
          toPublicJSON() {
            return { _id: this._id, name: this.name, email: this.email };
          },
        };
      });
      const signupRes = await runHandler(authController.signup, {
        body: { name: 'Normal User', email: 'normal@example.com', password: 'password123' },
      });
      assert.equal(signupRes.statusCode, 201);
      assert.equal(signupRes.body.requiresVerification, true);
      assert.equal(createdSignupPayload.isSuperAdmin, undefined);
      assert.equal(createdSignupPayload.isEmailVerified, false);
      assert.equal(signupRes.body.user.isSuperAdmin, undefined);
    } finally {
      global.fetch = prevFetch;
      if (prevKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevKey;
      if (prevFrom === undefined) delete process.env.RESEND_FROM;
      else process.env.RESEND_FROM = prevFrom;
    }
  });

  it('classifyApiActivity categorizes CRUD/Auth endpoints and getApiActivity filters & enriches legacy logs', async () => {
    const { classifyApiActivity } = require('../src/utils/activityClassifier');
    const adminController = require('../src/controllers/admin.controller');

    assert.deepEqual(classifyApiActivity('POST', '/api/projects/p1/tasks'), {
      category: 'CREATE',
      actionLabel: 'Task Created',
    });
    assert.deepEqual(classifyApiActivity('POST', '/api/projects/p1/tasks/t1/comments'), {
      category: 'CREATE',
      actionLabel: 'Comment Added',
    });
    assert.deepEqual(classifyApiActivity('PATCH', '/api/projects/p1/tasks/t1'), {
      category: 'UPDATE',
      actionLabel: 'Task Updated',
    });
    assert.deepEqual(classifyApiActivity('DELETE', '/api/projects/p1/tasks/t1'), {
      category: 'DELETE',
      actionLabel: 'Task Deleted',
    });
    assert.deepEqual(classifyApiActivity('GET', '/api/projects/my-tasks'), {
      category: 'READ',
      actionLabel: 'My Tasks Viewed',
    });
    assert.deepEqual(classifyApiActivity('POST', '/api/auth/login'), {
      category: 'AUTH',
      actionLabel: 'User Login',
    });

    let capturedFilter = null;
    stubs.stub(ApiActivityLog, 'countDocuments', async (filter) => {
      if (!capturedFilter) capturedFilter = filter;
      return 1;
    });
    stubs.stub(ApiActivityLog, 'find', () =>
      makeQuery([
        {
          _id: 'log-legacy-1',
          method: 'POST',
          path: '/api/projects/p1/tasks',
          statusCode: 201,
        },
      ])
    );
    stubs.stub(ApiActivityLog, 'aggregate', async () => [{ count: 0 }]);

    const { statusCode, body } = await runHandler(adminController.getApiActivity, {
      query: { category: 'CREATE', page: '1', limit: '20' },
    });

    assert.equal(statusCode, 200);
    assert.equal(body.success, true);
    assert.ok(capturedFilter && Array.isArray(capturedFilter.$or));
    assert.ok(capturedFilter.$or.some((clause) => clause.category === 'CREATE'));
    assert.equal(body.logs.length, 1);
    assert.equal(body.logs[0].category, 'CREATE');
    assert.equal(body.logs[0].actionLabel, 'Task Created');
  });

  it('updateMe persists app preferences and createNotification honors emailNotifs', async () => {
    const badRes = await runHandler(authController.updateMe, {
      user: { _id: 'u-pref-1' },
      body: { preferences: { darkMode: 'yes' } },
    });
    assert.equal(badRes.statusCode, 400);
    assert.match(badRes.body.message, /must be a boolean/i);

    let capturedUpdate = null;
    stubs.stub(User, 'findByIdAndUpdate', (id, updates) => {
      capturedUpdate = updates;
      return makeQuery({
        toPublicJSON: () => serializePublicUser({
          _id: id,
          name: 'User',
          email: 'user@example.com',
          preferences: { emailNotifs: false, pushNotifs: true, darkMode: true },
        }),
      });
    });

    const okRes = await runHandler(authController.updateMe, {
      user: { _id: 'u-pref-1' },
      body: { preferences: { emailNotifs: false, pushNotifs: true, darkMode: true }, timezone: 'Asia/Kolkata' },
    });
    assert.equal(okRes.statusCode, 200);
    assert.equal(capturedUpdate['preferences.emailNotifs'], false);
    assert.equal(capturedUpdate['preferences.pushNotifs'], true);
    assert.equal(capturedUpdate['preferences.darkMode'], true);
    assert.equal(capturedUpdate.timezone, 'Asia/Kolkata');
    assert.deepEqual(okRes.body.user.preferences, {
      emailNotifs: false,
      pushNotifs: true,
      darkMode: true,
    });

    const Notification = require('../src/models/Notification');
    const notificationController = require('../src/controllers/notification.controller');
    const prevFetch = global.fetch;
    const prevKey = process.env.RESEND_API_KEY;
    const prevFrom = process.env.RESEND_FROM;
    process.env.RESEND_API_KEY = 're_test_key';
    process.env.RESEND_FROM = 'Karyoflow Security <no-reply@karyoflow.com>';

    const emailedPayloads = [];
    global.fetch = async (url, options) => {
      const payload = JSON.parse(options.body);
      emailedPayloads.push(payload);
      return { ok: true, status: 200, json: async () => ({ id: 'notif-email-1' }) };
    };

    try {
      const Project = require('../src/models/Project');
      const Task = require('../src/models/Task');
      stubs.stub(Notification, 'create', async (doc) => doc);

      stubs.stub(User, 'findById', () =>
        makeQuery({
          name: 'Muted User',
          email: 'muted@example.com',
          preferences: { emailNotifs: false },
        })
      );
      await notificationController.createNotification({
        recipient: 'u-muted',
        sender: 'u-other',
        type: 'assignment',
        text: 'assigned you to "ui design"',
      });
      assert.equal(emailedPayloads.length, 0);

      stubs.stub(User, 'findById', (id) =>
        makeQuery(
          id === 'u-sender'
            ? { name: 'Priya Sharma', email: 'priya@example.com' }
            : { name: 'Kumar Devashish', email: 'active@example.com', preferences: { emailNotifs: true } }
        )
      );
      stubs.stub(Project, 'findById', () => makeQuery({ name: 'Website Redesign' }));
      stubs.stub(Task, 'findById', () =>
        makeQuery({ title: 'ui design', priority: 'high', status: 'todo' })
      );

      await notificationController.createNotification({
        recipient: 'u-active',
        sender: 'u-sender',
        type: 'assignment',
        project: 'p-website',
        task: 't-ui-design',
        text: 'assigned you to "ui design"',
      });
      await new Promise((r) => setTimeout(r, 15));
      assert.equal(emailedPayloads.length, 1);
      assert.equal(emailedPayloads[0].to[0], 'active@example.com');
      assert.match(emailedPayloads[0].subject, /Priya Sharma assigned you to "ui design"/);
      assert.match(emailedPayloads[0].subject, /Website Redesign/);
      assert.match(emailedPayloads[0].html, /Priya Sharma/);
      assert.match(emailedPayloads[0].html, /Assigned by/);
      assert.match(emailedPayloads[0].html, /Website Redesign/);
      assert.match(emailedPayloads[0].html, /ui design/);
      assert.match(emailedPayloads[0].text, /Assigned by: Priya Sharma/);
      assert.match(emailedPayloads[0].text, /Project: Website Redesign/);
      assert.match(emailedPayloads[0].text, /Task: ui design/);

      await notificationController.createNotification({
        recipient: 'u-active',
        sender: 'u-sender',
        type: 'system',
        text: 'scheduled meeting "Quick Sync" for 12 Dec 2026, 01:40 pm IST',
        meetingTitle: 'Quick Sync',
        meetingStartTime: new Date('2026-12-12T08:10:00.000Z'),
        meetingEndTime: new Date('2026-12-12T08:55:00.000Z'),
        meetingLink: 'https://karyoflow.com/room/quick-sync',
      });
      await new Promise((r) => setTimeout(r, 15));
      assert.equal(emailedPayloads.length, 2);
      assert.match(emailedPayloads[1].html, /MEETING/);
      assert.match(emailedPayloads[1].html, /01:40 pm IST/);
      assert.match(emailedPayloads[1].html, /01:40 pm – 02:25 pm IST/);
      assert.match(emailedPayloads[1].text, /When: 12 Dec 2026, 01:40 pm – 02:25 pm IST/);
      assert.match(emailedPayloads[1].text, /https:\/\/karyoflow\.com\/room\/quick-sync/);
      assert.doesNotMatch(emailedPayloads[1].text, /8:10/);
    } finally {
      global.fetch = prevFetch;
      if (prevKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevKey;
      if (prevFrom === undefined) delete process.env.RESEND_FROM;
      else process.env.RESEND_FROM = prevFrom;
    }
  });
});
