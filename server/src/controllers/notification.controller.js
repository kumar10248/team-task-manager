const Notification = require('../models/Notification');
const ProjectMember = require('../models/ProjectMember');
const ProjectInvitation = require('../models/ProjectInvitation');
const Project = require('../models/Project');
const Task = require('../models/Task');
const User = require('../models/User');
const { shouldHold, isFocusing, endFocus, HOLDABLE_TYPES } = require('../utils/focus');
const { hasEmailProviderConfigured, sendNotificationEmail } = require('../utils/email');
const { resolveDisplayTimeZone, formatDateTimeInZone } = require('../utils/timezone');

/**
 * GET /api/notifications
 * Get paginated notifications for the logged-in user (20 items per chunk by default)
 */
exports.getNotifications = async (req, res) => {
  try {
    // A focus session that ran out without an explicit stop is released now.
    if (req.user.focusUntil && !isFocusing(req.user)) {
      await endFocus(req.user._id);
    }

    const parsedPage = Math.max(1, parseInt(req.query?.page, 10) || 1);
    const parsedLimit = Math.min(50, Math.max(1, parseInt(req.query?.limit, 10) || 20));
    const skip = (parsedPage - 1) * parsedLimit;
    const baseFilter = { recipient: req.user._id, held: { $ne: true } };

    const listQuery = Notification.find(baseFilter)
      .populate('sender', 'name avatar')
      .populate('project', 'name color')
      .populate('invitation', 'status role project')
      .sort({ createdAt: -1 });
    if (skip > 0 && typeof listQuery.skip === 'function') {
      listQuery.skip(skip);
    }

    const [notifications, totalCount, unreadCount, memberships, createdProjects, userInvitations] = await Promise.all([
      listQuery.limit(parsedLimit).lean(),
      Notification.countDocuments(baseFilter),
      Notification.countDocuments({ ...baseFilter, isRead: false }),
      ProjectMember.find({ user: req.user._id }).populate('project', 'name').lean(),
      Project.find({ createdBy: req.user._id }).select('name').lean(),
      ProjectInvitation.find({ user: req.user._id }).select('_id project status').lean(),
    ]);

    // Build joined project IDs and normalized project names
    const joinedProjectIds = new Set();
    const joinedProjectNames = new Set();

    for (const m of memberships) {
      if (m.project) {
        if (typeof m.project === 'object') {
          if (m.project._id) joinedProjectIds.add(m.project._id.toString());
          if (m.project.name) joinedProjectNames.add(m.project.name.trim().toLowerCase());
        } else {
          joinedProjectIds.add(m.project.toString());
        }
      }
    }

    for (const p of createdProjects) {
      if (p._id) joinedProjectIds.add(p._id.toString());
      if (p.name) joinedProjectNames.add(p.name.trim().toLowerCase());
    }

    // Map invitations by ID and by project ID
    const invMap = new Map();
    const projectInvMap = new Map();
    for (const inv of userInvitations) {
      invMap.set(inv._id.toString(), inv.status);
      if (inv.project) {
        projectInvMap.set(inv.project.toString(), inv.status);
      }
      if (inv.status === 'accepted' && inv.project) {
        joinedProjectIds.add(inv.project.toString());
      }
    }

    const enriched = notifications.map((n) => {
      // Find the project id from n.project or n.invitation
      const pid = n.project?._id
        ? n.project._id.toString()
        : (n.project
            ? n.project.toString()
            : (n.invitation?.project?._id
                ? n.invitation.project._id.toString()
                : (n.invitation?.project ? n.invitation.project.toString() : null)));

      const invId = n.invitation?._id
        ? n.invitation._id.toString()
        : (n.invitation ? n.invitation.toString() : null);

      // Check project name from quoted text, e.g. "ReviewCde application"
      const nameMatch = n.text?.match(/"([^"]+)"/);
      const quotedProjectName = nameMatch ? nameMatch[1].trim().toLowerCase() : null;

      const isMember = Boolean(
        (pid && joinedProjectIds.has(pid)) ||
        (quotedProjectName && joinedProjectNames.has(quotedProjectName))
      );

      const invStatus = (invId && invMap.get(invId)) ||
        (pid && projectInvMap.get(pid)) ||
        (typeof n.invitation === 'object' && n.invitation ? n.invitation.status : null);

      const isJoined = Boolean(isMember || invStatus === 'accepted');

      let invitationStatus = 'pending';
      if (isJoined) {
        invitationStatus = 'accepted';
      } else if (invStatus === 'declined') {
        invitationStatus = 'declined';
      } else if (invStatus === 'pending') {
        invitationStatus = 'pending';
      } else if (!n.invitation && !pid) {
        invitationStatus = 'expired';
      }

      // Clean up text if member has joined
      let displayText = n.text;
      if (isJoined && displayText && displayText.includes('Please accept or decline')) {
        displayText = displayText.replace(/\s*Please accept or decline the invitation\.?/gi, '').trim();
      }

      return {
        ...n,
        text: displayText,
        isJoined,
        invitationStatus,
      };
    });

    const hasMore = skip + enriched.length < totalCount;
    res.json({
      success: true,
      notifications: enriched,
      totalCount,
      unreadCount,
      page: parsedPage,
      limit: parsedLimit,
      hasMore,
    });
  } catch (err) {
    console.error('Fetch notifications error:', err);
    res.status(500).json({ success: false, message: 'Server error fetching notifications' });
  }
};

/**
 * PUT /api/notifications/read
 * Mark all or specific notifications as read
 * Body: { notificationIds?: string[] }
 */
exports.markAsRead = async (req, res) => {
  try {
    const { notificationIds } = req.body;
    let query = { recipient: req.user._id, isRead: false, held: { $ne: true } };
    
    if (notificationIds && notificationIds.length > 0) {
      query._id = { $in: notificationIds };
    }

    await Notification.updateMany(query, { isRead: true });

    res.json({ success: true });
  } catch (err) {
    console.error('Mark notifications read error:', err);
    res.status(500).json({ success: false, message: 'Server error marking notifications' });
  }
};

/**
 * Helper function to create a notification (used internally by other controllers)
 */
exports.createNotification = async ({
  recipient,
  sender,
  type,
  project,
  task,
  invitation,
  text,
  meetingTitle,
  meetingStartTime,
  meetingEndTime,
  meetingLink,
  meetingTimezone,
}) => {
  try {
    if (sender && recipient && recipient.toString() === sender.toString()) return; // don't notify self

    let recipientUser = null;
    const needsUserLookup = HOLDABLE_TYPES.has(type) || hasEmailProviderConfigured();
    if (needsUserLookup) {
      try {
        recipientUser = await User.findById(recipient)
          .select('name email focusUntil preferences timezone')
          .lean();
      } catch {
        recipientUser = null;
      }
    }

    const recipientZone = resolveDisplayTimeZone(recipientUser?.timezone, meetingTimezone);
    const notificationText = meetingStartTime && meetingTitle
      ? `scheduled meeting "${meetingTitle}" for ${formatDateTimeInZone(meetingStartTime, recipientZone)}`
      : text;

    const held = HOLDABLE_TYPES.has(type) ? shouldHold(type, recipientUser) : false;
    await Notification.create({ recipient, sender, type, project, task, invitation, text: notificationText, held });

    if (
      !held &&
      recipientUser?.email &&
      recipientUser.preferences?.emailNotifs !== false &&
      hasEmailProviderConfigured()
    ) {
      const safeLookup = (promise) => Promise.resolve(promise).catch(() => null);
      const [senderUser, projectDoc, taskDoc] = await Promise.all([
        sender ? safeLookup(User.findById(sender).select('name email').lean()) : Promise.resolve(null),
        project ? safeLookup(Project.findById(project).select('name').lean()) : Promise.resolve(null),
        task ? safeLookup(Task.findById(task).select('title priority status dueDate').lean()) : Promise.resolve(null),
      ]);

      void sendNotificationEmail({
        to: recipientUser.email,
        name: recipientUser.name,
        type,
        text: notificationText,
        projectId: project,
        taskId: task,
        senderName: senderUser?.name || null,
        senderEmail: senderUser?.email || null,
        projectName: projectDoc?.name || null,
        taskTitle: taskDoc?.title || null,
        taskPriority: taskDoc?.priority || null,
        taskStatus: taskDoc?.status || null,
        taskDueDate: taskDoc?.dueDate || null,
        recipientTimezone: recipientZone,
        meetingTitle: meetingTitle || null,
        meetingStartTime: meetingStartTime || null,
        meetingEndTime: meetingEndTime || null,
        meetingLink: meetingLink || null,
      }).catch((emailErr) => {
        console.error('[Email Service] Failed to send notification email:', emailErr.message);
      });
    }
  } catch (err) {
    console.error('Failed to create notification', err);
  }
};

/**
 * POST /api/notifications/focus  { minutes?, taskId? }
 * Starts (or extends) focus mode for the caller.
 */
exports.startFocus = async (req, res) => {
  try {
    const { clampFocusMinutes } = require('../utils/focus');
    const minutes = clampFocusMinutes(req.body?.minutes);
    const focusUntil = new Date(Date.now() + minutes * 60 * 1000);
    const update = { focusUntil };
    if (req.body?.taskId && /^[a-f0-9]{24}$/i.test(String(req.body.taskId))) update.focusTask = req.body.taskId;
    await User.updateOne({ _id: req.user._id }, { $set: update });
    res.json({ success: true, focusUntil });
  } catch (err) {
    console.error('Start focus error:', err);
    res.status(500).json({ success: false, message: 'Failed to start focus mode' });
  }
};

/**
 * DELETE /api/notifications/focus
 * Ends focus mode and delivers held notifications.
 */
exports.stopFocus = async (req, res) => {
  try {
    const released = await endFocus(req.user._id);
    res.json({ success: true, released });
  } catch (err) {
    console.error('Stop focus error:', err);
    res.status(500).json({ success: false, message: 'Failed to end focus mode' });
  }
};
