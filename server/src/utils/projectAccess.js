const Project = require('../models/Project');
const ProjectMember = require('../models/ProjectMember');

/**
 * Resolves a user's access within a project.
 * Grants full admin-level access to Super Admins even if they aren't explicitly listed in ProjectMember.
 * Also excludes soft-deleted projects unless `includeDeleted` is true.
 */
async function getProjectAccess(projectId, user, { includeDeleted = false } = {}) {
  const projectQuery = Project.findById(projectId).lean();
  if (includeDeleted) projectQuery.setOptions({ includeDeleted: true });
  const project = await projectQuery;

  if (!project) {
    return { project: null, membership: null, isAdmin: false, isMember: false, isSuperAdmin: Boolean(user?.isSuperAdmin) };
  }

  const membership = await ProjectMember.findOne({ project: projectId, user: user._id }).lean();

  if (user?.isSuperAdmin) {
    return {
      project,
      membership: membership || { project: projectId, user: user._id, role: 'admin', isSuperAdminBypass: true },
      isAdmin: true,
      isMember: true,
      isSuperAdmin: true,
    };
  }

  return {
    project,
    membership,
    isAdmin: Boolean(membership && membership.role === 'admin'),
    isMember: Boolean(membership),
    isSuperAdmin: false,
  };
}

/**
 * Removes soft-deleted comments from a single task object or array of tasks.
 */
function stripDeletedComments(taskOrTasks) {
  const cleanOne = (t) => {
    if (!t || !Array.isArray(t.comments)) return t;
    return {
      ...t,
      comments: t.comments.filter((c) => !c.isDeleted),
    };
  };
  return Array.isArray(taskOrTasks) ? taskOrTasks.map(cleanOne) : cleanOne(taskOrTasks);
}

/**
 * Permanently deletes a project and all its associated records (used by Super Admin).
 */
async function permanentlyDeleteProjectCascade(projectId) {
  const ProjectInvitation = require('../models/ProjectInvitation');
  const Task = require('../models/Task');
  const Cycle = require('../models/Cycle');
  const Module = require('../models/Module');
  const Doc = require('../models/Doc');
  const IntakeTicket = require('../models/IntakeTicket');
  const Meeting = require('../models/Meeting');
  const Notification = require('../models/Notification');
  const Kudos = require('../models/Kudos');

  await Promise.all([
    Project.findByIdAndDelete(projectId).setOptions({ includeDeleted: true }),
    ProjectMember.deleteMany({ project: projectId }).setOptions({ includeDeleted: true }),
    ProjectInvitation.deleteMany({ project: projectId }).setOptions({ includeDeleted: true }),
    Task.deleteMany({ project: projectId }).setOptions({ includeDeleted: true }),
    Cycle.deleteMany({ project: projectId }).setOptions({ includeDeleted: true }),
    Module.deleteMany({ project: projectId }).setOptions({ includeDeleted: true }),
    Doc.deleteMany({ project: projectId }).setOptions({ includeDeleted: true }),
    IntakeTicket.deleteMany({ project: projectId }).setOptions({ includeDeleted: true }),
    Meeting.deleteMany({ project: projectId }).setOptions({ includeDeleted: true }),
    Notification.deleteMany({ project: projectId }),
    Kudos.deleteMany({ project: projectId }),
  ]);
}

module.exports = {
  getProjectAccess,
  stripDeletedComments,
  permanentlyDeleteProjectCascade,
};
