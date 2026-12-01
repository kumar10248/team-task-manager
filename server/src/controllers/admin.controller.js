const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/jwt');
const User = require('../models/User');
const Project = require('../models/Project');
const ProjectMember = require('../models/ProjectMember');
const ProjectInvitation = require('../models/ProjectInvitation');
const Task = require('../models/Task');
const Meeting = require('../models/Meeting');
const Cycle = require('../models/Cycle');
const Module = require('../models/Module');
const Doc = require('../models/Doc');
const IntakeTicket = require('../models/IntakeTicket');
const AttendanceLog = require('../models/AttendanceLog');
const ApiActivityLog = require('../models/ApiActivityLog');
const Subscription = require('../models/Subscription');
const Notification = require('../models/Notification');
const { permanentlyDeleteProjectCascade } = require('../utils/projectAccess');

/**
 * Helper: Permanently delete a user and clean up or reassign their references.
 */
async function permanentlyDeleteUserCascade(targetUserId, fallbackOwnerId) {
  // Reassign projects created by this user to another active admin (or Super Admin) to preserve team workspaces
  const ownedProjects = await Project.find({ createdBy: targetUserId }).setOptions({ includeDeleted: true });
  for (const proj of ownedProjects) {
    const otherAdmin = await ProjectMember.findOne({
      project: proj._id,
      user: { $ne: targetUserId },
      role: 'admin',
    });
    if (otherAdmin) {
      proj.createdBy = otherAdmin.user;
    } else if (fallbackOwnerId && fallbackOwnerId.toString() !== targetUserId.toString()) {
      proj.createdBy = fallbackOwnerId;
    }
    await proj.save({ validateBeforeSave: false });
  }

  await Promise.all([
    User.findByIdAndDelete(targetUserId).setOptions({ includeDeleted: true }),
    Subscription.deleteMany({ user: targetUserId }),
    AttendanceLog.deleteMany({ user: targetUserId }),
    ProjectMember.deleteMany({ user: targetUserId }).setOptions({ includeDeleted: true }),
    ProjectInvitation.deleteMany({ $or: [{ user: targetUserId }, { invitedBy: targetUserId }] }).setOptions({ includeDeleted: true }),
    Notification.deleteMany({ $or: [{ recipient: targetUserId }, { sender: targetUserId }] }),
    Task.updateMany({ assignedTo: targetUserId }, { $pull: { assignedTo: targetUserId } }).setOptions({ includeDeleted: true }),
  ]);
}

/**
 * Helper: Count all soft-deleted items across collections (for Trash badge).
 */
async function countTrashItems() {
  const [
    projects,
    tasks,
    meetings,
    cycles,
    modules,
    docs,
    tickets,
    users,
    members,
    invitations,
    commentTasks,
  ] = await Promise.all([
    Project.countDocuments({ isDeleted: true }),
    Task.countDocuments({ isDeleted: true }),
    Meeting.countDocuments({ isDeleted: true }),
    Cycle.countDocuments({ isDeleted: true }),
    Module.countDocuments({ isDeleted: true }),
    Doc.countDocuments({ isDeleted: true }),
    IntakeTicket.countDocuments({ isDeleted: true }),
    User.countDocuments({ isDeleted: true }),
    ProjectMember.countDocuments({ isDeleted: true }),
    ProjectInvitation.countDocuments({ isDeleted: true }),
    Task.aggregate([
      { $match: { 'comments.isDeleted': true } },
      { $unwind: '$comments' },
      { $match: { 'comments.isDeleted': true } },
      { $count: 'count' },
    ]).option({ includeDeleted: true }),
  ]);

  const comments = commentTasks[0]?.count || 0;
  return {
    total: projects + tasks + comments + meetings + cycles + modules + docs + tickets + users + members + invitations,
    byType: {
      project: projects,
      task: tasks,
      comment: comments,
      meeting: meetings,
      cycle: cycles,
      module: modules,
      doc: docs,
      ticket: tickets,
      user: users,
      member: members,
      invitation: invitations,
    },
  };
}

/**
 * GET /api/admin/metrics
 * System-wide business metrics, revenue calculation, subscription breakdown, and trash count
 */
exports.getMetrics = async (req, res) => {
  try {
    const [
      totalUsers,
      totalProjects,
      totalTasks,
      totalMeetings,
      subscriptions,
      trashSummary,
      allUsers,
    ] = await Promise.all([
      User.countDocuments(),
      Project.countDocuments(),
      Task.countDocuments(),
      Meeting.countDocuments(),
      Subscription.find().lean(),
      countTrashItems(),
      User.find().select('name email').setOptions({ includeDeleted: true }).lean(),
    ]);

    const userLookup = {};
    allUsers.forEach((u) => {
      userLookup[u._id.toString()] = u;
    });

    let activeStandard = 0;
    let activePro = 0;
    let activeTotal = 0;
    let trialing = 0;
    let expired = 0;
    let lifetime = 0;

    const allHistory = [];

    subscriptions.forEach((sub) => {
      if (sub.isLifetime) {
        lifetime++;
        activeTotal++;
        if (sub.plan === 'standard') activeStandard++;
        else activePro++;
      } else if (sub.status === 'active') {
        const isNotExpired = !sub.currentPeriodEnd || new Date(sub.currentPeriodEnd) > new Date();
        if (isNotExpired) {
          activeTotal++;
          if (sub.plan === 'standard') activeStandard++;
          else if (sub.plan === 'pro') activePro++;
        } else {
          expired++;
        }
      } else if (sub.status === 'trialing') {
        const isNotExpired = !sub.currentPeriodEnd || new Date(sub.currentPeriodEnd) > new Date();
        if (isNotExpired) trialing++;
        else expired++;
      } else {
        expired++;
      }

      if (Array.isArray(sub.history)) {
        sub.history.forEach((h) => {
          const u = sub.user ? userLookup[sub.user.toString()] : null;
          allHistory.push({
            paymentId: h.paymentId,
            orderId: h.orderId,
            amount: h.amount,
            plan: h.plan,
            paidAt: h.paidAt,
            gateway: h.gateway || 'Razorpay',
            method: (h.paymentMethod || h.method || 'UPI').toUpperCase(),
            userId: sub.user,
            userName: u?.name || 'Unknown User',
            userEmail: u?.email || '',
          });
        });
      }
    });

    const estimatedMRR = (activeStandard * 2000) + (activePro * 3000);

    allHistory.sort((a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime());
    const recentPayments = allHistory.slice(0, 15);

    res.json({
      success: true,
      metrics: {
        totalUsers,
        totalProjects,
        totalTasks,
        totalMeetings,
        estimatedMRR,
        trashCount: trashSummary.total,
        trashByType: trashSummary.byType,
        subscriptions: {
          total: subscriptions.length,
          active: activeTotal,
          activeStandard,
          activePro,
          trialing,
          expired,
          lifetime,
        },
        recentPayments,
      },
    });
  } catch (err) {
    console.error('Admin metrics error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch admin metrics' });
  }
};

/**
 * GET /api/admin/users
 * Searchable, filterable list of all users and their subscription lifecycle
 */
exports.getUsers = async (req, res) => {
  try {
    const { search = '', status = 'all', plan = 'all', page = 1, limit = 50 } = req.query;

    const query = {};
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }

    const users = await User.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .lean();

    const userIds = users.map((u) => u._id);

    const [subs, ownedProjects, memberProjects] = await Promise.all([
      Subscription.find({ user: { $in: userIds } }),
      Project.aggregate([
        { $match: { createdBy: { $in: userIds }, isDeleted: { $ne: true } } },
        { $group: { _id: '$createdBy', count: { $sum: 1 } } },
      ]),
      ProjectMember.aggregate([
        { $match: { user: { $in: userIds }, isDeleted: { $ne: true } } },
        { $group: { _id: '$user', count: { $sum: 1 } } },
      ]),
    ]);

    const subMap = {};
    subs.forEach((s) => {
      subMap[s.user.toString()] = s.toJSON();
    });

    const ownedMap = {};
    ownedProjects.forEach((p) => {
      ownedMap[p._id.toString()] = p.count;
    });

    const memberMap = {};
    memberProjects.forEach((m) => {
      memberMap[m._id.toString()] = m.count;
    });

    let result = users.map((u) => {
      const uid = u._id.toString();
      const sub = subMap[uid] || {
        plan: 'free',
        status: 'trialing',
        amount: 0,
        isLifetime: false,
        daysRemaining: 14,
        isActive: true,
      };

      return {
        _id: u._id,
        name: u.name,
        email: u.email,
        avatar: u.avatar,
        isActive: u.isActive !== false,
        isSuperAdmin: Boolean(u.isSuperAdmin),
        isClockedIn: Boolean(u.isClockedIn),
        lastLogin: u.lastLogin || null,
        lastClockIn: u.lastClockIn || null,
        lastClockOut: u.lastClockOut || null,
        projectAddPrivacy: u.projectAddPrivacy || 'anyone',
        createdAt: u.createdAt,
        subscription: sub,
        ownedProjectsCount: ownedMap[uid] || 0,
        memberProjectsCount: memberMap[uid] || 0,
      };
    });

    if (status !== 'all') {
      result = result.filter((u) => {
        if (status === 'lifetime') return u.subscription.isLifetime;
        if (status === 'active') return u.subscription.status === 'active';
        if (status === 'trialing') return u.subscription.status === 'trialing';
        if (status === 'expired') return u.subscription.status === 'expired';
        if (status === 'suspended') return u.isActive === false;
        return true;
      });
    }

    if (plan !== 'all') {
      result = result.filter((u) => u.subscription.plan === plan);
    }

    const totalCount = await User.countDocuments(query);

    res.json({
      success: true,
      users: result,
      totalCount,
      page: Number(page),
      limit: Number(limit),
    });
  } catch (err) {
    console.error('Admin getUsers error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch users' });
  }
};

/**
 * GET /api/admin/users/:id
 * Full comprehensive view of a user account for Super Admin:
 * Profile, Subscription & full history, Projects & Roles, Tasks, Attendance logs, Meetings, Invitations
 */
exports.getUserDetails = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID' });
    }

    const user = await User.findById(id)
      .setOptions({ includeDeleted: true })
      .populate('deletedBy', 'name email')
      .lean();

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const [
      subscriptionDoc,
      memberships,
      ownedProjects,
      assignedTasks,
      createdTasksCount,
      attendanceLogs,
      meetings,
      pendingInvitations,
    ] = await Promise.all([
      Subscription.findOne({ user: id }),
      ProjectMember.find({ user: id })
        .populate({ path: 'project', select: 'name color status dueDate createdBy createdAt isDeleted' })
        .sort({ joinedAt: -1 })
        .lean(),
      Project.find({ createdBy: id }).setOptions({ includeDeleted: true }).sort({ createdAt: -1 }).lean(),
      Task.find({ assignedTo: id })
        .populate('project', 'name color')
        .sort({ updatedAt: -1 })
        .limit(25)
        .lean(),
      Task.countDocuments({ createdBy: id }),
      AttendanceLog.find({ user: id }).sort({ clockIn: -1 }).limit(25).lean(),
      Meeting.find({ $or: [{ createdBy: id }, { participants: id }] })
        .populate('project', 'name color')
        .sort({ startTime: -1 })
        .limit(15)
        .lean(),
      ProjectInvitation.find({ user: id, status: 'pending' })
        .populate('project', 'name color')
        .populate('invitedBy', 'name email')
        .lean(),
    ]);

    const subscription = subscriptionDoc
      ? subscriptionDoc.toJSON()
      : {
          plan: 'free',
          status: 'trialing',
          amount: 0,
          currency: 'INR',
          isLifetime: false,
          daysRemaining: 14,
          isActive: true,
          history: [],
        };

    const totalWorkedMinutes = attendanceLogs.reduce((acc, log) => acc + (log.durationMinutes || 0), 0);

    // Task status breakdown across all assigned tasks
    const taskStatsAgg = await Task.aggregate([
      { $match: { assignedTo: new mongoose.Types.ObjectId(id), isDeleted: { $ne: true } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const taskBreakdown = { total: 0, backlog: 0, todo: 0, in_progress: 0, in_review: 0, done: 0, canceled: 0 };
    taskStatsAgg.forEach(({ _id, count }) => {
      taskBreakdown[_id] = count;
      taskBreakdown.total += count;
    });

    res.json({
      success: true,
      account: {
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          avatar: user.avatar,
          isActive: user.isActive !== false,
          isSuperAdmin: Boolean(user.isSuperAdmin),
          isDeleted: Boolean(user.isDeleted),
          deletedAt: user.deletedAt || null,
          deletedBy: user.deletedBy || null,
          projectAddPrivacy: user.projectAddPrivacy || 'anyone',
          isClockedIn: Boolean(user.isClockedIn),
          lastClockIn: user.lastClockIn || null,
          lastClockOut: user.lastClockOut || null,
          lastLogin: user.lastLogin || null,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        },
        subscription,
        projects: {
          owned: ownedProjects,
          memberships: memberships.filter((m) => m.project),
        },
        tasks: {
          breakdown: taskBreakdown,
          createdCount: createdTasksCount,
          recentAssigned: assignedTasks.map((t) => ({
            _id: t._id,
            title: t.title,
            status: t.status,
            priority: t.priority,
            dueDate: t.dueDate,
            project: t.project,
            updatedAt: t.updatedAt,
          })),
        },
        attendance: {
          totalLogs: attendanceLogs.length,
          totalWorkedMinutes,
          logs: attendanceLogs,
        },
        meetings,
        pendingInvitations: pendingInvitations.filter((inv) => inv.project),
      },
    });
  } catch (err) {
    console.error('Admin getUserDetails error:', err);
    res.status(500).json({ success: false, message: 'Failed to load full user account details' });
  }
};

/**
 * PATCH /api/admin/users/:id/status
 * Activate or suspend/deactivate a user account.
 */
exports.toggleUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (id.toString() === req.user._id.toString() && !isActive) {
      return res.status(400).json({
        success: false,
        message: 'You cannot deactivate your own active Super Admin account.',
      });
    }

    const updatePayload = { isActive: Boolean(isActive) };
    if (Boolean(isActive)) {
      updatePayload.failedLoginAttempts = 0;
      updatePayload.lockUntil = null;
      updatePayload.lastFailedLoginAt = null;
    }

    const user = await User.findByIdAndUpdate(
      id,
      updatePayload,
      { new: true }
    );
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    res.json({
      success: true,
      message: `Account for ${user.name} has been ${user.isActive ? 'activated' : 'suspended'}.`,
      user: user.toPublicJSON(),
    });
  } catch (err) {
    console.error('toggleUserStatus error:', err);
    res.status(500).json({ success: false, message: 'Failed to update account status' });
  }
};

/**
 * DELETE /api/admin/users/:id
 * Permanently delete a user account (Super Admin action = permanent delete).
 */
exports.deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (id.toString() === req.user._id.toString()) {
      return res.status(400).json({
        success: false,
        message: 'For security, you cannot delete your own Super Admin account.',
      });
    }

    const targetUser = await User.findById(id).setOptions({ includeDeleted: true });
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (targetUser.isSuperAdmin) {
      const superAdminCount = await User.countDocuments({ isSuperAdmin: true });
      if (superAdminCount <= 1) {
        return res.status(400).json({
          success: false,
          message: 'Cannot delete the last remaining Super Admin.',
        });
      }
    }

    const userName = targetUser.name;
    await permanentlyDeleteUserCascade(id, req.user._id);

    res.json({
      success: true,
      permanentlyDeleted: true,
      message: `User "${userName}" was permanently deleted by Super Admin.`,
    });
  } catch (err) {
    console.error('Admin deleteUser error:', err);
    res.status(500).json({ success: false, message: 'Failed to delete user permanently' });
  }
};

/**
 * PATCH /api/admin/users/:id/subscription
 * Full customizable subscription & access control:
 * Supports exact custom days (`custom_access`), lifetime VIP, trial extensions, plan sets, expiration, resets.
 */
exports.updateUserSubscription = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      action,
      plan,
      status,
      days = 14,
      mode = 'set_from_now',
      isLifetime = false,
      note = '',
    } = req.body;

    const user = await User.findById(id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const existingSub = await Subscription.findOne({ user: user._id });
    const now = new Date();
    let update = {};
    let notifyText = '';

    switch (action) {
      case 'custom_access': {
        const targetPlan = ['free', 'standard', 'pro'].includes(plan) ? plan : (existingSub?.plan || 'pro');
        const targetStatus = ['active', 'trialing', 'expired', 'cancelled'].includes(status)
          ? status
          : (targetPlan === 'free' ? 'trialing' : 'active');
        const price = targetPlan === 'pro' ? 3000 : targetPlan === 'standard' ? 2000 : 0;

        if (isLifetime) {
          update = {
            user: user._id,
            plan: targetPlan === 'free' ? 'pro' : targetPlan,
            status: 'active',
            amount: price || 3000,
            currency: 'INR',
            isLifetime: true,
            currentPeriodStart: now,
            currentPeriodEnd: null,
            cancelAtPeriodEnd: false,
            $push: {
              history: {
                paymentId: `admin_lifetime_${Date.now()}`,
                orderId: `admin_custom_${Date.now()}`,
                amount: 0,
                plan: `${(targetPlan === 'free' ? 'Pro' : targetPlan.toUpperCase())} (Lifetime VIP)`,
                paidAt: now,
                gateway: 'Admin Panel',
                method: 'custom_access',
                paymentMethod: note ? note.trim().slice(0, 60) : 'Super Admin Lifetime',
              },
            },
          };
          notifyText = `Super Admin granted you Lifetime ${targetPlan === 'free' ? 'Pro' : targetPlan.toUpperCase()} access!`;
          break;
        }

        if (targetStatus === 'expired' || targetStatus === 'cancelled') {
          update = {
            user: user._id,
            plan: targetPlan,
            status: targetStatus,
            isLifetime: false,
            currentPeriodEnd: new Date(now.getTime() - 24 * 60 * 60 * 1000),
          };
          notifyText = `Your subscription status was updated to ${targetStatus} by Super Admin.`;
          break;
        }

        const customDays = Number(days);
        if (!Number.isFinite(customDays) || customDays < 1 || customDays > 36500) {
          return res.status(400).json({
            success: false,
            message: 'Custom days must be a valid number between 1 and 36,500 (100 years).',
          });
        }

        const baseDate =
          mode === 'add_days' && existingSub?.currentPeriodEnd && new Date(existingSub.currentPeriodEnd) > now
            ? new Date(existingSub.currentPeriodEnd)
            : now;

        const periodEnd = new Date(baseDate.getTime() + customDays * 24 * 60 * 60 * 1000);
        const planLabel = targetPlan === 'pro' ? 'Pro Plan' : targetPlan === 'standard' ? 'Standard Plan' : 'Free Trial';

        update = {
          user: user._id,
          plan: targetPlan,
          status: targetStatus,
          amount: price,
          currency: 'INR',
          isLifetime: false,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          cancelAtPeriodEnd: false,
          $push: {
            history: {
              paymentId: `admin_days_${customDays}_${Date.now()}`,
              orderId: `admin_custom_${Date.now()}`,
              amount: 0,
              plan: `${planLabel} (${customDays}d ${mode === 'add_days' ? 'added' : 'custom'})`,
              paidAt: now,
              gateway: 'Admin Panel',
              method: 'custom_days',
              paymentMethod: note ? note.trim().slice(0, 60) : `${customDays} Days Grant`,
            },
          },
        };
        notifyText = `Super Admin granted you ${customDays} days of ${planLabel} access (valid until ${periodEnd.toLocaleDateString('en-IN')}).`;
        break;
      }

      case 'grant_lifetime':
        update = {
          user: user._id,
          plan: 'pro',
          status: 'active',
          amount: 3000,
          currency: 'INR',
          isLifetime: true,
          currentPeriodStart: now,
          currentPeriodEnd: null,
          cancelAtPeriodEnd: false,
          $push: {
            history: {
              paymentId: `vip_grant_${Date.now()}`,
              orderId: `admin_override_${Date.now()}`,
              amount: 0,
              plan: 'Pro (Lifetime VIP)',
              paidAt: now,
              gateway: 'Admin Panel',
              method: 'admin_override',
              paymentMethod: 'Manual Grant',
            },
          },
        };
        notifyText = 'Super Admin granted you Lifetime Pro VIP access!';
        break;

      case 'extend_trial': {
        const customDays = Math.max(1, Number(days) || 14);
        const baseDate = existingSub?.currentPeriodEnd && new Date(existingSub.currentPeriodEnd) > now
          ? new Date(existingSub.currentPeriodEnd)
          : now;
        const newEnd = new Date(baseDate.getTime() + customDays * 24 * 60 * 60 * 1000);

        update = {
          user: user._id,
          status: 'trialing',
          isLifetime: false,
          currentPeriodEnd: newEnd,
        };
        notifyText = `Super Admin extended your trial by ${customDays} days.`;
        break;
      }

      case 'set_plan': {
        const targetPlan = plan || 'pro';
        const customDays = Math.max(1, Number(days) || 30);
        const price = targetPlan === 'pro' ? 3000 : (targetPlan === 'standard' ? 2000 : 0);
        const targetStatus = status && ['active', 'trialing'].includes(status) ? status : (targetPlan === 'free' ? 'trialing' : 'active');
        const periodEnd = new Date(now.getTime() + customDays * 24 * 60 * 60 * 1000);

        update = {
          user: user._id,
          plan: targetPlan,
          status: targetStatus,
          amount: price,
          currency: 'INR',
          isLifetime: false,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          cancelAtPeriodEnd: false,
          $push: {
            history: {
              paymentId: `admin_plan_set_${Date.now()}`,
              orderId: `admin_set_${Date.now()}`,
              amount: price,
              plan: `${targetPlan === 'pro' ? 'Pro Plan' : targetPlan === 'standard' ? 'Standard Plan' : 'Free Trial'} (${customDays}d)`,
              paidAt: now,
              gateway: 'Admin Panel',
              method: 'admin_override',
              paymentMethod: note ? note.trim().slice(0, 60) : `${customDays}d Override`,
            },
          },
        };
        notifyText = `Super Admin set your plan to ${targetPlan.toUpperCase()} for ${customDays} days.`;
        break;
      }

      case 'expire':
        update = {
          user: user._id,
          status: 'expired',
          isLifetime: false,
          currentPeriodEnd: new Date(now.getTime() - 24 * 60 * 60 * 1000),
        };
        break;

      case 'reset_trial': {
        const customDays = Math.max(1, Number(days) || 14);
        update = {
          user: user._id,
          plan: 'free',
          status: 'trialing',
          amount: 0,
          isLifetime: false,
          currentPeriodStart: now,
          currentPeriodEnd: new Date(now.getTime() + customDays * 24 * 60 * 60 * 1000),
        };
        break;
      }

      default:
        return res.status(400).json({ success: false, message: 'Invalid action provided' });
    }

    const updated = await Subscription.findOneAndUpdate(
      { user: user._id },
      update,
      { upsert: true, new: true }
    );

    if (notifyText && req.user._id.toString() !== user._id.toString()) {
      try {
        await require('./notification.controller').createNotification({
          recipient: user._id,
          sender: req.user._id,
          type: 'system',
          text: notifyText,
        });
      } catch {}
    }

    res.json({
      success: true,
      message: `Successfully updated subscription for ${user.name}!`,
      subscription: updated,
    });
  } catch (err) {
    console.error('updateUserSubscription error:', err);
    res.status(500).json({ success: false, message: 'Failed to update user subscription' });
  }
};

/**
 * PATCH /api/admin/users/:id/role
 * Toggle Super Admin privileges for a user with safeguards against demoting the last super admin.
 */
exports.toggleSuperAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const { isSuperAdmin } = req.body;

    if (!isSuperAdmin) {
      const targetUser = await User.findById(id);
      if (!targetUser) return res.status(404).json({ success: false, message: 'User not found' });

      if (targetUser.isSuperAdmin) {
        const superAdminCount = await User.countDocuments({ isSuperAdmin: true });
        if (superAdminCount <= 1) {
          return res.status(400).json({
            success: false,
            message: 'Cannot demote the last remaining Super Admin in the system.',
          });
        }

        if (id.toString() === req.user._id.toString()) {
          return res.status(400).json({
            success: false,
            message: 'For security, you cannot remove your own Super Admin privileges.',
          });
        }
      }
    }

    const user = await User.findByIdAndUpdate(
      id,
      { isSuperAdmin: Boolean(isSuperAdmin) },
      { new: true }
    );

    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    res.json({
      success: true,
      message: `User ${user.name} is now ${isSuperAdmin ? 'a Super Admin' : 'a regular user'}.`,
      user: typeof user.toPublicJSON === 'function' ? user.toPublicJSON() : user,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update user role' });
  }
};

/**
 * GET /api/admin/projects
 * List all active projects across the platform with creator details, member counts, and task stats
 */
exports.getProjects = async (req, res) => {
  try {
    const projects = await Project.find()
      .populate('createdBy', 'name email avatar')
      .sort({ createdAt: -1 })
      .lean();

    const projectIds = projects.map((p) => p._id);

    const [memberCounts, taskStats] = await Promise.all([
      ProjectMember.aggregate([
        { $match: { project: { $in: projectIds }, isDeleted: { $ne: true } } },
        { $group: { _id: '$project', count: { $sum: 1 } } },
      ]),
      Task.aggregate([
        { $match: { project: { $in: projectIds }, isDeleted: { $ne: true } } },
        {
          $group: {
            _id: { project: '$project', status: '$status' },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const memberMap = {};
    memberCounts.forEach((m) => {
      memberMap[m._id.toString()] = m.count;
    });

    const taskMap = {};
    taskStats.forEach(({ _id, count }) => {
      const pid = _id.project.toString();
      if (!taskMap[pid]) taskMap[pid] = { total: 0, done: 0 };
      taskMap[pid].total += count;
      if (_id.status === 'done') taskMap[pid].done += count;
    });

    const result = projects.map((p) => {
      const pid = p._id.toString();
      return {
        ...p,
        memberCount: memberMap[pid] || 1,
        taskStats: taskMap[pid] || { total: 0, done: 0 },
      };
    });

    res.json({ success: true, projects: result });
  } catch (err) {
    console.error('Admin getProjects error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch projects' });
  }
};

/**
 * DELETE /api/admin/projects/:id
 * Super Admin permanently deletes a workspace and all its child resources.
 */
exports.deleteProjectPermanently = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id).setOptions({ includeDeleted: true });
    if (!project) {
      return res.status(404).json({ success: false, message: 'Project not found' });
    }

    const name = project.name;
    await permanentlyDeleteProjectCascade(req.params.id);

    res.json({
      success: true,
      permanentlyDeleted: true,
      message: `Project "${name}" and all its tasks, docs, and members were permanently deleted.`,
    });
  } catch (err) {
    console.error('Admin permanent delete project error:', err);
    res.status(500).json({ success: false, message: 'Failed to permanently delete project' });
  }
};

/**
 * GET /api/admin/trash
 * List all soft-deleted items across the entire platform. ONLY Super Admin.
 */
exports.getTrashItems = async (req, res) => {
  try {
    const { type = 'all' } = req.query;

    const [
      projects,
      tasks,
      meetings,
      cycles,
      modules,
      docs,
      tickets,
      users,
      members,
      invitations,
      tasksWithDeletedComments,
    ] = await Promise.all([
      type === 'all' || type === 'project'
        ? Project.find({ isDeleted: true })
            .populate('createdBy', 'name email')
            .populate('deletedBy', 'name email avatar')
            .lean()
        : [],
      type === 'all' || type === 'task'
        ? Task.find({ isDeleted: true })
            .populate('project', 'name color')
            .populate('createdBy', 'name email')
            .populate('deletedBy', 'name email avatar')
            .lean()
        : [],
      type === 'all' || type === 'meeting'
        ? Meeting.find({ isDeleted: true })
            .populate('project', 'name color')
            .populate('createdBy', 'name email')
            .populate('deletedBy', 'name email avatar')
            .lean()
        : [],
      type === 'all' || type === 'cycle'
        ? Cycle.find({ isDeleted: true })
            .populate('project', 'name color')
            .populate('deletedBy', 'name email avatar')
            .lean()
        : [],
      type === 'all' || type === 'module'
        ? Module.find({ isDeleted: true })
            .populate('project', 'name color')
            .populate('deletedBy', 'name email avatar')
            .lean()
        : [],
      type === 'all' || type === 'doc'
        ? Doc.find({ isDeleted: true })
            .populate('project', 'name color')
            .populate('createdBy', 'name email')
            .populate('deletedBy', 'name email avatar')
            .lean()
        : [],
      type === 'all' || type === 'ticket'
        ? IntakeTicket.find({ isDeleted: true })
            .populate('project', 'name color')
            .populate('deletedBy', 'name email avatar')
            .lean()
        : [],
      type === 'all' || type === 'user'
        ? User.find({ isDeleted: true })
            .populate('deletedBy', 'name email avatar')
            .lean()
        : [],
      type === 'all' || type === 'member'
        ? ProjectMember.find({ isDeleted: true })
            .populate('user', 'name email avatar')
            .populate('project', 'name color')
            .populate('deletedBy', 'name email avatar')
            .lean()
        : [],
      type === 'all' || type === 'invitation'
        ? ProjectInvitation.find({ isDeleted: true })
            .populate('user', 'name email')
            .populate('project', 'name color')
            .populate('deletedBy', 'name email avatar')
            .lean()
        : [],
      type === 'all' || type === 'comment'
        ? Task.find({ 'comments.isDeleted': true })
            .setOptions({ includeDeleted: true })
            .populate('project', 'name color')
            .populate('comments.user', 'name email')
            .populate('comments.deletedBy', 'name email avatar')
            .lean()
        : [],
    ]);

    const items = [];

    projects.forEach((p) => {
      items.push({
        _id: p._id,
        type: 'project',
        title: p.name,
        subtitle: p.description || `Owner: ${p.createdBy?.name || 'Unknown'}`,
        projectName: p.name,
        deletedAt: p.deletedAt || p.updatedAt,
        deletedBy: p.deletedBy || null,
      });
    });

    tasks.forEach((t) => {
      items.push({
        _id: t._id,
        type: 'task',
        title: t.title,
        subtitle: `Status: ${t.status} • Priority: ${t.priority}`,
        projectName: t.project?.name || 'Project',
        deletedAt: t.deletedAt || t.updatedAt,
        deletedBy: t.deletedBy || null,
      });
    });

    tasksWithDeletedComments.forEach((t) => {
      (t.comments || []).forEach((c) => {
        if (c.isDeleted) {
          items.push({
            _id: c._id,
            parentId: t._id,
            type: 'comment',
            title: c.text?.slice(0, 100) || '(Comment)',
            subtitle: `On task "${t.title}" by ${c.user?.name || 'Member'}`,
            projectName: t.project?.name || 'Project',
            deletedAt: c.deletedAt || t.updatedAt,
            deletedBy: c.deletedBy || null,
          });
        }
      });
    });

    meetings.forEach((m) => {
      items.push({
        _id: m._id,
        type: 'meeting',
        title: m.title,
        subtitle: `Host: ${m.createdBy?.name || 'Unknown'} • ${new Date(m.startTime).toLocaleDateString()}`,
        projectName: m.project?.name || 'Workspace Sync',
        deletedAt: m.deletedAt || m.updatedAt,
        deletedBy: m.deletedBy || null,
      });
    });

    cycles.forEach((c) => {
      items.push({
        _id: c._id,
        type: 'cycle',
        title: c.name,
        subtitle: `Sprint (${c.status})`,
        projectName: c.project?.name || 'Project',
        deletedAt: c.deletedAt || c.updatedAt,
        deletedBy: c.deletedBy || null,
      });
    });

    modules.forEach((m) => {
      items.push({
        _id: m._id,
        type: 'module',
        title: m.name,
        subtitle: `Module (${m.status})`,
        projectName: m.project?.name || 'Project',
        deletedAt: m.deletedAt || m.updatedAt,
        deletedBy: m.deletedBy || null,
      });
    });

    docs.forEach((d) => {
      items.push({
        _id: d._id,
        type: 'doc',
        title: d.title,
        subtitle: `Author: ${d.createdBy?.name || 'Unknown'}`,
        projectName: d.project?.name || 'Project',
        deletedAt: d.deletedAt || d.updatedAt,
        deletedBy: d.deletedBy || null,
      });
    });

    tickets.forEach((tk) => {
      items.push({
        _id: tk._id,
        type: 'ticket',
        title: tk.title,
        subtitle: `From: ${tk.clientName} (${tk.clientEmail})`,
        projectName: tk.project?.name || 'Project',
        deletedAt: tk.deletedAt || tk.updatedAt,
        deletedBy: tk.deletedBy || null,
      });
    });

    users.forEach((u) => {
      items.push({
        _id: u._id,
        type: 'user',
        title: u.name,
        subtitle: u.email,
        projectName: 'User Account',
        deletedAt: u.deletedAt || u.updatedAt,
        deletedBy: u.deletedBy || null,
      });
    });

    members.forEach((mem) => {
      items.push({
        _id: mem._id,
        type: 'member',
        title: mem.user?.name || 'Removed Member',
        subtitle: `${mem.user?.email || ''} • Role: ${mem.role}`,
        projectName: mem.project?.name || 'Project',
        deletedAt: mem.deletedAt || mem.updatedAt,
        deletedBy: mem.deletedBy || null,
      });
    });

    invitations.forEach((inv) => {
      items.push({
        _id: inv._id,
        type: 'invitation',
        title: `Invite for ${inv.user?.name || 'User'}`,
        subtitle: `${inv.user?.email || ''} • Role: ${inv.role}`,
        projectName: inv.project?.name || 'Project',
        deletedAt: inv.deletedAt || inv.updatedAt,
        deletedBy: inv.deletedBy || null,
      });
    });

    items.sort((a, b) => new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime());
    const summary = await countTrashItems();

    res.json({
      success: true,
      items,
      summary,
    });
  } catch (err) {
    console.error('Admin getTrashItems error:', err);
    res.status(500).json({ success: false, message: 'Failed to load soft-deleted items' });
  }
};

/**
 * POST /api/admin/trash/:type/:id/restore
 * Restore a soft-deleted item. ONLY Super Admin has permission.
 */
exports.restoreTrashItem = async (req, res) => {
  try {
    const { type, id } = req.params;

    const modelMap = {
      project: Project,
      task: Task,
      meeting: Meeting,
      cycle: Cycle,
      module: Module,
      doc: Doc,
      ticket: IntakeTicket,
      user: User,
      member: ProjectMember,
      invitation: ProjectInvitation,
    };

    if (type === 'comment') {
      const task = await Task.findOne({ 'comments._id': id }).setOptions({ includeDeleted: true });
      if (!task) return res.status(404).json({ success: false, message: 'Deleted comment not found' });

      const comment = task.comments.id(id);
      if (!comment || !comment.isDeleted) {
        return res.status(404).json({ success: false, message: 'Deleted comment not found' });
      }

      comment.isDeleted = false;
      comment.deletedAt = null;
      comment.deletedBy = null;
      await task.save({ validateBeforeSave: false });

      return res.json({ success: true, message: 'Comment restored successfully' });
    }

    const Model = modelMap[type];
    if (!Model) {
      return res.status(400).json({ success: false, message: `Unsupported trash item type: ${type}` });
    }

    const doc = await Model.findOne({ _id: id, isDeleted: true });
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Soft-deleted item not found' });
    }

    doc.isDeleted = false;
    doc.deletedAt = null;
    doc.deletedBy = null;
    if (type === 'user') {
      doc.isActive = true;
    }
    await doc.save({ validateBeforeSave: false });

    res.json({
      success: true,
      message: `${type.charAt(0).toUpperCase() + type.slice(1)} restored successfully!`,
    });
  } catch (err) {
    console.error('Admin restoreTrashItem error:', err);
    res.status(500).json({ success: false, message: 'Failed to restore item' });
  }
};

/**
 * DELETE /api/admin/trash/:type/:id
 * Permanently delete a soft-deleted item forever. ONLY Super Admin.
 */
exports.permanentDeleteTrashItem = async (req, res) => {
  try {
    const { type, id } = req.params;

    if (type === 'project') {
      const exists = await Project.findById(id).setOptions({ includeDeleted: true });
      if (!exists) return res.status(404).json({ success: false, message: 'Project not found' });
      await permanentlyDeleteProjectCascade(id);
      return res.json({ success: true, message: 'Project permanently deleted forever.' });
    }

    if (type === 'user') {
      const exists = await User.findById(id).setOptions({ includeDeleted: true });
      if (!exists) return res.status(404).json({ success: false, message: 'User not found' });
      await permanentlyDeleteUserCascade(id, req.user._id);
      return res.json({ success: true, message: 'User permanently deleted forever.' });
    }

    if (type === 'comment') {
      const task = await Task.findOne({ 'comments._id': id }).setOptions({ includeDeleted: true });
      if (!task) return res.status(404).json({ success: false, message: 'Comment not found' });
      const comment = task.comments.id(id);
      if (!comment) return res.status(404).json({ success: false, message: 'Comment not found' });
      comment.deleteOne();
      await task.save({ validateBeforeSave: false });
      return res.json({ success: true, message: 'Comment permanently deleted forever.' });
    }

    if (type === 'task') {
      const deleted = await Task.findByIdAndDelete(id).setOptions({ includeDeleted: true });
      if (!deleted) return res.status(404).json({ success: false, message: 'Task not found' });
      await IntakeTicket.updateMany({ convertedToTask: id }, { $set: { convertedToTask: null } }).setOptions({ includeDeleted: true });
      return res.json({ success: true, message: 'Task permanently deleted forever.' });
    }

    if (type === 'cycle') {
      const deleted = await Cycle.findByIdAndDelete(id).setOptions({ includeDeleted: true });
      if (!deleted) return res.status(404).json({ success: false, message: 'Cycle not found' });
      await Task.updateMany({ cycle: id }, { $set: { cycle: null } }).setOptions({ includeDeleted: true });
      return res.json({ success: true, message: 'Cycle permanently deleted forever.' });
    }

    if (type === 'module') {
      const deleted = await Module.findByIdAndDelete(id).setOptions({ includeDeleted: true });
      if (!deleted) return res.status(404).json({ success: false, message: 'Module not found' });
      await Task.updateMany({ module: id }, { $set: { module: null } }).setOptions({ includeDeleted: true });
      return res.json({ success: true, message: 'Module permanently deleted forever.' });
    }

    const simpleModelMap = {
      meeting: Meeting,
      doc: Doc,
      ticket: IntakeTicket,
      member: ProjectMember,
      invitation: ProjectInvitation,
    };

    const Model = simpleModelMap[type];
    if (!Model) {
      return res.status(400).json({ success: false, message: `Unsupported trash item type: ${type}` });
    }

    const deleted = await Model.findByIdAndDelete(id).setOptions({ includeDeleted: true });
    if (!deleted) return res.status(404).json({ success: false, message: 'Item not found' });

    res.json({
      success: true,
      message: `${type.charAt(0).toUpperCase() + type.slice(1)} permanently deleted forever.`,
    });
  } catch (err) {
    console.error('Admin permanentDeleteTrashItem error:', err);
    res.status(500).json({ success: false, message: 'Failed to permanently delete item' });
  }
};

/**
 * POST /api/admin/users/:id/impersonate
 * Allows a Super Admin to open and experience the live app as if logged in as target user.
 * Issues a cryptographically signed JWT carrying both `id` (target user) and `impersonatedBy` (Super Admin).
 */
exports.impersonateUser = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID' });
    }

    const targetUser = await User.findById(id).setOptions({ includeDeleted: true });
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const superAdmin = req.impersonator || req.user;
    if (!superAdmin || !superAdmin.isSuperAdmin) {
      return res.status(403).json({ success: false, message: 'Super Admin access required' });
    }

    const token = jwt.sign(
      {
        id: targetUser._id,
        impersonatedBy: superAdmin._id,
      },
      JWT_SECRET,
      { expiresIn: '4h' }
    );

    const isProduction = process.env.NODE_ENV === 'production';
    res.cookie('token', token, {
      expires: new Date(Date.now() + 4 * 60 * 60 * 1000),
      maxAge: 4 * 60 * 60 * 1000,
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? (process.env.COOKIE_SAMESITE || 'none') : 'lax',
      path: '/',
    });

    res.json({
      success: true,
      message: `Now viewing full account as ${targetUser.name}`,
      token,
      user: targetUser.toPublicJSON(),
      impersonator: {
        _id: superAdmin._id,
        name: superAdmin.name,
        email: superAdmin.email,
      },
    });
  } catch (err) {
    console.error('Admin impersonateUser error:', err);
    res.status(500).json({ success: false, message: 'Failed to open live user view' });
  }
};

/**
 * GET /api/admin/activity
 * Lists every recorded API request with IP address, user, method, path, status, and duration.
 * Query: ?search=...&method=GET|POST|...&status=2xx|4xx|5xx&userId=...&page=1&limit=50
 */
exports.getApiActivity = async (req, res) => {
  try {
    const {
      search = '',
      method = 'ALL',
      status = 'all',
      userId = '',
      page = 1,
      limit = 50,
    } = req.query;

    const filter = {};

    if (method && method !== 'ALL') {
      filter.method = String(method).toUpperCase();
    }

    if (status === '2xx') {
      filter.statusCode = { $gte: 200, $lt: 300 };
    } else if (status === '4xx') {
      filter.statusCode = { $gte: 400, $lt: 500 };
    } else if (status === '5xx') {
      filter.statusCode = { $gte: 500 };
    }

    if (userId && mongoose.Types.ObjectId.isValid(String(userId))) {
      filter.user = userId;
    }

    const q = String(search || '').trim();
    if (q) {
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { path: regex },
        { ip: regex },
        { userName: regex },
        { userEmail: regex },
        { outcomeMessage: regex },
      ];
    }

    const parsedPage = Math.max(1, parseInt(page, 10) || 1);
    const parsedLimit = Math.min(150, Math.max(10, parseInt(limit, 10) || 50));
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [logs, totalCount, totalLast24h, uniqueIps24h, errorsLast24h] = await Promise.all([
      ApiActivityLog.find(filter)
        .populate('user', 'name email avatar isSuperAdmin')
        .populate('impersonatedBy', 'name email')
        .sort({ createdAt: -1 })
        .skip((parsedPage - 1) * parsedLimit)
        .limit(parsedLimit)
        .lean(),
      ApiActivityLog.countDocuments(filter),
      ApiActivityLog.countDocuments({ createdAt: { $gte: since24h } }),
      ApiActivityLog.distinct('ip', { createdAt: { $gte: since24h }, ip: { $ne: null } }),
      ApiActivityLog.countDocuments({ createdAt: { $gte: since24h }, statusCode: { $gte: 400 } }),
    ]);

    res.json({
      success: true,
      logs,
      totalCount,
      page: parsedPage,
      limit: parsedLimit,
      totalPages: Math.max(1, Math.ceil(totalCount / parsedLimit)),
      stats: {
        totalLast24h,
        uniqueIpsLast24h: uniqueIps24h.length,
        errorsLast24h,
        retentionDays: ApiActivityLog.API_ACTIVITY_TTL_DAYS || 60,
      },
    });
  } catch (err) {
    console.error('Admin getApiActivity error:', err);
    res.status(500).json({ success: false, message: 'Failed to load API activity logs' });
  }
};
