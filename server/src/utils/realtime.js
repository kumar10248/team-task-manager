const Project = require('../models/Project');
const ProjectMember = require('../models/ProjectMember');

/** @type {Map<string, Set<import('express').Response>>} */
const clientsByUser = new Map();
/** @type {Set<string>} */
const superAdminUserIds = new Set();

function formatSseFrame(eventName, data) {
  const payload = JSON.stringify(data ?? {});
  return `event: ${eventName}\ndata: ${payload}\n\n`;
}

/**
 * Registers an authenticated SSE response stream for a user.
 */
function registerClient(userId, req, res, isSuperAdmin = false) {
  const key = String(userId);
  if (isSuperAdmin) {
    superAdminUserIds.add(key);
  }
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  let set = clientsByUser.get(key);
  if (!set) {
    set = new Set();
    clientsByUser.set(key, set);
  }
  set.add(res);

  try {
    res.write(formatSseFrame('connected', { userId: key, timestamp: Date.now() }));
    if (typeof res.flush === 'function') res.flush();
  } catch {
    // Stream closed immediately
  }

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      cleanup();
    }
  }, 25000);
  if (typeof heartbeat.unref === 'function') heartbeat.unref();

  let cleaned = false;
  function cleanup() {
    if (cleaned) return;
    cleaned = true;
    clearInterval(heartbeat);
    const current = clientsByUser.get(key);
    if (current) {
      current.delete(res);
      if (current.size === 0) {
        clientsByUser.delete(key);
        superAdminUserIds.delete(key);
      }
    }
  }

  req.on('close', cleanup);
  req.on('aborted', cleanup);
}

/**
 * Sends an SSE event to every open stream owned by `userId`.
 */
function emitToUser(userId, eventName, data) {
  if (!userId) return 0;
  const set = clientsByUser.get(String(userId));
  if (!set || set.size === 0) return 0;

  const frame = formatSseFrame(eventName, data);
  let delivered = 0;
  for (const res of Array.from(set)) {
    try {
      if (!res.writableEnded) {
        res.write(frame);
        if (typeof res.flush === 'function') res.flush();
        delivered += 1;
      } else {
        set.delete(res);
      }
    } catch {
      set.delete(res);
    }
  }
  if (set.size === 0) {
    clientsByUser.delete(String(userId));
  }
  return delivered;
}

/**
 * Broadcasts an event once per unique user ID.
 */
function emitToUsers(userIds, eventName, data) {
  if (!Array.isArray(userIds) || userIds.length === 0) return 0;
  const uniqueIds = new Set(userIds.filter(Boolean).map((id) => String(id)));
  let total = 0;
  for (const uid of uniqueIds) {
    total += emitToUser(uid, eventName, data);
  }
  return total;
}

/**
 * Resolves members of `projectId` and emits an SSE event to connected teammates.
 */
async function emitToProject(projectId, eventName, data = {}) {
  if (!projectId) return 0;
  try {
    const [members, project] = await Promise.all([
      Promise.resolve(ProjectMember.find({ project: projectId }).select('user').lean()).catch(() => []),
      Promise.resolve(Project.findById(projectId).select('createdBy').lean()).catch(() => null),
    ]);
    const recipientIds = new Set();
    if (Array.isArray(members)) {
      members.forEach((m) => {
        if (m?.user) recipientIds.add(String(m.user));
      });
    }
    if (project?.createdBy) {
      recipientIds.add(String(project.createdBy));
    }
    if (recipientIds.size === 0) return 0;
    return emitToUsers(Array.from(recipientIds), eventName, {
      ...data,
      projectId: String(projectId),
      timestamp: data.timestamp || Date.now(),
    });
  } catch {
    return 0;
  }
}

/**
 * Broadcasts a user's attendance change to teammates sharing any project with them.
 */
async function emitAttendanceToTeam(userId, eventName, data = {}) {
  if (!userId) return 0;
  try {
    const ownMemberships = await ProjectMember.find({ user: userId }).select('project').lean();
    const projectIds = Array.isArray(ownMemberships)
      ? ownMemberships.map((m) => m.project).filter(Boolean)
      : [];

    const recipients = [String(userId)];
    if (projectIds.length > 0) {
      const teamMemberships = await ProjectMember.find({ project: { $in: projectIds } })
        .select('user')
        .lean();
      if (Array.isArray(teamMemberships)) {
        for (const m of teamMemberships) {
          if (m?.user) recipients.push(String(m.user));
        }
      }
    }

    return emitToUsers(recipients, eventName, {
      ...data,
      userId: String(userId),
      timestamp: data.timestamp || Date.now(),
    });
  } catch {
    return emitToUser(userId, eventName, {
      ...data,
      userId: String(userId),
      timestamp: Date.now(),
    });
  }
}

function emitToSuperAdmins(eventName, data = {}) {
  if (superAdminUserIds.size === 0) return 0;
  return emitToUsers(Array.from(superAdminUserIds), eventName, {
    ...data,
    timestamp: data.timestamp || Date.now(),
  });
}

function getConnectedClientCount() {
  let count = 0;
  for (const set of clientsByUser.values()) {
    count += set.size;
  }
  return count;
}

module.exports = {
  registerClient,
  emitToUser,
  emitToUsers,
  emitToProject,
  emitToSuperAdmins,
  emitAttendanceToTeam,
  getConnectedClientCount,
};
