const Meeting = require('../models/Meeting');
const ProjectMember = require('../models/ProjectMember');
const { createNotification } = require('./notification.controller');
const { emitToProject, emitToUsers } = require('../utils/realtime');
const { resolveDisplayTimeZone, formatDateTimeInZone } = require('../utils/timezone');

const idStr = (v) => (v && v._id ? v._id.toString() : v ? v.toString() : '');

function emitMeetingChange({ project, participants = [], createdBy, action, meetingId, actorId }) {
  const payload = { action, meetingId, actorId };
  if (project) {
    void emitToProject(idStr(project), 'meeting:updated', payload);
  }
  const recipientIds = new Set(participants.map(idStr).filter(Boolean));
  if (createdBy) recipientIds.add(idStr(createdBy));
  if (recipientIds.size > 0) {
    emitToUsers(Array.from(recipientIds), 'meeting:updated', {
      ...payload,
      ...(project ? { projectId: idStr(project) } : {}),
    });
  }
}

/**
 * Returns the set of user ids (as strings) who share at least one project with `userId`,
 * always including `userId` itself. This is the boundary of a user's "workspace":
 * there is no global directory of users — people only see teammates they share a project with.
 */
async function getTeammateIds(userId) {
  const memberships = await ProjectMember.find({ user: userId }).lean();
  const projectIds = memberships.map((m) => m.project);
  const ids = new Set([idStr(userId)]);
  if (projectIds.length > 0) {
    const teamMemberships = await ProjectMember.find({ project: { $in: projectIds } }).lean();
    teamMemberships.forEach((m) => {
      if (m.user) ids.add(idStr(m.user));
    });
  }
  return ids;
}

/**
 * GET /api/meetings
 * List meetings relevant to the authenticated user.
 * Query params: projectId, status, scope ('upcoming' | 'past' | 'all')
 */
exports.getMeetings = async (req, res) => {
  try {
    const memberships = await ProjectMember.find({ user: req.user._id }).lean();
    const projectIds = memberships.map((m) => m.project);

    let baseFilter = {};

    if (req.query.projectId) {
      const isMember = projectIds.some((pid) => idStr(pid) === String(req.query.projectId));
      if (!isMember && !req.user.isSuperAdmin) {
        return res.status(403).json({
          success: false,
          message: 'Access denied: You are not a member of this project',
        });
      }
      baseFilter.project = req.query.projectId;
    } else {
      // Meetings relevant to the user:
      // 1. Created by user
      // 2. User is listed in participants
      // 3. Meeting is linked to one of the user's projects
      // Workspace meetings (project: null) are only visible via 1 or 2 — never to everyone.
      baseFilter = {
        $or: [
          { createdBy: req.user._id },
          { participants: req.user._id },
          { project: { $in: projectIds } },
        ],
      };
    }

    const now = new Date();

    if (req.query.scope === 'upcoming') {
      baseFilter.endTime = { $gte: now };
      baseFilter.status = { $ne: 'cancelled' };
    } else if (req.query.scope === 'past') {
      baseFilter.endTime = { $lt: now };
    }

    if (req.query.status) {
      baseFilter.status = req.query.status;
    }

    const meetings = await Meeting.find(baseFilter)
      .populate('createdBy', 'name email avatar')
      .populate('participants', 'name email avatar')
      .populate('project', 'name color')
      .sort({ startTime: req.query.scope === 'past' ? -1 : 1 })
      .lean();

    const clientUrl = (process.env.CLIENT_URL || '').trim().replace(/\/+$/, '');

    // Dynamically mark ongoing if within time window and normalize meetLink to internal Karyoflow /room/ URL
    const updated = meetings.map((m) => {
      const start = new Date(m.startTime);
      const end = new Date(m.endTime);
      let dynamicStatus = m.status;
      if (m.status === 'scheduled') {
        if (now >= start && now <= end) {
          dynamicStatus = 'ongoing';
        } else if (now > end) {
          dynamicStatus = 'completed';
        }
      }

      let meetLink = m.meetLink || '';
      if (meetLink.includes('mirotalk.com')) {
        try {
          const u = new URL(meetLink);
          let roomId = '';
          if (u.pathname.startsWith('/join/')) {
            roomId = u.pathname.replace('/join/', '');
          } else {
            roomId = u.searchParams.get('room') || '';
          }
          if (roomId) {
            meetLink = clientUrl
              ? `${clientUrl}/room/${encodeURIComponent(roomId)}`
              : `/room/${encodeURIComponent(roomId)}`;
          }
        } catch {}
      }

      return {
        ...m,
        meetLink,
        status: dynamicStatus,
      };
    });

    res.json({ success: true, meetings: updated });
  } catch (err) {
    console.error('Failed to fetch meetings:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch meetings' });
  }
};

/**
 * POST /api/meetings
 * Create a new meeting.
 */
exports.createMeeting = async (req, res) => {
  try {
    const { title, description, project, participants, startTime, endTime, meetLink, agenda } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Meeting title is required' });
    }
    if (!startTime || !endTime) {
      return res.status(400).json({ success: false, message: 'Start and end time are required' });
    }

    if (project && !req.user.isSuperAdmin) {
      const membership = await ProjectMember.exists({ project, user: req.user._id });
      if (!membership) {
        return res.status(403).json({
          success: false,
          message: 'Access denied: You are not a member of this project',
        });
      }
    }

    if (project) {
      const { verifyProjectSubscription } = require('./subscription.controller');
      const subCoverage = await verifyProjectSubscription(project);
      if (!subCoverage.hasActiveSubscription) {
        return res.status(403).json({
          success: false,
          message: 'This project is locked because an active subscription is required to schedule meetings.',
          isProjectLocked: true,
        });
      }
    }

    const clientUrl = (process.env.CLIENT_URL || '').trim().replace(/\/+$/, '');
    const roomPrefix = clientUrl ? `${clientUrl}/room` : '/room';
    let finalLink = (meetLink || '').trim();
    if (!finalLink) {
      const slug = title
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '-')
        .slice(0, 16);
      finalLink = `${roomPrefix}/karyoflow-${slug}-${Date.now().toString(36)}`;
    } else if (finalLink.includes('mirotalk.com')) {
      try {
        const u = new URL(finalLink);
        let roomId = '';
        if (u.pathname.startsWith('/join/')) {
          roomId = u.pathname.replace('/join/', '');
        } else {
          roomId = u.searchParams.get('room') || '';
        }
        if (roomId) {
          finalLink = `${roomPrefix}/${encodeURIComponent(roomId)}`;
        }
      } catch {}
    }

    // Determine final participants list. Invitees must be teammates (share a project with the host);
    // ids outside that boundary are dropped so the API can't be used to invite/notify arbitrary users.
    const teammateIds = await getTeammateIds(req.user._id);
    let finalParticipants = (Array.isArray(participants) ? participants : [])
      .map(idStr)
      .filter((pid, i, arr) => pid && arr.indexOf(pid) === i)
      .filter((pid) => req.user.isSuperAdmin || teammateIds.has(pid));

    // Always include the host
    if (!finalParticipants.some((p) => p && p.toString() === req.user._id.toString())) {
      finalParticipants.push(req.user._id);
    }

    // If meeting is attached to a project, auto-include all project members
    if (project) {
      const pMembers = await ProjectMember.find({ project }).lean();
      pMembers.forEach((pm) => {
        if (pm.user && !finalParticipants.some((p) => p && p.toString() === pm.user.toString())) {
          finalParticipants.push(pm.user);
        }
      });
    } else {
      // Workspace meeting: include the host's teammates (people sharing a project with them).
      // A host with no teammates gets a meeting with just themselves — never every user on the platform.
      teammateIds.forEach((uid) => {
        if (!finalParticipants.some((p) => p && p.toString() === uid)) {
          finalParticipants.push(uid);
        }
      });
    }

    const meeting = await Meeting.create({
      title: title.trim(),
      description: description || '',
      project: project || null,
      createdBy: req.user._id,
      participants: finalParticipants,
      startTime: new Date(startTime),
      endTime: new Date(endTime),
      meetLink: finalLink,
      agenda: Array.isArray(agenda) ? agenda : [],
    });

    const populated = await Meeting.findById(meeting._id)
      .populate('createdBy', 'name email avatar timezone')
      .populate('participants', 'name email avatar timezone')
      .populate('project', 'name color');

    const hostZone = resolveDisplayTimeZone(req.user?.timezone);
    const participantZoneById = new Map();
    if (Array.isArray(populated?.participants)) {
      populated.participants.forEach((p) => {
        if (p && typeof p === 'object' && p._id && p.timezone) {
          participantZoneById.set(p._id.toString(), p.timezone);
        }
      });
    }

    // Notify participants in their local timezone (defaulting to host zone / IST)
    finalParticipants.forEach((uid) => {
      if (uid && uid.toString() !== req.user._id.toString()) {
        const uidStr = uid.toString();
        const targetZone = resolveDisplayTimeZone(participantZoneById.get(uidStr), hostZone);
        createNotification({
          recipient: uid,
          sender: req.user._id,
          type: 'system',
          project: project || undefined,
          text: `scheduled meeting "${meeting.title}" for ${formatDateTimeInZone(meeting.startTime, targetZone)}`,
          meetingTitle: meeting.title,
          meetingStartTime: meeting.startTime,
          meetingEndTime: meeting.endTime,
          meetingLink: meeting.meetLink,
          meetingTimezone: targetZone,
        });
      }
    });

    emitMeetingChange({
      project: meeting.project,
      participants: finalParticipants,
      createdBy: req.user._id,
      action: 'created',
      meetingId: meeting._id,
      actorId: req.user._id,
    });

    res.status(201).json({ success: true, meeting: populated });
  } catch (err) {
    console.error('Failed to create meeting:', err);
    res.status(500).json({ success: false, message: 'Failed to create meeting' });
  }
};

/**
 * GET /api/meetings/teammates
 * Get all teammates in workspace to invite to meetings.
 */
exports.getTeammates = async (req, res) => {
  try {
    const memberships = await ProjectMember.find({ user: req.user._id }).lean();
    const projectIds = memberships.map((m) => m.project);
    const teamMemberships = await ProjectMember.find({ project: { $in: projectIds } })
      .populate('user', 'name email avatar isClockedIn')
      .lean();

    const userMap = new Map();
    teamMemberships.forEach((m) => {
      if (m.user && m.user._id) {
        userMap.set(m.user._id.toString(), m.user);
      }
    });

    // Also include user themselves
    userMap.set(req.user._id.toString(), {
      _id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      avatar: req.user.avatar,
    });

    // No fallback to "all users": someone without teammates only sees themselves.

    res.json({ success: true, teammates: Array.from(userMap.values()) });
  } catch (err) {
    console.error('Failed to get teammates:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch teammates' });
  }
};

/**
 * Helper to determine user access permissions for a meeting.
 * Evaluates host status, project admin role, participation, and workspace membership.
 */
async function getMeetingAccess(meeting, userId, isSuperAdmin) {
  if (isSuperAdmin) {
    return { canView: true, canManage: true, isHost: true };
  }

  const userIdStr = userId.toString();
  const createdById = meeting.createdBy?._id
    ? meeting.createdBy._id.toString()
    : meeting.createdBy?.toString();
  const isHost = Boolean(createdById && createdById === userIdStr);

  // Check if user is in participants list
  const isParticipant = Array.isArray(meeting.participants) &&
    meeting.participants.some((p) => {
      const pid = p?._id ? p._id.toString() : p?.toString();
      return pid === userIdStr;
    });

  let isProjectMember = false;
  let isProjectAdmin = false;

  const projectId = meeting.project?._id
    ? meeting.project._id
    : meeting.project;

  if (projectId) {
    const membership = await ProjectMember.findOne({
      project: projectId,
      user: userId,
    }).lean();

    if (membership) {
      isProjectMember = true;
      if (membership.role === 'admin') {
        isProjectAdmin = true;
      }
    }
  }
  // Workspace-level meetings (no project) are visible only to the host and invited participants.

  const canManage = isHost || isProjectAdmin;
  const canView = isHost || isParticipant || isProjectMember;

  return { canView, canManage, isHost, isParticipant, isProjectAdmin };
}

/**
 * GET /api/meetings/:id
 * Get single meeting details with strict BOLA authorization check.
 */
exports.getMeeting = async (req, res) => {
  try {
    const meeting = await Meeting.findById(req.params.id)
      .populate('createdBy', 'name email avatar')
      .populate('participants', 'name email avatar')
      .populate('project', 'name color');

    if (!meeting) {
      return res.status(404).json({ success: false, message: 'Meeting not found' });
    }

    const access = await getMeetingAccess(meeting, req.user._id, req.user.isSuperAdmin);
    if (!access.canView) {
      return res.status(403).json({
        success: false,
        message: 'Access denied: You do not have permission to view this meeting',
      });
    }

    res.json({ success: true, meeting });
  } catch (err) {
    console.error('Failed to fetch meeting:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch meeting' });
  }
};

/**
 * PATCH /api/meetings/:id
 * Update meeting details or agenda items with role-based BOLA protection.
 */
exports.updateMeeting = async (req, res) => {
  try {
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) {
      return res.status(404).json({ success: false, message: 'Meeting not found' });
    }

    const access = await getMeetingAccess(meeting, req.user._id, req.user.isSuperAdmin);
    if (!access.canView) {
      return res.status(403).json({
        success: false,
        message: 'Access denied: You are not authorized to update this meeting',
      });
    }

    const restrictedFields = ['title', 'description', 'startTime', 'endTime', 'meetLink', 'participants'];
    const hasRestrictedUpdates = restrictedFields.some((field) => req.body[field] !== undefined);

    // Only host, project admin, or super admin can update core meeting configuration
    if (hasRestrictedUpdates && !access.canManage) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only the meeting host or a project admin can modify meeting details or participants',
      });
    }

    // Participants may only be the host's teammates (plus people already on the meeting).
    if (Array.isArray(req.body.participants) && !req.user.isSuperAdmin) {
      const hostId = idStr(meeting.createdBy) || idStr(req.user._id);
      const allowedIds = await getTeammateIds(hostId);
      (meeting.participants || []).forEach((p) => allowedIds.add(idStr(p)));
      req.body.participants = req.body.participants
        .map(idStr)
        .filter((pid, i, arr) => pid && arr.indexOf(pid) === i && allowedIds.has(pid));
    }

    // Apply allowed updates
    const allowed = ['title', 'description', 'startTime', 'endTime', 'meetLink', 'status', 'agenda', 'participants'];
    for (const field of allowed) {
      if (req.body[field] !== undefined) {
        if (field === 'meetLink') {
          let link = String(req.body.meetLink).trim();
          if (link && !link.startsWith('http://') && !link.startsWith('https://') && !link.startsWith('/')) {
            link = `https://${link}`;
          }
          if (/^(javascript|data|vbscript):/i.test(link)) {
            return res.status(400).json({ success: false, message: 'Invalid meeting link URL protocol' });
          }
          meeting.meetLink = link;
        } else {
          meeting[field] = req.body[field];
        }
      }
    }

    await meeting.save();

    const populated = await Meeting.findById(meeting._id)
      .populate('createdBy', 'name email avatar')
      .populate('participants', 'name email avatar')
      .populate('project', 'name color');

    emitMeetingChange({
      project: meeting.project,
      participants: meeting.participants,
      createdBy: meeting.createdBy,
      action: 'updated',
      meetingId: meeting._id,
      actorId: req.user._id,
    });

    res.json({ success: true, meeting: populated });
  } catch (err) {
    console.error('Failed to update meeting:', err);
    res.status(500).json({ success: false, message: 'Failed to update meeting' });
  }
};

/**
 * DELETE /api/meetings/:id
 * Delete / cancel a meeting with strict BOLA authorization check.
 * - Normal host/admin: Soft deletes the meeting (only Super Admin can restore).
 * - Super Admin: Permanently deletes the meeting.
 */
exports.deleteMeeting = async (req, res) => {
  try {
    const isSuperAdmin = Boolean(req.user.isSuperAdmin);
    const meetingQuery = Meeting.findById(req.params.id);
    if (isSuperAdmin) meetingQuery.setOptions({ includeDeleted: true });
    const meeting = await meetingQuery;

    if (!meeting) {
      return res.status(404).json({ success: false, message: 'Meeting not found' });
    }

    const access = await getMeetingAccess(meeting, req.user._id, req.user.isSuperAdmin);
    if (!access.canManage) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only the meeting host or a project admin can delete this meeting',
      });
    }

    if (isSuperAdmin) {
      await Meeting.findByIdAndDelete(req.params.id).setOptions({ includeDeleted: true });
      emitMeetingChange({
        project: meeting.project,
        participants: meeting.participants,
        createdBy: meeting.createdBy,
        action: 'deleted',
        meetingId: meeting._id,
        actorId: req.user._id,
      });
      return res.json({
        success: true,
        permanentlyDeleted: true,
        message: 'Meeting permanently deleted by Super Admin',
      });
    }

    await meeting.softDelete(req.user._id);
    emitMeetingChange({
      project: meeting.project,
      participants: meeting.participants,
      createdBy: meeting.createdBy,
      action: 'deleted',
      meetingId: meeting._id,
      actorId: req.user._id,
    });
    res.json({
      success: true,
      softDeleted: true,
      message: 'Meeting moved to Trash',
    });
  } catch (err) {
    console.error('Failed to delete meeting:', err);
    res.status(500).json({ success: false, message: 'Failed to delete meeting' });
  }
};
