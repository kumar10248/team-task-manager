const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

const Project = require('../src/models/Project');
const ProjectMember = require('../src/models/ProjectMember');
const Subscription = require('../src/models/Subscription');
const Notification = require('../src/models/Notification');
const User = require('../src/models/User');
const Cycle = require('../src/models/Cycle');
const Module = require('../src/models/Module');
const Meeting = require('../src/models/Meeting');
const cycleController = require('../src/controllers/cycle.controller');
const moduleController = require('../src/controllers/module.controller');
const meetingController = require('../src/controllers/meeting.controller');
const { registerClient, emitToProject } = require('../src/utils/realtime');
const { runHandler, createStubRegistry, makeQuery } = require('./helpers/httpMock');

const stubs = createStubRegistry();

function attachMockSseClient(userId) {
  const chunks = [];
  let flushCount = 0;
  const req = new EventEmitter();
  const res = new EventEmitter();
  res.setHeader = () => {};
  res.flushHeaders = () => {};
  res.flush = () => {
    flushCount += 1;
  };
  res.write = (data) => {
    chunks.push(String(data));
    return true;
  };
  registerClient(userId, req, res);
  return {
    chunks,
    getFlushCount: () => flushCount,
    close: () => req.emit('close'),
    hasEvent: (eventName) => chunks.some((c) => c.includes(`event: ${eventName}`)),
  };
}

afterEach(() => {
  stubs.restoreAll();
});

describe('Realtime SSE events for cycles, modules, and meetings', () => {
  it('emits cycle:updated to project members on create and update', async () => {
    const listener = attachMockSseClient('member-1');
    try {
      stubs.stub(Project, 'findById', () => makeQuery({ _id: 'proj-1', name: 'App' }));
      stubs.stub(ProjectMember, 'findOne', () => makeQuery({ project: 'proj-1', user: 'admin-1', role: 'admin' }));
      stubs.stub(ProjectMember, 'find', () => makeQuery([{ user: 'member-1' }]));
      stubs.stub(Cycle, 'create', async (doc) => ({ _id: 'cycle-1', ...doc }));
      stubs.stub(Cycle, 'updateMany', async () => ({ modifiedCount: 0 }));
      stubs.stub(Cycle, 'findOne', async () => ({
        _id: 'cycle-1',
        name: 'Sprint 1',
        status: 'upcoming',
        save: async () => {},
      }));

      const createRes = await runHandler(cycleController.createCycle, {
        params: { projectId: 'proj-1' },
        user: { _id: 'admin-1', isSuperAdmin: true },
        body: { name: 'Sprint 1', startDate: '2026-12-10', endDate: '2026-12-20' },
      });
      assert.equal(createRes.statusCode, 201);

      const updateRes = await runHandler(cycleController.updateCycle, {
        params: { projectId: 'proj-1', cycleId: 'cycle-1' },
        user: { _id: 'admin-1', isSuperAdmin: true },
        body: { status: 'current' },
      });
      assert.equal(updateRes.statusCode, 200);

      await new Promise((r) => setTimeout(r, 15));
      assert.equal(listener.hasEvent('cycle:updated'), true);
      assert.equal(listener.chunks.some((c) => c.includes('"action":"created"')), true);
      assert.equal(listener.chunks.some((c) => c.includes('"action":"updated"')), true);
    } finally {
      listener.close();
    }
  });

  it('emits module:updated to project members on create and update', async () => {
    const listener = attachMockSseClient('member-2');
    try {
      stubs.stub(Project, 'findById', () => makeQuery({ _id: 'proj-1', name: 'App' }));
      stubs.stub(ProjectMember, 'findOne', () => makeQuery({ project: 'proj-1', user: 'admin-1', role: 'admin' }));
      stubs.stub(ProjectMember, 'find', () => makeQuery([{ user: 'member-2' }]));
      stubs.stub(Module, 'create', async (doc) => ({ _id: 'mod-1', ...doc }));
      stubs.stub(Module, 'findById', () =>
        makeQuery({ _id: 'mod-1', name: 'Onboarding', targetDate: '2026-12-25' })
      );
      stubs.stub(Module, 'findOne', async () => ({
        _id: 'mod-1',
        name: 'Onboarding',
        save: async () => {},
      }));

      const createRes = await runHandler(moduleController.createModule, {
        params: { projectId: 'proj-1' },
        user: { _id: 'admin-1', isSuperAdmin: true },
        body: { name: 'Onboarding', targetDate: '2026-12-25' },
      });
      assert.equal(createRes.statusCode, 201);

      const updateRes = await runHandler(moduleController.updateModule, {
        params: { projectId: 'proj-1', moduleId: 'mod-1' },
        user: { _id: 'admin-1', isSuperAdmin: true },
        body: { status: 'in_progress' },
      });
      assert.equal(updateRes.statusCode, 200);

      await new Promise((r) => setTimeout(r, 15));
      assert.equal(listener.hasEvent('module:updated'), true);
      assert.equal(listener.chunks.some((c) => c.includes('"action":"created"')), true);
      assert.equal(listener.chunks.some((c) => c.includes('"action":"updated"')), true);
    } finally {
      listener.close();
    }
  });

  it('emits meeting:updated to project members when meetings are created outside calendar tab', async () => {
    const listener = attachMockSseClient('member-3');
    try {
      stubs.stub(Project, 'findById', () => makeQuery({ _id: 'proj-1', createdBy: 'admin-1' }));
      stubs.stub(Subscription, 'findOne', () => makeQuery({ user: 'admin-1', status: 'active' }));
      stubs.stub(ProjectMember, 'find', () => makeQuery([{ user: 'member-3' }]));
      stubs.stub(Notification, 'create', async (doc) => doc);
      stubs.stub(User, 'findById', () => makeQuery(null));
      stubs.stub(Meeting, 'create', async (doc) => ({ _id: 'meet-1', ...doc }));
      stubs.stub(Meeting, 'findById', () =>
        makeQuery({
          _id: 'meet-1',
          title: 'Architecture Sync',
          project: 'proj-1',
          createdBy: 'admin-1',
          participants: ['member-3'],
        })
      );

      const createRes = await runHandler(meetingController.createMeeting, {
        user: { _id: 'admin-1', isSuperAdmin: true },
        body: {
          title: 'Architecture Sync',
          project: 'proj-1',
          startTime: '2026-12-12T10:00:00.000Z',
          endTime: '2026-12-12T10:30:00.000Z',
        },
      });
      assert.equal(createRes.statusCode, 201);

      await new Promise((r) => setTimeout(r, 15));
      assert.equal(listener.hasEvent('meeting:updated'), true);
      assert.equal(listener.chunks.some((c) => c.includes('"action":"created"')), true);
    } finally {
      listener.close();
    }
  });

  it('delivers project updates to both non-admin members and project owner and flushes SSE stream', async () => {
    const memberClient = attachMockSseClient('member-user-1');
    const ownerClient = attachMockSseClient('owner-user-1');
    try {
      stubs.stub(ProjectMember, 'find', () => makeQuery([{ user: 'member-user-1' }]));
      stubs.stub(Project, 'findById', () => makeQuery({ _id: 'proj-99', createdBy: 'owner-user-1' }));

      const delivered = await emitToProject('proj-99', 'task:updated', { action: 'created', taskId: 't-99' });
      assert.equal(delivered, 2);
      assert.equal(memberClient.hasEvent('task:updated'), true);
      assert.equal(ownerClient.hasEvent('task:updated'), true);
      assert.ok(memberClient.getFlushCount() >= 2);
      assert.ok(ownerClient.getFlushCount() >= 2);
    } finally {
      memberClient.close();
      ownerClient.close();
    }
  });
});
