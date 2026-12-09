const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { classifyApiActivity } = require('../src/utils/activityClassifier');
const { sanitizeLoggedPath } = require('../src/middleware/activityLogger.middleware');

describe('activity log labels for newer features', () => {
  const cases = [
    ['GET', '/api/projects/p1/estimate-insights', 'READ', 'Estimate Insights Viewed'],
    ['GET', '/api/dashboard/workload?days=14&tzOffset=-330', 'READ', 'Team Workload Viewed'],
    ['GET', '/api/dashboard/morale?days=30', 'READ', 'Team Morale Viewed'],
    ['GET', '/api/dashboard/kudos?month=2026-12', 'READ', 'Kudos Recap Viewed'],
    ['POST', '/api/projects/p1/kudos', 'CREATE', 'Kudos Given'],
    ['GET', '/api/projects/p1/kudos?task=t1', 'READ', 'Kudos Viewed'],
    ['DELETE', '/api/projects/p1/kudos/k1', 'DELETE', 'Kudos Removed'],
    ['POST', '/api/notifications/focus', 'UPDATE', 'Focus Mode Started'],
    ['DELETE', '/api/notifications/focus', 'UPDATE', 'Focus Mode Ended'],
    ['PATCH', '/api/notifications/read', 'UPDATE', 'Notifications Read'],
    ['POST', '/api/auth/check-in', 'CREATE', 'Energy Check-in Submitted'],
    ['GET', '/api/auth/check-in?day=2026-12-06', 'READ', 'Energy Check-in Viewed'],
    ['GET', '/api/intake/status/[redacted]', 'READ', 'Client Ticket Status Viewed'],
    ['POST', '/api/auth/verify-signup-otp', 'AUTH', 'Signup OTP Verified'],
    ['POST', '/api/auth/resend-signup-otp', 'AUTH', 'Signup OTP Resent'],
    ['POST', '/api/auth/me/delete-otp', 'AUTH', 'Account Delete OTP Sent'],
    ['DELETE', '/api/auth/me', 'DELETE', 'Account Deleted'],
    // Existing routes keep their labels
    ['POST', '/api/intake/p1', 'CREATE', 'Intake Ticket Submitted'],
    ['PATCH', '/api/projects/p1/tasks/t1', 'UPDATE', 'Task Updated'],
  ];

  for (const [method, path, category, actionLabel] of cases) {
    it(`${method} ${path} → ${actionLabel}`, () => {
      assert.deepEqual(classifyApiActivity(method, path), { category, actionLabel });
    });
  }
});

describe('sanitizeLoggedPath', () => {
  it('redacts the public ticket-status token in the path', () => {
    assert.equal(sanitizeLoggedPath('/api/intake/status/AbC123_secretTokenValue-xyz'), '/api/intake/status/[redacted]');
    assert.equal(sanitizeLoggedPath('/api/intake/status/AbC123_secret?x=1'), '/api/intake/status/[redacted]?x=1');
  });

  it('leaves other paths alone and still redacts query tokens', () => {
    assert.equal(sanitizeLoggedPath('/api/intake/p1/info'), '/api/intake/p1/info');
    assert.equal(sanitizeLoggedPath('/api/x?token=abc'), '/api/x?token=%5Bredacted%5D');
  });
});

describe('dependency changes are described for the activity log', () => {
  const taskController = require('../src/controllers/task.controller');
  const Task = require('../src/models/Task');
  const ProjectMember = require('../src/models/ProjectMember');
  const Project = require('../src/models/Project');
  const subscription = require('../src/controllers/subscription.controller');
  const { runHandler, createStubRegistry, makeQuery } = require('./helpers/httpMock');
  const stubs = createStubRegistry();

  it('PATCH with new blockers adds a task-history line and an activity note', async () => {
    const P = 'p'.repeat(24);
    const T = 'a'.repeat(24);
    const B = 'b'.repeat(24);
    const C = 'c'.repeat(24);
    const saved = {};
    const taskDoc = {
      _id: { toString: () => T },
      project: P,
      status: 'todo',
      priority: 'medium',
      assignedTo: [],
      blockedBy: [C],
      comments: [],
      save: async function () { saved.doc = this; },
    };
    stubs.stub(Project, 'findById', () => makeQuery({ _id: P }));
    stubs.stub(ProjectMember, 'findOne', () => makeQuery({ project: P, user: 'u1', role: 'admin' }));
    stubs.stub(subscription, 'verifyProjectSubscription', async () => ({ hasActiveSubscription: true }));
    stubs.stub(Task, 'findOne', () => makeQuery(taskDoc));
    stubs.stub(Task, 'find', () =>
      makeQuery([
        { _id: T, title: 'Launch', blockedBy: [C] },
        { _id: B, title: 'Design', blockedBy: [] },
        { _id: C, title: 'Old dep', blockedBy: [] },
      ]),
    );
    stubs.stub(Task, 'findById', () => makeQuery({ _id: T }));

    const { res } = await runHandler(taskController.updateTask, {
      user: { _id: 'u1', name: 'Admin', isSuperAdmin: true },
      params: { projectId: P, taskId: T },
      body: { blockedBy: [B] },
    });
    stubs.restoreAll();

    const line = taskDoc.comments.find((c) => c.type === 'activity');
    assert.ok(line, 'expected a task history entry');
    assert.match(line.text, /now blocked by "Design"; no longer blocked by "Old dep"/);
    assert.match(res.locals.activityNote, /^Dependencies: now blocked by "Design"/);
  });
});
