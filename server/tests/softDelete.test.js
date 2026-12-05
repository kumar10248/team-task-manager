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
const ProjectInvitation = require('../src/models/ProjectInvitation');
const Notification = require('../src/models/Notification');
const projectController = require('../src/controllers/project.controller');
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
});
