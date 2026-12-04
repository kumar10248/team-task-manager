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
    assert.match(body.message, /previously deleted.*Super Admin/i);
  });

  it('signup creates user, sets activity note, and returns signed httpOnly JWT', async () => {
    const createdUser = {
      _id: 'u-new-1',
      name: 'Bob Builder',
      email: 'bob@example.com',
      isSuperAdmin: false,
      toPublicJSON() {
        return { _id: this._id, name: this.name, email: this.email, isSuperAdmin: this.isSuperAdmin };
      },
    };
    let capturedCreatePayload = null;

    stubs.stub(User, 'findOne', () => makeQuery(null));
    stubs.stub(User, 'create', async (doc) => {
      capturedCreatePayload = doc;
      return createdUser;
    });

    const { res, statusCode, body, cookies } = await runHandler(authController.signup, {
      body: { name: 'Bob Builder', email: 'bob@example.com', password: 'password123' },
    });

    assert.equal(statusCode, 201);
    assert.equal(body.success, true);
    assert.equal(body.message, 'Account registered successfully');
    assert.equal(capturedCreatePayload.email, 'bob@example.com');
    assert.ok(body.token);
    const decoded = jwt.verify(body.token, JWT_SECRET);
    assert.equal(decoded.id, 'u-new-1');
    assert.equal(cookies.token.options.httpOnly, true);
    assert.equal(res.locals.activityNote, 'Account registered successfully');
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

  it('upsertSuperAdminUser creates or updates DB user cleanly with 4 fields and login honors DB isSuperAdmin without env check', async () => {
    const { upsertSuperAdminUser, parseBooleanInput } = require('../scripts/createSuperAdmin');

    assert.equal(parseBooleanInput('true', false), true);
    assert.equal(parseBooleanInput('false', true), false);
    assert.equal(parseBooleanInput('', true), true);
    assert.throws(() => parseBooleanInput('maybe', true), /Invalid value for isSuperAdmin/);

    let createdDoc = null;
    const MockUser = {
      findOne: () => makeQuery(null),
      create: async (doc) => {
        createdDoc = { _id: 'sa-db-1', ...doc };
        return createdDoc;
      },
    };

    const createdRes = await upsertSuperAdminUser(
      {
        name: 'DB Super Admin',
        email: 'DBAdmin@Example.com',
        password: 'StrongPassword!1',
        isSuperAdmin: true,
      },
      MockUser
    );
    assert.equal(createdRes.action, 'created');
    assert.equal(createdRes.user.email, 'dbadmin@example.com');
    assert.equal(createdRes.user.isSuperAdmin, true);
    assert.equal(createdDoc.name, 'DB Super Admin');
    assert.equal(createdDoc.password, 'StrongPassword!1');

    let savedExisting = false;
    const existingDoc = {
      _id: 'sa-db-1',
      name: 'Old Name',
      email: 'dbadmin@example.com',
      password: 'hashed_old_password',
      isSuperAdmin: false,
      isActive: false,
      isDeleted: true,
      async save() {
        savedExisting = true;
        return this;
      },
    };
    const UpdateMockUser = {
      findOne: () => makeQuery(existingDoc),
    };

    const updatedRes = await upsertSuperAdminUser(
      {
        name: 'Promoted Admin',
        email: 'dbadmin@example.com',
        password: 'NewPassword!1',
        isSuperAdmin: true,
      },
      UpdateMockUser
    );
    assert.equal(updatedRes.action, 'updated');
    assert.equal(savedExisting, true);
    assert.equal(existingDoc.isSuperAdmin, true);
    assert.equal(existingDoc.isActive, true);
    assert.equal(existingDoc.isDeleted, false);

    // Login uses DB isSuperAdmin directly regardless of env
    const loginDoc = {
      _id: 'sa-db-1',
      name: 'Promoted Admin',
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
      body: { email: 'dbadmin@example.com', password: 'NewPassword!1' },
    });
    assert.equal(loginRes.statusCode, 200);
    assert.equal(loginRes.body.user.isSuperAdmin, true);
  });
});
