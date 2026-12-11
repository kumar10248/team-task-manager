const { describe, it, afterEach, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const Meeting = require('../src/models/Meeting');
const ProjectMember = require('../src/models/ProjectMember');
const Notification = require('../src/models/Notification');
const User = require('../src/models/User');
const subscriptionController = require('../src/controllers/subscription.controller');
const meetingController = require('../src/controllers/meeting.controller');
const { runHandler, createStubRegistry, makeQuery } = require('./helpers/httpMock');

const stubs = createStubRegistry();

/**
 * In-memory project membership table:
 *   p-1: alice, bob      p-2: carol, dave      (eve is in no project)
 */
const MEMBERSHIPS = [
  { project: 'p-1', user: 'alice', role: 'admin' },
  { project: 'p-1', user: 'bob', role: 'member' },
  { project: 'p-2', user: 'carol', role: 'admin' },
  { project: 'p-2', user: 'dave', role: 'member' },
];

function matches(m, filter) {
  return Object.entries(filter).every(([key, cond]) => {
    if (cond && typeof cond === 'object' && Array.isArray(cond.$in)) {
      return cond.$in.map(String).includes(String(m[key]));
    }
    return String(m[key]) === String(cond);
  });
}

function stubMemberships() {
  stubs.stub(ProjectMember, 'find', (filter) =>
    makeQuery(MEMBERSHIPS.filter((m) => matches(m, filter)).map((m) => ({ ...m, user: m.user })))
  );
  stubs.stub(ProjectMember, 'findOne', (filter) =>
    makeQuery(MEMBERSHIPS.find((m) => matches(m, filter)) || null)
  );
  stubs.stub(ProjectMember, 'exists', async (filter) => (MEMBERSHIPS.some((m) => matches(m, filter)) ? { _id: 'x' } : null));
}

const asUser = (id, extra = {}) => ({ _id: id, name: id, email: `${id}@example.com`, ...extra });

let notified;

beforeEach(() => {
  stubMemberships();
  notified = [];
  stubs.stub(Notification, 'create', async (doc) => {
    notified.push(String(doc.recipient));
    return doc;
  });
  // Guard: no code path may fall back to listing every user on the platform.
  stubs.stub(User, 'find', () => {
    throw new Error('User.find must not be called (no "all users" fallback)');
  });
});

afterEach(() => {
  stubs.restoreAll();
});

describe('Meeting visibility is limited to the host, invitees and project members', () => {
  it('list query no longer includes every workspace (project: null) meeting', async () => {
    let capturedFilter = null;
    stubs.stub(Meeting, 'find', (filter) => {
      capturedFilter = filter;
      return makeQuery([]);
    });

    const { statusCode } = await runHandler(meetingController.getMeetings, { user: asUser('eve'), query: {} });

    assert.equal(statusCode, 200);
    assert.ok(Array.isArray(capturedFilter.$or));
    assert.ok(
      !capturedFilter.$or.some((c) => Object.prototype.hasOwnProperty.call(c, 'project') && c.project === null),
      'filter must not match all project-less meetings'
    );
    assert.deepEqual(capturedFilter.$or[0], { createdBy: 'eve' });
    assert.deepEqual(capturedFilter.$or[1], { participants: 'eve' });
    assert.deepEqual(capturedFilter.$or[2], { project: { $in: [] } });
  });

  it('listing meetings of a project you are not a member of returns 403', async () => {
    stubs.stub(Meeting, 'find', () => {
      throw new Error('should not query meetings');
    });
    const { statusCode, body } = await runHandler(meetingController.getMeetings, {
      user: asUser('eve'),
      query: { projectId: 'p-1' },
    });
    assert.equal(statusCode, 403);
    assert.equal(body.success, false);
  });

  it('project members can list their project meetings', async () => {
    let capturedFilter = null;
    stubs.stub(Meeting, 'find', (filter) => {
      capturedFilter = filter;
      return makeQuery([]);
    });
    const { statusCode } = await runHandler(meetingController.getMeetings, {
      user: asUser('bob'),
      query: { projectId: 'p-1' },
    });
    assert.equal(statusCode, 200);
    assert.equal(capturedFilter.project, 'p-1');
  });

  it('a workspace meeting is not viewable by a non-invited user, even one with projects', async () => {
    const meeting = { _id: 'm-1', project: null, createdBy: 'alice', participants: ['alice', 'bob'] };
    stubs.stub(Meeting, 'findById', () => makeQuery(meeting));

    for (const outsider of ['carol', 'eve']) {
      const { statusCode } = await runHandler(meetingController.getMeeting, {
        user: asUser(outsider),
        params: { id: 'm-1' },
      });
      assert.equal(statusCode, 403, `${outsider} must not view the meeting`);
    }

    const { statusCode } = await runHandler(meetingController.getMeeting, {
      user: asUser('bob'),
      params: { id: 'm-1' },
    });
    assert.equal(statusCode, 200);
  });
});

describe('Creating meetings never invites or notifies users outside the host’s teams', () => {
  function stubCreate() {
    let created = null;
    stubs.stub(Meeting, 'create', async (doc) => {
      created = { _id: 'm-new', ...doc };
      return created;
    });
    stubs.stub(Meeting, 'findById', () => makeQuery(created));
    return () => created;
  }

  it('a host with no teammates gets a meeting with only themselves (no "all users" fallback)', async () => {
    const getCreated = stubCreate();
    const { statusCode } = await runHandler(meetingController.createMeeting, {
      user: asUser('eve'),
      body: { title: 'Quick Sync', startTime: '2026-12-05T10:00:00Z', endTime: '2026-12-05T10:30:00Z' },
    });
    assert.equal(statusCode, 201);
    assert.deepEqual(getCreated().participants.map(String), ['eve']);
    assert.deepEqual(notified, []);
  });

  it('a workspace meeting auto-includes only the host’s teammates', async () => {
    const getCreated = stubCreate();
    await runHandler(meetingController.createMeeting, {
      user: asUser('alice'),
      body: { title: 'Sync', startTime: '2026-12-05T10:00:00Z', endTime: '2026-12-05T10:30:00Z' },
    });
    assert.deepEqual(getCreated().participants.map(String).sort(), ['alice', 'bob']);
    assert.deepEqual(notified, ['bob']);
  });

  it('explicit participants outside the host’s teams are dropped', async () => {
    const getCreated = stubCreate();
    await runHandler(meetingController.createMeeting, {
      user: asUser('alice'),
      body: {
        title: 'Sync',
        participants: ['bob', 'carol', 'eve'],
        startTime: '2026-12-05T10:00:00Z',
        endTime: '2026-12-05T10:30:00Z',
      },
    });
    const participants = getCreated().participants.map(String);
    assert.ok(!participants.includes('carol'));
    assert.ok(!participants.includes('eve'));
    assert.ok(!notified.includes('carol') && !notified.includes('eve'));
  });

  it('cannot attach a meeting to a project you are not a member of', async () => {
    stubs.stub(Meeting, 'create', async () => {
      throw new Error('should not create');
    });
    const { statusCode } = await runHandler(meetingController.createMeeting, {
      user: asUser('eve'),
      body: { title: 'Sneaky', project: 'p-1', startTime: '2026-12-05T10:00:00Z', endTime: '2026-12-05T10:30:00Z' },
    });
    assert.equal(statusCode, 403);
    assert.deepEqual(notified, []);
  });

  it('project members can still create project meetings, inviting that project’s members', async () => {
    stubs.stub(subscriptionController, 'verifyProjectSubscription', async () => ({ hasActiveSubscription: true }));
    const getCreated = stubCreate();
    const { statusCode } = await runHandler(meetingController.createMeeting, {
      user: asUser('carol'),
      body: { title: 'Planning', project: 'p-2', startTime: '2026-12-05T10:00:00Z', endTime: '2026-12-05T10:30:00Z' },
    });
    assert.equal(statusCode, 201);
    assert.deepEqual(getCreated().participants.map(String).sort(), ['carol', 'dave']);
  });
});

describe('Updating participants is limited to the host’s teammates', () => {
  it('drops participant ids outside the host’s teams', async () => {
    const meeting = {
      _id: 'm-1',
      project: null,
      createdBy: 'alice',
      participants: ['alice'],
      async save() {},
    };
    stubs.stub(Meeting, 'findById', () => makeQuery(meeting));

    const { statusCode } = await runHandler(meetingController.updateMeeting, {
      user: asUser('alice'),
      params: { id: 'm-1' },
      body: { participants: ['alice', 'bob', 'eve', 'carol'] },
    });
    assert.equal(statusCode, 200);
    assert.deepEqual(meeting.participants.map(String).sort(), ['alice', 'bob']);
  });
});

describe('Teammate directory', () => {
  it('a user with no teammates only sees themselves (no global user list)', async () => {
    const { statusCode, body } = await runHandler(meetingController.getTeammates, { user: asUser('eve') });
    assert.equal(statusCode, 200);
    assert.deepEqual(body.teammates.map((t) => String(t._id)), ['eve']);
  });

  it('teammates are limited to people sharing a project', async () => {
    stubs.stub(ProjectMember, 'find', (filter) => {
      const rows = MEMBERSHIPS.filter((m) => matches(m, filter)).map((m) => ({
        ...m,
        user: { _id: m.user, name: m.user, email: `${m.user}@example.com` },
      }));
      return makeQuery(rows);
    });
    const { body } = await runHandler(meetingController.getTeammates, { user: asUser('alice') });
    assert.deepEqual(body.teammates.map((t) => String(t._id)).sort(), ['alice', 'bob']);
  });
});

describe('Meeting deletion response message', () => {
  it('soft-deletes for a non-super-admin host without mentioning Super Admin restore', async () => {
    let softDeletedBy = null;
    const meeting = {
      _id: 'm-del-1',
      project: null,
      createdBy: 'alice',
      participants: ['alice'],
      async softDelete(actorId) {
        softDeletedBy = actorId;
      },
    };
    stubs.stub(Meeting, 'findById', () => makeQuery(meeting));

    const { statusCode, body } = await runHandler(meetingController.deleteMeeting, {
      user: asUser('alice'),
      params: { id: 'm-del-1' },
    });

    assert.equal(statusCode, 200);
    assert.equal(body.success, true);
    assert.equal(body.softDeleted, true);
    assert.equal(softDeletedBy, 'alice');
    assert.doesNotMatch(body.message, /Super Admin|restore/i);
  });
});
