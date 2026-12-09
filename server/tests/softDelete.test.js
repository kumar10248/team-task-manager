const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const Project = require('../src/models/Project');
const ProjectMember = require('../src/models/ProjectMember');
const Subscription = require('../src/models/Subscription');
const User = require('../src/models/User');
const Task = require('../src/models/Task');
const Meeting = require('../src/models/Meeting');
const Cycle = require('../src/models/Cycle');
const ModuleModel = require('../src/models/Module');
const Doc = require('../src/models/Doc');
const IntakeTicket = require('../src/models/IntakeTicket');
const Kudos = require('../src/models/Kudos');
const CheckIn = require('../src/models/CheckIn');
const AttendanceLog = require('../src/models/AttendanceLog');
const ApiActivityLog = require('../src/models/ApiActivityLog');
const ProjectInvitation = require('../src/models/ProjectInvitation');
const Notification = require('../src/models/Notification');
const projectController = require('../src/controllers/project.controller');
const authController = require('../src/controllers/auth.controller');
const adminController = require('../src/controllers/admin.controller');
const { runHandler, createStubRegistry, makeQuery } = require('./helpers/httpMock');

const stubs = createStubRegistry();

afterEach(() => {
  stubs.restoreAll();
});

describe('Soft Delete & Super Admin Restore/Purge', () => {
  it('deleteProject soft-deletes when invoked by project creator with active subscription', async () => {
    let softDeletedBy = null;
    const projectDoc = {
      _id: 'proj-1',
      createdBy: 'owner-1',
      async softDelete(actorId) {
        softDeletedBy = actorId;
      },
    };

    stubs.stub(ProjectMember, 'findOne', () =>
      makeQuery({ project: 'proj-1', user: 'owner-1', role: 'admin' })
    );
    stubs.stub(ProjectMember, 'find', () =>
      makeQuery([{ user: 'owner-1', role: 'admin' }])
    );
    stubs.stub(Project, 'findById', () => makeQuery(projectDoc));
    stubs.stub(Subscription, 'findOne', () =>
      makeQuery({ status: 'active', user: 'owner-1' })
    );

    const { statusCode, body } = await runHandler(projectController.deleteProject, {
      params: { id: 'proj-1' },
      user: { _id: 'owner-1', isSuperAdmin: false },
    });

    assert.equal(statusCode, 200);
    assert.equal(body.softDeleted, true);
    assert.equal(softDeletedBy, 'owner-1');
  });

  it('deleteProject rejects non-owner admin even with active subscription (403)', async () => {
    stubs.stub(ProjectMember, 'findOne', () =>
      makeQuery({ project: 'proj-1', user: 'co-admin-2', role: 'admin' })
    );
    stubs.stub(ProjectMember, 'find', () =>
      makeQuery([{ user: 'co-admin-2', role: 'admin' }])
    );
    stubs.stub(Subscription, 'findOne', () =>
      makeQuery({ status: 'active', user: 'owner-1' })
    );
    stubs.stub(Project, 'findById', () =>
      makeQuery({ _id: 'proj-1', createdBy: 'owner-1' })
    );

    const { statusCode, body } = await runHandler(projectController.deleteProject, {
      params: { id: 'proj-1' },
      user: { _id: 'co-admin-2', isSuperAdmin: false },
    });

    assert.equal(statusCode, 403);
    assert.match(body.message, /Only the project creator\/owner/i);
  });

  it('deleteProject permanently deletes cascade when invoked by Super Admin', async () => {
    const projectDoc = { _id: 'proj-2', createdBy: 'owner-1' };
    let deletedProjectId = null;

    stubs.stub(ProjectMember, 'findOne', () => makeQuery(null));
    stubs.stub(Project, 'findById', () => makeQuery(projectDoc));
    stubs.stub(Task, 'deleteMany', () => makeQuery({ deletedCount: 2 }));
    stubs.stub(Meeting, 'deleteMany', () => makeQuery({ deletedCount: 0 }));
    stubs.stub(Cycle, 'deleteMany', () => makeQuery({ deletedCount: 0 }));
    stubs.stub(ModuleModel, 'deleteMany', () => makeQuery({ deletedCount: 0 }));
    stubs.stub(Doc, 'deleteMany', () => makeQuery({ deletedCount: 0 }));
    stubs.stub(IntakeTicket, 'deleteMany', () => makeQuery({ deletedCount: 0 }));
    stubs.stub(ProjectMember, 'deleteMany', () => makeQuery({ deletedCount: 1 }));
    stubs.stub(ProjectInvitation, 'deleteMany', () => makeQuery({ deletedCount: 0 }));
    stubs.stub(Notification, 'deleteMany', () => makeQuery({ deletedCount: 0 }));
    stubs.stub(Kudos, 'deleteMany', () => makeQuery({ deletedCount: 0 }));
    stubs.stub(Project, 'findByIdAndDelete', (id) => {
      deletedProjectId = id;
      return makeQuery(projectDoc);
    });

    const { statusCode, body } = await runHandler(projectController.deleteProject, {
      params: { id: 'proj-2' },
      user: { _id: 'sa-1', isSuperAdmin: true },
    });

    assert.equal(statusCode, 200);
    assert.equal(body.permanentlyDeleted, true);
    assert.equal(deletedProjectId, 'proj-2');
  });

  it('restoreTrashItem restores soft-deleted user (reactivating isActive) and rejects invalid types', async () => {
    let saved = false;
    const deletedUser = {
      _id: 'u-trash-1',
      isDeleted: true,
      deletedAt: new Date(),
      deletedBy: 'sa-1',
      isActive: false,
      async save() {
        saved = true;
      },
    };
    stubs.stub(User, 'findOne', () => makeQuery(deletedUser));

    const restoreUserRes = await runHandler(adminController.restoreTrashItem, {
      params: { type: 'user', id: 'u-trash-1' },
      user: { _id: 'sa-1', isSuperAdmin: true },
    });
    assert.equal(restoreUserRes.statusCode, 200);
    assert.equal(deletedUser.isDeleted, false);
    assert.equal(deletedUser.deletedAt, null);
    assert.equal(deletedUser.isActive, true);
    assert.equal(saved, true);

    const badTypeRes = await runHandler(adminController.restoreTrashItem, {
      params: { type: 'unknown', id: '123' },
      user: { _id: 'sa-1', isSuperAdmin: true },
    });
    assert.equal(badTypeRes.statusCode, 400);
    assert.match(badTypeRes.body.message, /Unsupported trash item type/i);
  });

  it('restoreTrashItem restores soft-deleted embedded task comments', async () => {
    const comment = { _id: 'c-1', isDeleted: true, deletedAt: new Date(), deletedBy: 'u-1' };
    let taskSaved = false;
    const taskDoc = {
      _id: 't-1',
      comments: Object.assign([comment], { id: (cid) => (cid === 'c-1' ? comment : null) }),
      async save() {
        taskSaved = true;
      },
    };

    stubs.stub(Task, 'findOne', () => makeQuery(taskDoc));

    const { statusCode, body } = await runHandler(adminController.restoreTrashItem, {
      params: { type: 'comment', id: 'c-1' },
      user: { _id: 'sa-1', isSuperAdmin: true },
    });

    assert.equal(statusCode, 200);
    assert.equal(comment.isDeleted, false);
    assert.equal(comment.deletedAt, null);
    assert.equal(taskSaved, true);
    assert.match(body.message, /Comment restored/i);
  });

  it('deleteMyAccount requires password, email OTP, and explicit consent before soft-deleting user account', async () => {
    const prevFetch = global.fetch;
    const prevKey = process.env.RESEND_API_KEY;
    const prevFrom = process.env.RESEND_FROM;
    process.env.RESEND_API_KEY = 're_test_key';
    process.env.RESEND_FROM = 'Karyoflow Security <no-reply@karyoflow.com>';

    let sentOtpMatch = null;
    global.fetch = async (url, options) => {
      const payload = JSON.parse(options.body);
      sentOtpMatch = payload.text.match(/Verification Code:\s*(\d{6})/);
      return { ok: true, status: 200, json: async () => ({ id: 'resend-del-1' }) };
    };

    try {
      let softDeletedBy = null;
      const userDoc = {
        _id: 'u-self-1',
        name: 'Alice',
        email: 'alice@example.com',
        isSuperAdmin: false,
        isActive: true,
        isClockedIn: true,
        deleteAccountCode: null,
        deleteAccountExpires: null,
        deleteAccountAttempts: 0,
        async save() {},
        async comparePassword(pw) {
          return pw === 'Secret123!';
        },
        async softDelete(actorId) {
          softDeletedBy = actorId;
          this.isDeleted = true;
        },
      };
      stubs.stub(User, 'findById', () => makeQuery(userDoc));

      const badOtpReqRes = await runHandler(authController.requestDeleteAccountOtp, {
        user: { _id: 'u-self-1', isSuperAdmin: false },
        body: { password: 'WrongPassword' },
      });
      assert.equal(badOtpReqRes.statusCode, 401);

      const otpReqRes = await runHandler(authController.requestDeleteAccountOtp, {
        user: { _id: 'u-self-1', isSuperAdmin: false },
        body: { password: 'Secret123!' },
      });
      assert.equal(otpReqRes.statusCode, 200);
      assert.ok(sentOtpMatch && sentOtpMatch[1].length === 6);

      const noConsentRes = await runHandler(authController.deleteMyAccount, {
        user: { _id: 'u-self-1', isSuperAdmin: false },
        body: { password: 'Secret123!', code: sentOtpMatch[1], consent: false },
      });
      assert.equal(noConsentRes.statusCode, 400);
      assert.match(noConsentRes.body.message, /consent/i);

      const badCodeRes = await runHandler(authController.deleteMyAccount, {
        user: { _id: 'u-self-1', isSuperAdmin: false },
        body: { password: 'Secret123!', code: sentOtpMatch[1] === '000000' ? '999999' : '000000', consent: true },
      });
      assert.equal(badCodeRes.statusCode, 400);
      assert.equal(userDoc.deleteAccountAttempts, 1);

      const saRes = await runHandler(authController.deleteMyAccount, {
        user: { _id: 'sa-1', isSuperAdmin: true },
        body: { password: 'Secret123!', code: sentOtpMatch[1], consent: true },
      });
      assert.equal(saRes.statusCode, 400);

      const { res, statusCode, body } = await runHandler(authController.deleteMyAccount, {
        user: { _id: 'u-self-1', isSuperAdmin: false },
        body: { password: 'Secret123!', code: sentOtpMatch[1], consent: true },
      });
      assert.equal(statusCode, 200);
      assert.equal(body.softDeleted, true);
      assert.equal(softDeletedBy, 'u-self-1');
      assert.equal(userDoc.isDeleted, true);
      assert.equal(userDoc.isActive, false);
      assert.equal(userDoc.isClockedIn, false);
      assert.equal(userDoc.deleteAccountCode, undefined);
      assert.ok(res.clearedCookies.some((c) => c.name === 'token'));
    } finally {
      global.fetch = prevFetch;
      if (prevKey === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = prevKey;
      if (prevFrom === undefined) delete process.env.RESEND_FROM;
      else process.env.RESEND_FROM = prevFrom;
    }
  });

  it('permanentDeleteTrashItem for user permanently removes account, personal data, and solo projects', async () => {
    const deleted = { projects: [], collections: [] };
    const soloProj = { _id: 'proj-solo-1', createdBy: 'u-trash-2' };
    const sharedProj = { _id: 'proj-shared-1', createdBy: 'u-trash-2', savedOwner: null, async save() { this.savedOwner = this.createdBy; } };

    stubs.stub(User, 'findById', () => makeQuery({ _id: 'u-trash-2', name: 'Deleted User' }));
    stubs.stub(Project, 'find', () => makeQuery([soloProj, sharedProj]));
    stubs.stub(ProjectMember, 'findOne', (filter) => {
      if (filter.project === 'proj-shared-1') {
        return makeQuery({ project: 'proj-shared-1', user: 'co-admin-9', role: 'admin' });
      }
      return makeQuery(null);
    });
    stubs.stub(Project, 'findByIdAndDelete', (id) => {
      deleted.projects.push(id);
      return makeQuery(soloProj);
    });
    stubs.stub(Task, 'deleteMany', () => makeQuery({ deletedCount: 0 }));
    stubs.stub(Meeting, 'deleteMany', () => makeQuery({ deletedCount: 0 }));
    stubs.stub(Cycle, 'deleteMany', () => makeQuery({ deletedCount: 0 }));
    stubs.stub(ModuleModel, 'deleteMany', () => makeQuery({ deletedCount: 0 }));
    stubs.stub(Doc, 'deleteMany', () => makeQuery({ deletedCount: 0 }));
    stubs.stub(IntakeTicket, 'deleteMany', () => makeQuery({ deletedCount: 0 }));
    stubs.stub(ProjectMember, 'deleteMany', () => {
      deleted.collections.push('ProjectMember');
      return makeQuery({ deletedCount: 1 });
    });
    stubs.stub(ProjectInvitation, 'deleteMany', () => {
      deleted.collections.push('ProjectInvitation');
      return makeQuery({ deletedCount: 0 });
    });
    stubs.stub(Notification, 'deleteMany', () => {
      deleted.collections.push('Notification');
      return makeQuery({ deletedCount: 0 });
    });
    stubs.stub(Kudos, 'deleteMany', () => {
      deleted.collections.push('Kudos');
      return makeQuery({ deletedCount: 1 });
    });
    stubs.stub(CheckIn, 'deleteMany', () => {
      deleted.collections.push('CheckIn');
      return makeQuery({ deletedCount: 1 });
    });
    stubs.stub(AttendanceLog, 'deleteMany', () => {
      deleted.collections.push('AttendanceLog');
      return makeQuery({ deletedCount: 1 });
    });
    stubs.stub(Subscription, 'deleteMany', () => {
      deleted.collections.push('Subscription');
      return makeQuery({ deletedCount: 1 });
    });
    stubs.stub(ApiActivityLog, 'deleteMany', () => {
      deleted.collections.push('ApiActivityLog');
      return makeQuery({ deletedCount: 1 });
    });
    stubs.stub(User, 'findByIdAndDelete', () => {
      deleted.collections.push('User');
      return makeQuery({ _id: 'u-trash-2' });
    });
    stubs.stub(Task, 'updateMany', () => makeQuery({ modifiedCount: 0 }));
    stubs.stub(Meeting, 'updateMany', () => makeQuery({ modifiedCount: 0 }));

    const { statusCode, body } = await runHandler(adminController.permanentDeleteTrashItem, {
      params: { type: 'user', id: 'u-trash-2' },
      user: { _id: 'sa-1', isSuperAdmin: true },
    });

    assert.equal(statusCode, 200);
    assert.match(body.message, /User permanently deleted forever/i);
    assert.deepEqual(deleted.projects, ['proj-solo-1']);
    assert.equal(sharedProj.savedOwner, 'co-admin-9');
    assert.ok(deleted.collections.includes('User'));
    assert.ok(deleted.collections.includes('CheckIn'));
    assert.ok(deleted.collections.includes('Kudos'));
    assert.ok(deleted.collections.includes('AttendanceLog'));
    assert.ok(deleted.collections.includes('Subscription'));
    assert.ok(deleted.collections.includes('ApiActivityLog'));
  });
});
