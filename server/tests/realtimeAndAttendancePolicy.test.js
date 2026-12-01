const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

const User = require('../src/models/User');
const ProjectMember = require('../src/models/ProjectMember');
const AttendanceLog = require('../src/models/AttendanceLog');
const WorkspaceSetting = require('../src/models/WorkspaceSetting');
const dashboardController = require('../src/controllers/dashboard.controller');
const authController = require('../src/controllers/auth.controller');
const {
  isValidIpOrCidr,
  normalizeIpRule,
  isIpInCidr,
  evaluateIpPolicy,
} = require('../src/utils/ip');
const realtime = require('../src/utils/realtime');
const { runHandler, createStubRegistry, makeQuery } = require('./helpers/httpMock');

const stubs = createStubRegistry();

afterEach(() => {
  stubs.restoreAll();
});

describe('Office IP / CIDR Policy Matcher, Attendance Pagination & SSE Hub', () => {
  it('validates and normalizes IPv4 and IPv6 addresses and CIDR ranges', () => {
    assert.equal(normalizeIpRule('  ::ffff:103.211.17.206  '), '103.211.17.206');
    assert.equal(normalizeIpRule('192.168.1.0/24'), '192.168.1.0/24');
    assert.equal(normalizeIpRule('2409:40e3::/32'), '2409:40e3::/32');
    assert.equal(isValidIpOrCidr('10.0.0.0/8'), true);
    assert.equal(isValidIpOrCidr('192.168.1.0/33'), false);
    assert.equal(isValidIpOrCidr('2001:db8::/129'), false);
    assert.equal(isValidIpOrCidr('not-an-ip/24'), false);
  });

  it('evaluates IPv4, IPv4-mapped IPv6, and IPv6 CIDR rules accurately', () => {
    assert.equal(isIpInCidr('192.168.1.42', '192.168.1.0/24'), true);
    assert.equal(isIpInCidr('::ffff:192.168.1.42', '192.168.1.0/24'), true);
    assert.equal(isIpInCidr('192.168.2.42', '192.168.1.0/24'), false);
    assert.equal(isIpInCidr('2409:40e3:406e:72:3de2:f66d:b34a:e65', '2409:40e3::/32'), true);
    assert.equal(isIpInCidr('2401:4900:1234::1', '2409:40e3::/32'), false);

    assert.deepEqual(evaluateIpPolicy('103.211.17.206', []), {
      hasRules: false,
      allowed: null,
      matchedRule: null,
    });

    const match = evaluateIpPolicy('103.211.17.206', ['192.168.1.0/24', '103.211.17.0/24']);
    assert.deepEqual(match, {
      hasRules: true,
      allowed: true,
      matchedRule: '103.211.17.0/24',
    });
  });

  it('getAttendanceLogs supports date-range filters, server pagination, and policy tagging', async () => {
    let capturedFilter = null;
    stubs.stub(ProjectMember, 'find', () => makeQuery([{ project: 'proj-1', user: 'u-1', role: 'admin' }]));
    stubs.stub(ProjectMember, 'findOne', () => makeQuery({ _id: 'pm-1', role: 'admin' }));
    stubs.stub(User, 'find', (query) => {
      if (query && query.isClockedIn) return makeQuery([]);
      return makeQuery([
        { _id: 'u-1', name: 'Alice', email: 'alice@example.com', isClockedIn: true, lastClockInIp: '192.168.1.15' },
      ]);
    });
    stubs.stub(AttendanceLog, 'find', (filter) => {
      capturedFilter = filter;
      return makeQuery([
        {
          _id: 'log-1',
          user: { _id: 'u-1', name: 'Alice', email: 'alice@example.com' },
          clockIn: new Date('2026-12-01T09:00:00Z'),
          clockOut: new Date('2026-12-01T17:00:00Z'),
          durationMinutes: 480,
          clockInIp: '192.168.1.15',
          clockOutIp: '8.8.8.8',
        },
      ]);
    });
    stubs.stub(AttendanceLog, 'countDocuments', async () => 27);
    stubs.stub(AttendanceLog, 'aggregate', async () => [{ totalMinutes: 480, todayMinutes: 480 }]);
    stubs.stub(WorkspaceSetting, 'findOne', () =>
      makeQuery({
        key: 'global',
        allowedOfficeIps: ['192.168.1.0/24'],
        strictEnforcement: false,
      })
    );

    const { statusCode, body } = await runHandler(dashboardController.getAttendanceLogs, {
      user: { _id: 'u-1', isSuperAdmin: false },
      query: {
        startDate: '2026-12-01',
        endDate: '2026-12-02',
        page: '2',
        limit: '10',
      },
    });

    assert.equal(statusCode, 200);
    assert.ok(capturedFilter.clockIn.$gte instanceof Date);
    assert.ok(capturedFilter.clockIn.$lte instanceof Date);
    assert.deepEqual(body.pagination, { page: 2, limit: 10, total: 27, totalPages: 3 });
    assert.equal(body.logs[0].clockInPolicyAllowed, true);
    assert.equal(body.logs[0].clockOutPolicyAllowed, false);
    assert.equal(body.teamAttendance[0].policyAllowed, true);
    assert.equal(body.policy.canManage, true);
  });

  it('updateAttendancePolicy checks authorization, rejects invalid CIDR, and saves normalized rules', async () => {
    stubs.stub(ProjectMember, 'findOne', () => makeQuery(null));
    const forbidden = await runHandler(dashboardController.updateAttendancePolicy, {
      user: { _id: 'u-member', isSuperAdmin: false },
      body: { allowedOfficeIps: ['192.168.1.0/24'] },
    });
    assert.equal(forbidden.statusCode, 403);

    stubs.stub(ProjectMember, 'findOne', () => makeQuery({ _id: 'pm-admin', role: 'admin' }));
    const invalid = await runHandler(dashboardController.updateAttendancePolicy, {
      user: { _id: 'u-admin', isSuperAdmin: false },
      body: { allowedOfficeIps: ['bad-subnet/99'] },
    });
    assert.equal(invalid.statusCode, 400);
    assert.match(invalid.body.message, /Invalid IP or CIDR/i);

    let persistedDoc = null;
    stubs.stub(WorkspaceSetting, 'findOneAndUpdate', (_f, update) => {
      persistedDoc = update;
      return makeQuery(update);
    });
    const valid = await runHandler(dashboardController.updateAttendancePolicy, {
      user: { _id: 'u-admin', isSuperAdmin: false },
      body: {
        allowedOfficeIps: ['::ffff:103.211.17.206', '192.168.1.0/24', '192.168.1.0/24'],
        strictEnforcement: true,
      },
    });
    assert.equal(valid.statusCode, 200);
    assert.deepEqual(persistedDoc.allowedOfficeIps, ['103.211.17.206', '192.168.1.0/24']);
    assert.equal(persistedDoc.strictEnforcement, true);
  });

  it('clockIn blocks outside-office IPs when strictEnforcement is active (unless Super Admin)', async () => {
    const userDoc = {
      _id: 'u-emp-1',
      name: 'Emp',
      email: 'emp@example.com',
      isClockedIn: false,
      isSuperAdmin: false,
      async save() {},
      toPublicJSON() {
        return { _id: this._id, isClockedIn: this.isClockedIn };
      },
    };
    stubs.stub(User, 'findById', async () => userDoc);
    stubs.stub(WorkspaceSetting, 'findOne', () =>
      makeQuery({
        key: 'global',
        allowedOfficeIps: ['192.168.10.0/24'],
        strictEnforcement: true,
      })
    );

    const blocked = await runHandler(authController.clockIn, {
      user: { _id: 'u-emp-1', isSuperAdmin: false },
      ip: '203.0.113.55',
    });
    assert.equal(blocked.statusCode, 403);
    assert.equal(blocked.body.outsideOfficePolicy, true);

    const allowed = await runHandler(authController.clockIn, {
      user: { _id: 'u-emp-1', isSuperAdmin: false },
      ip: '192.168.10.88',
    });
    assert.equal(allowed.statusCode, 200);
    assert.equal(allowed.body.policyAllowed, true);
  });

  it('SSE realtime hub delivers events to users/projects and cleans up closed connections', async () => {
    const req1 = new EventEmitter();
    const writes1 = [];
    const res1 = {
      writableEnded: false,
      setHeader() {},
      flushHeaders() {},
      write(chunk) {
        writes1.push(chunk);
      },
    };

    const req2 = new EventEmitter();
    const writes2 = [];
    const res2 = {
      writableEnded: false,
      setHeader() {},
      flushHeaders() {},
      write(chunk) {
        writes2.push(chunk);
      },
    };

    const baseCount = realtime.getConnectedClientCount();
    realtime.registerClient('user-a', req1, res1);
    realtime.registerClient('user-b', req2, res2);
    assert.equal(realtime.getConnectedClientCount(), baseCount + 2);
    assert.match(writes1[0], /event: connected/);

    stubs.stub(ProjectMember, 'find', () =>
      makeQuery([{ user: 'user-a' }, { user: 'user-b' }])
    );
    const sent = await realtime.emitToProject('proj-sse', 'task:updated', { taskId: 'task-9' });
    assert.equal(sent, 2);
    assert.ok(writes1.some((w) => w.includes('event: task:updated') && w.includes('task-9')));
    assert.ok(writes2.some((w) => w.includes('event: task:updated') && w.includes('proj-sse')));

    req1.emit('close');
    req2.emit('close');
    assert.equal(realtime.getConnectedClientCount(), baseCount);
  });
});
