const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const User = require('../src/models/User');
const Project = require('../src/models/Project');
const ProjectMember = require('../src/models/ProjectMember');
const ProjectInvitation = require('../src/models/ProjectInvitation');
const { protect } = require('../src/middleware/auth.middleware');
const { requireSuperAdmin } = require('../src/middleware/admin.middleware');
const projectController = require('../src/controllers/project.controller');
const { getProjectAccess } = require('../src/utils/projectAccess');
const { JWT_SECRET } = require('../src/config/jwt');
const { runHandler, createStubRegistry, makeQuery } = require('./helpers/httpMock');

const stubs = createStubRegistry();

afterEach(() => {
  stubs.restoreAll();
});

describe('RBAC & Authentication Middleware', () => {
  it('protect rejects missing or sentinel tokens with 401', async () => {
    for (const authHeader of [undefined, 'Bearer null', 'Bearer undefined']) {
      const { statusCode, body } = await runHandler(protect, {
        headers: authHeader ? { authorization: authHeader } : {},
      });
      assert.equal(statusCode, 401);
      assert.equal(body.code, 'SESSION_INVALID');
    }
  });

  it('protect rejects tampered JWT with 401', async () => {
    const { statusCode, body } = await runHandler(protect, {
      headers: { authorization: 'Bearer invalid.jwt.token' },
    });
    assert.equal(statusCode, 401);
    assert.equal(body.message, 'Invalid token');
    assert.equal(body.code, 'SESSION_INVALID');
  });

  it('protect blocks soft-deleted and deactivated users with 403', async () => {
    const token = jwt.sign({ id: 'u-rb-1' }, JWT_SECRET);

    stubs.stub(User, 'findById', () =>
      makeQuery({ _id: 'u-rb-1', isDeleted: true, isActive: true })
    );
    const deletedRes = await runHandler(protect, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(deletedRes.statusCode, 403);
    assert.match(deletedRes.body.message, /deleted/i);

    stubs.stub(User, 'findById', () =>
      makeQuery({ _id: 'u-rb-1', isDeleted: false, isActive: false })
    );
    const inactiveRes = await runHandler(protect, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(inactiveRes.statusCode, 403);
    assert.match(inactiveRes.body.message, /deactivated/i);
  });

  it('requireSuperAdmin blocks regular users with 403 and permits super admins', async () => {
    const unauth = await runHandler(requireSuperAdmin, { user: null });
    assert.equal(unauth.statusCode, 401);

    const regularUser = await runHandler(requireSuperAdmin, {
      user: { _id: 'u-1', email: 'member@example.com', isSuperAdmin: false },
    });
    assert.equal(regularUser.statusCode, 403);
    assert.match(regularUser.body.message, /Super Admin privileges required/i);

    let passed = false;
    const superAdmin = await runHandler(
      [requireSuperAdmin, (req, res) => { passed = true; res.status(200).json({ ok: true }); }],
      { user: { _id: 'sa-1', email: 'dbadmin@example.com', isSuperAdmin: true } }
    );
    assert.equal(superAdmin.statusCode, 200);
    assert.equal(passed, true);
  });

  it('getProjectAccess differentiates member vs admin vs Super Admin bypass', async () => {
    stubs.stub(Project, 'findById', () => makeQuery({ _id: 'p-1', name: 'Core' }));

    stubs.stub(ProjectMember, 'findOne', () => makeQuery({ project: 'p-1', user: 'u-m', role: 'member' }));
    const memberAccess = await getProjectAccess('p-1', { _id: 'u-m', isSuperAdmin: false });
    assert.equal(memberAccess.isMember, true);
    assert.equal(memberAccess.isAdmin, false);

    stubs.stub(ProjectMember, 'findOne', () => makeQuery(null));
    const strangerAccess = await getProjectAccess('p-1', { _id: 'u-x', isSuperAdmin: false });
    assert.equal(strangerAccess.isMember, false);
    assert.equal(strangerAccess.isAdmin, false);

    const saAccess = await getProjectAccess('p-1', { _id: 'sa-1', isSuperAdmin: true });
    assert.equal(saAccess.isMember, true);
    assert.equal(saAccess.isAdmin, true);
    assert.equal(saAccess.membership.isSuperAdminBypass, true);
  });

  it('updateProject denies non-admin project members with 403', async () => {
    stubs.stub(ProjectMember, 'findOne', () =>
      makeQuery({ project: 'p-1', user: 'u-member', role: 'member' })
    );

    const { statusCode, body } = await runHandler(projectController.updateProject, {
      params: { id: 'p-1' },
      user: { _id: 'u-member', isSuperAdmin: false },
      body: { name: 'Hijacked Name' },
    });

    assert.equal(statusCode, 403);
    assert.match(body.message, /Admin access required/i);
  });

  it('getMemberCandidates excludes Super Admins and addMember blocks adding a Super Admin by email', async () => {
    stubs.stub(ProjectMember, 'findOne', () =>
      makeQuery({ project: 'p-1', user: 'u-admin', role: 'admin' })
    );

    let capturedFilter = null;
    stubs.stub(User, 'find', (filter) => {
      capturedFilter = filter;
      return makeQuery([
        { _id: 'u-2', name: 'Normal Member', email: 'member@example.com', isSuperAdmin: false },
        { _id: 'sa-1', name: 'Super Admin', email: 'admin@example.com', isSuperAdmin: true },
      ]);
    });
    stubs.stub(ProjectMember, 'find', () => makeQuery([]));
    stubs.stub(ProjectInvitation, 'find', () => makeQuery([]));

    const searchRes = await runHandler(projectController.getMemberCandidates, {
      params: { id: 'p-1' },
      query: { search: 'admin' },
      user: { _id: 'u-admin', isSuperAdmin: false },
    });

    assert.equal(searchRes.statusCode, 200);
    assert.deepEqual(capturedFilter.isSuperAdmin, { $nin: [true, 'true'] });
    assert.equal(searchRes.body.candidates.length, 1);
    assert.equal(searchRes.body.candidates[0]._id, 'u-2');

    stubs.stub(User, 'findOne', () =>
      makeQuery({ _id: 'sa-1', name: 'Super Admin', email: 'admin@example.com', isSuperAdmin: true })
    );
    const addRes = await runHandler(projectController.addMember, {
      params: { id: 'p-1' },
      user: { _id: 'sa-caller', isSuperAdmin: true },
      body: { email: 'admin@example.com', role: 'member' },
    });

    assert.equal(addRes.statusCode, 404);
    assert.equal(addRes.body.message, 'No user found with that email');
    assert.doesNotMatch(addRes.body.message, /super admin/i);
  });
});
