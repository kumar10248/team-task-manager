const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const Notification = require('../src/models/Notification');
const ProjectMember = require('../src/models/ProjectMember');
const Project = require('../src/models/Project');
const ProjectInvitation = require('../src/models/ProjectInvitation');
const ApiActivityLog = require('../src/models/ApiActivityLog');
const User = require('../src/models/User');

const notificationController = require('../src/controllers/notification.controller');
const adminController = require('../src/controllers/admin.controller');

function mockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

function makeChain(items, tracker) {
  const chain = {
    populate() {
      return this;
    },
    sort() {
      return this;
    },
    skip(val) {
      tracker.skip = val;
      return this;
    },
    limit(val) {
      tracker.limit = val;
      return this;
    },
    select() {
      return this;
    },
    lean: async () => items,
  };
  return chain;
}

describe('Paginated User & Admin Activity Notifications', () => {
  const orig = {
    NotifFind: Notification.find,
    NotifCount: Notification.countDocuments,
    PMFind: ProjectMember.find,
    ProjFind: Project.find,
    InvFind: ProjectInvitation.find,
    ActivityFind: ApiActivityLog.find,
    ActivityCount: ApiActivityLog.countDocuments,
    UserUpdateOne: User.updateOne,
  };

  afterEach(() => {
    Notification.find = orig.NotifFind;
    Notification.countDocuments = orig.NotifCount;
    ProjectMember.find = orig.PMFind;
    Project.find = orig.ProjFind;
    ProjectInvitation.find = orig.InvFind;
    ApiActivityLog.find = orig.ActivityFind;
    ApiActivityLog.countDocuments = orig.ActivityCount;
    User.updateOne = orig.UserUpdateOne;
  });

  it('getNotifications returns 20-item chunks with skip/limit, unreadCount, and accurate hasMore flag', async () => {
    const tracker = { skip: 0, limit: 0 };
    const chunkItems = Array.from({ length: 20 }, (_, i) => ({
      _id: `notif-${i + 21}`,
      type: 'comment',
      text: `Comment #${i + 21}`,
      isRead: i % 2 === 0,
      createdAt: new Date(Date.now() - i * 1000).toISOString(),
    }));

    Notification.find = () => makeChain(chunkItems, tracker);
    let countCall = 0;
    Notification.countDocuments = async (query) => {
      countCall += 1;
      return query.isRead === false ? 14 : 45;
    };
    ProjectMember.find = () => makeChain([], {});
    Project.find = () => makeChain([], {});
    ProjectInvitation.find = () => makeChain([], {});

    const req = { user: { _id: 'u-1', focusUntil: null }, query: { page: '2', limit: '20' } };
    const res = mockRes();
    await notificationController.getNotifications(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(tracker.skip, 20);
    assert.equal(tracker.limit, 20);
    assert.equal(countCall, 2);
    assert.equal(res.body.notifications.length, 20);
    assert.equal(res.body.totalCount, 45);
    assert.equal(res.body.unreadCount, 14);
    assert.equal(res.body.page, 2);
    assert.equal(res.body.limit, 20);
    assert.equal(res.body.hasMore, true);
  });

  it('getAdminNotifications fetches 20-item chunks including AUTH and CRUD events with filter and read state', async () => {
    const tracker = { skip: 0, limit: 0 };
    const capturedQueries = [];
    const readAt = new Date('2026-12-11T09:00:00.000Z');

    const logs = [
      {
        _id: 'log-1',
        user: { _id: 'u-2', name: 'Alice', email: 'alice@karyoflow.com' },
        method: 'POST',
        category: 'AUTH',
        actionLabel: 'User Login',
        path: '/api/auth/login',
        statusCode: 200,
        serverIp: '1.2.3.4',
        createdAt: new Date('2026-12-11T09:30:00.000Z'),
      },
      {
        _id: 'log-2',
        user: { _id: 'u-3', name: 'Bob', email: 'bob@karyoflow.com' },
        method: 'POST',
        category: 'CREATE',
        actionLabel: 'Task Created',
        path: '/api/projects/p1/tasks',
        statusCode: 201,
        ip: '5.6.7.8',
        createdAt: new Date('2026-12-11T08:30:00.000Z'),
      },
    ];

    ApiActivityLog.find = (filter) => {
      capturedQueries.push(filter);
      return makeChain(logs, tracker);
    };
    ApiActivityLog.countDocuments = async (filter) => {
      return filter.createdAt ? 1 : 25;
    };

    const req = {
      user: { _id: 'admin-1', isSuperAdmin: true, adminNotificationsReadAt: readAt },
      query: { page: '1', limit: '20', filter: 'auth' },
    };
    const res = mockRes();
    await adminController.getAdminNotifications(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(tracker.skip, 0);
    assert.equal(tracker.limit, 20);
    assert.equal(res.body.totalCount, 25);
    assert.equal(res.body.unreadCount, 1);
    assert.equal(res.body.hasMore, true);
    assert.equal(res.body.notifications[0].category, 'AUTH');
    assert.equal(res.body.notifications[0].isRead, false);
    assert.equal(res.body.notifications[1].isRead, true);
    assert.ok(capturedQueries[0].$or.some((c) => c.category === 'AUTH'));
  });

  it('markAdminNotificationsRead persists adminNotificationsReadAt timestamp', async () => {
    let updatedArgs = null;
    User.updateOne = async (filter, update) => {
      updatedArgs = { filter, update };
      return { modifiedCount: 1 };
    };

    const req = { user: { _id: 'admin-1' } };
    const res = mockRes();
    await adminController.markAdminNotificationsRead(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.unreadCount, 0);
    assert.equal(updatedArgs.filter._id, 'admin-1');
    assert.ok(updatedArgs.update.$set.adminNotificationsReadAt instanceof Date);
  });
});
