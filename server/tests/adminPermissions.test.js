const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeAdminPermissions,
  hasAdminPermission,
  isAdminPanelUser,
} = require('../src/utils/adminPermissions');
const { requireAdminPermission, requireAdminPanel } = require('../src/middleware/admin.middleware');

function runMiddleware(mw, user) {
  let status = 200;
  let nextCalled = false;
  const res = {
    status(code) { status = code; return this; },
    json() { return this; },
  };
  mw({ user }, res, () => { nextCalled = true; });
  return { status, nextCalled };
}

describe('admin permissions', () => {
  it('drops actions a page does not support and implies read from writes', () => {
    const perms = normalizeAdminPermissions({
      payments: { read: true, delete: true },
      blogs: { update: true },
      users: { create: true },
      bogus: { read: true },
    });
    assert.deepEqual(perms.payments, { read: true, create: false, update: false, delete: false });
    assert.deepEqual(perms.blogs, { read: true, create: false, update: true, delete: false });
    assert.deepEqual(perms.users, { read: false, create: false, update: false, delete: false });
    assert.equal(perms.bogus, undefined);
  });

  it('super admin can do everything, regular users nothing', () => {
    assert.equal(hasAdminPermission({ isSuperAdmin: true }, 'users', 'delete'), true);
    assert.equal(hasAdminPermission({ name: 'x' }, 'overview', 'read'), false);
    assert.equal(isAdminPanelUser({ name: 'x' }), false);
  });

  it('staff admin is limited to granted page + action', () => {
    const admin = { isAdmin: true, adminPermissions: { blogs: { read: true, create: true } } };
    assert.equal(isAdminPanelUser(admin), true);
    assert.equal(hasAdminPermission(admin, 'blogs', 'create'), true);
    assert.equal(hasAdminPermission(admin, 'blogs', 'delete'), false);
    assert.equal(hasAdminPermission(admin, 'users', 'read'), false);
    assert.equal(hasAdminPermission(admin, 'faqs', 'read'), false);
  });

  it('FAQ page supports full CRUD permissions', () => {
    const perms = normalizeAdminPermissions({ faqs: { create: true, update: true, delete: true } });
    assert.deepEqual(perms.faqs, { read: true, create: true, update: true, delete: true });
  });

  it('middleware blocks missing permissions with 403', () => {
    const admin = { isAdmin: true, adminPermissions: { trash: { read: true } } };
    assert.deepEqual(runMiddleware(requireAdminPermission('trash', 'read'), admin), { status: 200, nextCalled: true });
    assert.deepEqual(runMiddleware(requireAdminPermission('trash', 'delete'), admin), { status: 403, nextCalled: false });
    assert.deepEqual(runMiddleware(requireAdminPanel, { name: 'regular' }), { status: 403, nextCalled: false });
    assert.deepEqual(runMiddleware(requireAdminPanel, admin), { status: 200, nextCalled: true });
  });
});
