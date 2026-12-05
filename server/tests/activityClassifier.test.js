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
