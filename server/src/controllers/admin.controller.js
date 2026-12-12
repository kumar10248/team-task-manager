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
const WorkspaceSetting = require('../models/WorkspaceSetting');
const CheckIn = require('../models/CheckIn');
const Kudos = require('../models/Kudos');
const Blog = require('../models/Blog');
const Faq = require('../models/Faq');
const { permanentlyDeleteProjectCascade } = require('../utils/projectAccess');
const { isAuthorizedSuperAdmin } = require('../utils/superAdmin');
const { normalizeIpRule, evaluateIpPolicy, resolveIpPair } = require('../utils/ip');
const { emitAttendanceToTeam } = require('../utils/realtime');
const { autoClockOutIfExceeded, buildAuthCookieOptions } = require('./auth.controller');
const { hasEmailProviderConfigured, sendSubscriptionConfirmationEmail } = require('../utils/email');
const { ALL_PAGE_KEYS, normalizePageAccess, getUserAllowedPages } = require('../utils/pageAccess');
const { serializePublicUser } = require('../utils/userSerializer');
const { ACTIVITY_CATEGORIES, classifyApiActivity } = require('../utils/activityClassifier');
const { normalizeSubscriptionOutput, classifyUserSubscription } = require('../utils/subscriptionMeta');
const { streamSubscriptionInvoice } = require('./subscription.controller');

/**
 * Helper: Permanently delete a user and all of their personal data.
 * Projects shared with other members are reassigned to preserve team workspaces;
 * solo-owned projects are permanently deleted via cascade.
 */
async function permanentlyDeleteUserCascade(targetUserId) {
  const ownedProjects = await Project.find({ createdBy: targetUserId }).setOptions({ includeDeleted: true });
  for (const proj of ownedProjects) {
    const otherAdmin = await ProjectMember.findOne({
      project: proj._id,
      user: { $ne: targetUserId },
      role: 'admin',
    });
    const otherMember = otherAdmin || await ProjectMember.findOne({
      project: proj._id,
      user: { $ne: targetUserId },
    });

    if (otherMember) {
      proj.createdBy = otherMember.user;
      await proj.save({ validateBeforeSave: false });
    } else {
      // Solo workspace owned exclusively by this deleted user: delete project & its tasks/docs/meetings
      await permanentlyDeleteProjectCascade(proj._id);
    }
  }

  await Promise.all([
    User.findByIdAndDelete(targetUserId).setOptions({ includeDeleted: true }),
    Subscription.deleteMany({ user: targetUserId }),
    AttendanceLog.deleteMany({ user: targetUserId }),
    CheckIn.deleteMany({ user: targetUserId }),
    Kudos.deleteMany({ $or: [{ from: targetUserId }, { to: targetUserId }] }),
    ProjectMember.deleteMany({ user: targetUserId }).setOptions({ includeDeleted: true }),
    ProjectInvitation.deleteMany({ $or: [{ user: targetUserId }, { invitedBy: targetUserId }] }).setOptions({ includeDeleted: true }),
    Notification.deleteMany({ $or: [{ recipient: targetUserId }, { sender: targetUserId }] }),
    ApiActivityLog.deleteMany({ user: targetUserId }),
    Task.updateMany({ assignedTo: targetUserId }, { $pull: { assignedTo: targetUserId } }).setOptions({ includeDeleted: true }),
    Task.updateMany({ 'comments.user': targetUserId }, { $pull: { comments: { user: targetUserId } } }).setOptions({ includeDeleted: true }),
    Task.updateMany({ 'timeLogs.user': targetUserId }, { $pull: { timeLogs: { user: targetUserId } } }).setOptions({ includeDeleted: true }),
    Meeting.updateMany({ participants: targetUserId }, { $pull: { participants: targetUserId } }).setOptions({ includeDeleted: true }),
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
    blogs,
    faqs,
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
    Blog.countDocuments({ isDeleted: true }),
    Faq.countDocuments({ isDeleted: true }),
  ]);

  const comments = commentTasks[0]?.count || 0;
  return {
    total: projects + tasks + comments + meetings + cycles + modules + docs + tickets + users + members + invitations + blogs + faqs,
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
      blog: blogs,
      faq: faqs,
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
      User.countDocuments({
        isSuperAdmin: { $ne: true },
        isAdmin: { $ne: true },
      }),
      Project.countDocuments(),
      Task.countDocuments(),
      Meeting.countDocuments(),
      Subscription.find().lean(),
      countTrashItems(),
      User.find()
        .select('name email isSuperAdmin isAdmin isDeleted accessScope allowedPages createdAt')
        .setOptions({ includeDeleted: true })
        .lean(),
    ]);

    const userLookup = {};
    const superAdminIds = new Set();
    const activeRegularUsers = [];
    allUsers.forEach((u) => {
      userLookup[u._id.toString()] = u;
      if (u.isSuperAdmin) {
        superAdminIds.add(u._id.toString());
      } else if (!u.isDeleted && !u.isAdmin) {
        activeRegularUsers.push(u);
      }
    });

    let activeStandard = 0;
    let activePro = 0;
    let paidStandard = 0;
    let paidPro = 0;
    let activeTotal = 0;
    let trialing = 0;
    let expired = 0;
    let lifetime = 0;
    let customGrants = 0;
    let pageWiseOnly = 0;

    const allHistory = [];
    const subByUserId = new Map();

    const regularSubscriptions = subscriptions.filter(
      (sub) => !sub.user || !superAdminIds.has(sub.user.toString())
    );

    regularSubscriptions.forEach((sub) => {
      if (sub.user) {
        subByUserId.set(sub.user.toString(), sub);
      }

      if (Array.isArray(sub.history)) {
        sub.history.forEach((h) => {
          const u = sub.user ? userLookup[sub.user.toString()] : null;
          const userScope = u ? (u.accessScope === 'custom' ? 'custom' : 'all') : 'all';
          const entry = {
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
            userAccessScope: userScope,
          };
          if (userScope === 'custom') {
            entry.userAllowedPages = getUserAllowedPages(u);
          }
          allHistory.push(entry);
        });
      }
    });

    const now = new Date();
    activeRegularUsers.forEach((u) => {
      const sub = subByUserId.get(u._id.toString()) || null;
      const { bucket } = classifyUserSubscription(sub, u, now);
      switch (bucket) {
        case 'active_standard':
          activeTotal++;
          activeStandard++;
          paidStandard++;
          break;
        case 'active_pro':
          activeTotal++;
          activePro++;
          paidPro++;
          break;
        case 'lifetime':
          lifetime++;
          break;
        case 'custom':
          customGrants++;
          break;
        case 'page_wise':
          pageWiseOnly++;
          break;
        case 'trialing':
          trialing++;
          break;
        default:
          expired++;
          break;
      }
    });

    const estimatedMRR = (paidStandard * 2000) + (paidPro * 3000);

    allHistory.sort((a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime());
    const recentPayments = allHistory.slice(0, 100);
    const paymentSummary = allHistory.reduce(
      (acc, entry) => {
        acc.totalTransactions += 1;
        if (entry.gateway === 'Admin Panel') {
          acc.adminGrantCount += 1;
        } else {
          acc.razorpayCount += 1;
          acc.totalRevenue += Number(entry.amount || 0);
        }
        return acc;
      },
      { totalTransactions: 0, totalRevenue: 0, razorpayCount: 0, adminGrantCount: 0 }
    );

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
          total: activeRegularUsers.length,
          active: activeTotal,
          activeStandard,
          activePro,
          trialing,
          expired,
          lifetime,
          customGrants,
          pageWiseOnly,
        },
        paymentSummary,
        recentPayments,
      },
    });
  } catch (err) {
    console.error('Admin metrics error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch admin metrics' });
  }
};

/**
 * GET /api/admin/payments
 * Server-side searchable, filterable, paginated payment & override ledger (all subscription history).
 * Query: ?search=...&gateway=all|razorpay|admin&page=1&limit=50  (export=1 returns up to 5000 rows, unpaginated)
 */
exports.getPayments = async (req, res) => {
  try {
    const { search = '', gateway = 'all', page = 1, limit = 50, export: exportAll } = req.query;
    const isExport = exportAll === '1' || exportAll === 'true';

    const superAdminIds = await User.find({ isSuperAdmin: true })
      .select('_id')
      .setOptions({ includeDeleted: true })
      .lean();

    const pipeline = [
      // Super Admins' own subscriptions never appear in the ledger (matches getMetrics).
      { $match: { user: { $nin: superAdminIds.map((u) => u._id) } } },
      { $unwind: { path: '$history', includeArrayIndex: 'historyIndex' } },
      // Raw $lookup intentionally includes soft-deleted users so historic payments keep their owner.
      {
        $lookup: {
          from: User.collection.name,
          localField: 'user',
          foreignField: '_id',
          as: 'u',
        },
      },
      { $set: { u: { $arrayElemAt: ['$u', 0] } } },
      {
        $project: {
          _id: 0,
          paymentId: '$history.paymentId',
          orderId: '$history.orderId',
          historyIndex: '$historyIndex',
          amount: '$history.amount',
          plan: '$history.plan',
          paidAt: '$history.paidAt',
          gateway: { $ifNull: ['$history.gateway', 'Razorpay'] },
          method: { $toUpper: { $ifNull: ['$history.paymentMethod', { $ifNull: ['$history.method', 'UPI'] }] } },
          userId: '$user',
          userName: { $ifNull: ['$u.name', 'Unknown User'] },
          userEmail: { $ifNull: ['$u.email', ''] },
          userAccessScope: '$u.accessScope',
          userAllowedPagesRaw: '$u.allowedPages',
        },
      },
    ];

    const q = String(search || '').trim();
    if (q) {
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      pipeline.push({
        $match: {
          $or: ['userName', 'userEmail', 'plan', 'gateway', 'method', 'paymentId', 'orderId'].map((field) => ({
            [field]: regex,
          })),
        },
      });
    }

    const gatewayMatch =
      gateway === 'admin'
        ? { gateway: 'Admin Panel' }
        : gateway === 'razorpay'
          ? { gateway: { $ne: 'Admin Panel' } }
          : {};

    const parsedLimit = isExport ? 5000 : Math.min(100, Math.max(10, parseInt(limit, 10) || 50));
    const requestedPage = Math.max(1, parseInt(page, 10) || 1);

    // Tab counts reflect the search (but not the gateway tab); rows/totals reflect both.
    const runLedger = (pageNumber) => Subscription.aggregate([
      ...pipeline,
      {
        $facet: {
          counts: [
            { $group: { _id: { $eq: ['$gateway', 'Admin Panel'] }, n: { $sum: 1 } } },
          ],
          filtered: [
            { $match: gatewayMatch },
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                revenue: {
                  $sum: { $cond: [{ $eq: ['$gateway', 'Admin Panel'] }, 0, { $ifNull: ['$amount', 0] }] },
                },
              },
            },
          ],
          rows: [
            { $match: gatewayMatch },
            { $sort: { paidAt: -1 } },
            { $skip: isExport ? 0 : (pageNumber - 1) * parsedLimit },
            { $limit: parsedLimit },
          ],
        },
      },
    ]).then(([r]) => r);

    let result = await runLedger(requestedPage);
    const totalCount = result.filtered[0]?.total || 0;
    const totalPages = Math.max(1, Math.ceil(totalCount / parsedLimit));
    // Requested page is past the end (e.g. stale URL after filtering): serve the last page instead.
    const currentPage = isExport ? 1 : Math.min(requestedPage, totalPages);
    if (currentPage !== requestedPage) {
      result = await runLedger(currentPage);
    }

    const adminCount = result.counts.find((c) => c._id === true)?.n || 0;
    const razorpayCount = result.counts.find((c) => c._id === false)?.n || 0;
    const filteredRevenue = result.filtered[0]?.revenue || 0;

    const transactions = result.rows.map(({ userAllowedPagesRaw, userAccessScope, ...tx }) => {
      const scope = userAccessScope === 'custom' ? 'custom' : 'all';
      const entry = { ...tx, userAccessScope: scope };
      if (scope === 'custom') {
        entry.userAllowedPages = getUserAllowedPages({ accessScope: scope, allowedPages: userAllowedPagesRaw });
      }
      return entry;
    });

    res.json({
      success: true,
      transactions,
      totalCount,
      filteredRevenue,
      counts: { all: adminCount + razorpayCount, razorpay: razorpayCount, admin: adminCount },
      page: currentPage,
      limit: parsedLimit,
      totalPages: isExport ? 1 : totalPages,
    });
  } catch (err) {
    console.error('Admin getPayments error:', err);
    res.status(500).json({ success: false, message: 'Failed to load payment ledger' });
  }
};

/**
 * GET /api/admin/users
 * Searchable, filterable list of all users and their subscription lifecycle
 */
exports.getUsers = async (req, res) => {
  try {
    const { search = '', status = 'all', plan = 'all', page = 1, limit = 50 } = req.query;

    const query = {
      isSuperAdmin: { $ne: true },
      isAdmin: { $ne: true },
    };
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

    const userLookupMap = {};
    users.forEach((u) => {
      userLookupMap[u._id.toString()] = u;
    });

    const subMap = {};
    const rawSubMap = {};
    subs.forEach((s) => {
      const uid = s.user.toString();
      rawSubMap[uid] = s;
      subMap[uid] = normalizeSubscriptionOutput(s, userLookupMap[uid]);
    });

    const ownedMap = {};
    ownedProjects.forEach((p) => {
      ownedMap[p._id.toString()] = p.count;
    });

    const memberMap = {};
    memberProjects.forEach((m) => {
      memberMap[m._id.toString()] = m.count;
    });

    const now = new Date();
    let result = users.map((u) => {
      const uid = u._id.toString();
      const rawSub = rawSubMap[uid] || null;
      const classification = classifyUserSubscription(rawSub, u, now);
      const sub = subMap[uid] || {
        plan: 'free',
        status: classification.bucket === 'expired' ? 'expired' : 'trialing',
        amount: 0,
        isLifetime: false,
        daysRemaining: classification.bucket === 'expired' ? 0 : 14,
        isActive: classification.bucket !== 'expired',
      };

      return {
        ...serializePublicUser(u, { includeLastLogin: true }),
        subscription: sub,
        _metricBucket: classification.bucket,
        ownedProjectsCount: ownedMap[uid] || 0,
        memberProjectsCount: memberMap[uid] || 0,
      };
    });

    if (status !== 'all') {
      result = result.filter((u) => {
        if (status === 'lifetime') return u._metricBucket === 'lifetime';
        if (status === 'active') return u._metricBucket === 'active_standard' || u._metricBucket === 'active_pro';
        if (status === 'trialing') return u._metricBucket === 'trialing';
        if (status === 'expired') return u._metricBucket === 'expired';
        if (status === 'suspended') return u.isActive === false;
        return true;
      });
    }

    result = result.map((entry) => {
      const cleaned = { ...entry };
      delete cleaned._metricBucket;
      return cleaned;
    });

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
      ? normalizeSubscriptionOutput(subscriptionDoc, user)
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
        user: serializePublicUser(user, {
          includeLastLogin: true,
          includeUpdatedAt: true,
          includeDeletedMeta: true,
        }),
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
      accessScope,
      allowedPages,
    } = req.body;

    const user = await User.findById(id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const existingSub = await Subscription.findOne({ user: user._id });
    const now = new Date();
    let update = {};
    let notifyText = '';
    const hasPageAccessPayload = accessScope !== undefined || allowedPages !== undefined;

    switch (action) {
      case 'custom_access': {
        const targetPlan = ['free', 'standard', 'pro'].includes(plan) ? plan : (existingSub?.plan || 'pro');
        const targetStatus = ['active', 'trialing', 'expired', 'cancelled'].includes(status)
          ? status
          : (targetPlan === 'free' ? 'trialing' : 'active');

        if (isLifetime) {
          update = {
            user: user._id,
            plan: targetPlan === 'free' ? 'pro' : targetPlan,
            status: 'active',
            amount: 0,
            currency: 'INR',
            billingCycle: 'custom',
            isLifetime: true,
            isManualGrant: true,
            isCustomGrant: true,
            customDays: null,
            currentPeriodStart: now,
            currentPeriodEnd: null,
            cancelAtPeriodEnd: false,
            razorpayOrderId: null,
            razorpayPaymentId: null,
            razorpaySignature: null,
            $push: {
              history: {
                paymentId: `admin_lifetime_${Date.now()}`,
                orderId: `admin_custom_${Date.now()}`,
                amount: 0,
                plan: 'Lifetime VIP Subscription — Granted by Super Admin',
                paidAt: now,
                gateway: 'Admin Panel',
                method: 'custom_subscription',
                paymentMethod: note ? note.trim().slice(0, 60) : 'Super Admin Lifetime',
              },
            },
          };
          notifyText = 'Super Admin granted you a Lifetime VIP subscription! All workspace pages are unlocked.';
          break;
        }

        if (targetStatus === 'expired' || targetStatus === 'cancelled') {
          update = {
            user: user._id,
            plan: targetPlan,
            status: targetStatus,
            amount: 0,
            isLifetime: false,
            isManualGrant: false,
            isCustomGrant: false,
            customDays: null,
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
        const totalCustomDays = Math.max(
          customDays,
          Math.ceil((periodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
        );

        update = {
          user: user._id,
          plan: targetPlan,
          status: targetStatus,
          amount: 0,
          currency: 'INR',
          billingCycle: 'custom',
          isLifetime: false,
          isManualGrant: true,
          isCustomGrant: true,
          customDays: totalCustomDays,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          cancelAtPeriodEnd: false,
          razorpayOrderId: null,
          razorpayPaymentId: null,
          razorpaySignature: null,
          $push: {
            history: {
              paymentId: `admin_days_${customDays}_${Date.now()}`,
              orderId: `admin_custom_${Date.now()}`,
              amount: 0,
              plan: `Custom Subscription (${customDays} days${mode === 'add_days' ? ' added' : ''}) — Granted by Super Admin`,
              paidAt: now,
              gateway: 'Admin Panel',
              method: 'custom_subscription',
              paymentMethod: note ? note.trim().slice(0, 60) : `${customDays} Days (Super Admin)`,
            },
          },
        };
        notifyText = `Super Admin granted you a custom subscription of ${customDays} days (valid until ${periodEnd.toLocaleDateString('en-IN')}). All workspace pages are unlocked!`;
        break;
      }

      case 'grant_lifetime':
        update = {
          user: user._id,
          plan: 'pro',
          status: 'active',
          amount: 0,
          currency: 'INR',
          billingCycle: 'custom',
          isLifetime: true,
          isManualGrant: true,
          isCustomGrant: true,
          customDays: null,
          currentPeriodStart: now,
          currentPeriodEnd: null,
          cancelAtPeriodEnd: false,
          $push: {
            history: {
              paymentId: `vip_grant_${Date.now()}`,
              orderId: `admin_override_${Date.now()}`,
              amount: 0,
              plan: 'Lifetime VIP Subscription — Granted by Super Admin',
              paidAt: now,
              gateway: 'Admin Panel',
              method: 'admin_override',
              paymentMethod: 'Manual Grant',
            },
          },
        };
        notifyText = 'Super Admin granted you Lifetime VIP access! All workspace pages are unlocked.';
        break;

      case 'extend_trial': {
        const customDays = Math.max(1, Number(days) || 14);
        const baseDate = existingSub?.currentPeriodEnd && new Date(existingSub.currentPeriodEnd) > now
          ? new Date(existingSub.currentPeriodEnd)
          : now;
        const newEnd = new Date(baseDate.getTime() + customDays * 24 * 60 * 60 * 1000);
        const totalCustomDays = Math.max(
          customDays,
          Math.ceil((newEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
        );

        update = {
          user: user._id,
          status: 'trialing',
          amount: 0,
          billingCycle: 'custom',
          isLifetime: false,
          isManualGrant: true,
          isCustomGrant: true,
          customDays: totalCustomDays,
          currentPeriodEnd: newEnd,
          $push: {
            history: {
              paymentId: `admin_trial_${customDays}_${Date.now()}`,
              orderId: `admin_custom_${Date.now()}`,
              amount: 0,
              plan: `Custom Trial (${customDays} days) — Granted by Super Admin`,
              paidAt: now,
              gateway: 'Admin Panel',
              method: 'custom_subscription',
              paymentMethod: `${customDays} Days (Super Admin)`,
            },
          },
        };
        notifyText = `Super Admin granted you a custom trial of ${customDays} days. All workspace pages are unlocked!`;
        break;
      }

      case 'set_plan': {
        const targetPlan = plan || 'pro';
        const customDays = Math.max(1, Number(days) || 30);
        const targetStatus = status && ['active', 'trialing'].includes(status) ? status : (targetPlan === 'free' ? 'trialing' : 'active');
        const periodEnd = new Date(now.getTime() + customDays * 24 * 60 * 60 * 1000);

        update = {
          user: user._id,
          plan: targetPlan,
          status: targetStatus,
          amount: 0,
          currency: 'INR',
          billingCycle: 'custom',
          isLifetime: false,
          isManualGrant: true,
          isCustomGrant: true,
          customDays,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          cancelAtPeriodEnd: false,
          razorpayOrderId: null,
          razorpayPaymentId: null,
          razorpaySignature: null,
          $push: {
            history: {
              paymentId: `admin_plan_set_${Date.now()}`,
              orderId: `admin_set_${Date.now()}`,
              amount: 0,
              plan: `Custom Subscription (${customDays} days) — Granted by Super Admin`,
              paidAt: now,
              gateway: 'Admin Panel',
              method: 'admin_override',
              paymentMethod: note ? note.trim().slice(0, 60) : `${customDays} Days Override`,
            },
          },
        };
        notifyText = `Super Admin granted you a custom subscription of ${customDays} days. All workspace pages are unlocked!`;
        break;
      }

      case 'expire':
        update = {
          user: user._id,
          status: 'expired',
          amount: 0,
          isLifetime: false,
          isManualGrant: false,
          isCustomGrant: false,
          customDays: null,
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
          billingCycle: 'custom',
          isLifetime: false,
          isManualGrant: true,
          isCustomGrant: true,
          customDays,
          currentPeriodStart: now,
          currentPeriodEnd: new Date(now.getTime() + customDays * 24 * 60 * 60 * 1000),
        };
        break;
      }

      case 'page_access': {
        const normalized = normalizePageAccess(accessScope, allowedPages);
        user.accessScope = normalized.accessScope;
        user.allowedPages = normalized.allowedPages;
        user.pageAccessOverride = true;
        await user.save({ validateBeforeSave: false });

        const accessDesc =
          normalized.accessScope === 'all'
            ? 'Everything (All Pages)'
            : normalized.allowedPages.length > 0
              ? normalized.allowedPages.join(', ')
              : 'No workspace pages';

        if (req.user._id.toString() !== user._id.toString()) {
          try {
            await require('./notification.controller').createNotification({
              recipient: user._id,
              sender: req.user._id,
              type: 'system',
              text: `Super Admin updated your page access to: ${accessDesc}.`,
            });
          } catch {}
        }

        return res.json({
          success: true,
          message: `Updated page access for ${user.name} (${accessDesc})`,
          subscription: existingSub || null,
          user: user.toPublicJSON(),
        });
      }

      default:
        return res.status(400).json({ success: false, message: 'Invalid action provided' });
    }

    const grantsAccessAutomatically =
      action === 'grant_lifetime' ||
      action === 'set_plan' ||
      action === 'extend_trial' ||
      action === 'reset_trial' ||
      (action === 'custom_access' && (Boolean(isLifetime) || !['expired', 'cancelled'].includes(status)));

    if (hasPageAccessPayload) {
      const normalized = normalizePageAccess(accessScope, allowedPages);
      user.accessScope = normalized.accessScope;
      user.allowedPages = normalized.allowedPages;
      user.pageAccessOverride = true;
      await user.save({ validateBeforeSave: false });
      const accessLabel =
        normalized.accessScope === 'all'
          ? 'Everything (All Pages)'
          : normalized.allowedPages.length > 0
            ? normalized.allowedPages.join(', ')
            : 'Restricted (0 pages)';
      notifyText = notifyText
        ? `${notifyText} Page access: ${accessLabel}.`
        : `Super Admin updated your page access: ${accessLabel}.`;
    } else if (grantsAccessAutomatically) {
      // Automatically unlock all workspace pages when Admin grants a subscription
      user.accessScope = 'all';
      user.allowedPages = [...ALL_PAGE_KEYS];
      user.pageAccessOverride = false;
      await user.save({ validateBeforeSave: false });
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

    if (grantsAccessAutomatically && user?.email && hasEmailProviderConfigured()) {
      const planLabel = updated?.isLifetime
        ? 'Lifetime VIP Subscription'
        : updated?.plan === 'pro'
        ? 'Pro Plan'
        : updated?.plan === 'standard'
        ? 'Standard Plan'
        : 'Workspace Trial';
      void sendSubscriptionConfirmationEmail({
        to: user.email,
        name: user.name,
        planName: planLabel,
        status: updated?.status || 'active',
        amount: updated?.amount || 0,
        currency: updated?.currency || 'INR',
        billingCycle: updated?.billingCycle || 'custom',
        currentPeriodStart: updated?.currentPeriodStart,
        currentPeriodEnd: updated?.currentPeriodEnd,
        isLifetime: Boolean(updated?.isLifetime),
        grantedByAdmin: true,
        summaryNote: notifyText || undefined,
      }).catch((emailErr) => {
        console.error('[Email Service] Failed to send admin subscription grant email:', emailErr.message);
      });
    }

    res.json({
      success: true,
      message: `Successfully updated subscription for ${user.name}!`,
      subscription: normalizeSubscriptionOutput(updated),
      user: user.toPublicJSON(),
    });
  } catch (err) {
    console.error('updateUserSubscription error:', err);
    res.status(500).json({ success: false, message: 'Failed to update user subscription' });
  }
};

/**
 * PATCH /api/admin/users/:id/page-access
 * Dedicated endpoint to update page-wise access or grant "Everything" for a user.
 * Never creates or activates a subscription.
 */
exports.updateUserPageAccess = async (req, res) => {
  try {
    const { id } = req.params;
    const { accessScope, allowedPages } = req.body || {};

    const user = await User.findById(id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const normalized = normalizePageAccess(accessScope, allowedPages);
    user.accessScope = normalized.accessScope;
    user.allowedPages = normalized.allowedPages;
    user.pageAccessOverride = true;
    await user.save({ validateBeforeSave: false });

    const accessDesc =
      normalized.accessScope === 'all'
        ? 'Everything (All Pages)'
        : normalized.allowedPages.length > 0
          ? normalized.allowedPages.join(', ')
          : 'Restricted (0 pages)';

    if (req.user._id.toString() !== user._id.toString()) {
      try {
        await require('./notification.controller').createNotification({
          recipient: user._id,
          sender: req.user._id,
          type: 'system',
          text: `Super Admin updated your page access to: ${accessDesc}.`,
        });
      } catch {}
    }

    res.json({
      success: true,
      message: `Updated page access for ${user.name}: ${accessDesc}`,
      user: user.toPublicJSON(),
    });
  } catch (err) {
    console.error('updateUserPageAccess error:', err);
    res.status(500).json({ success: false, message: 'Failed to update page access' });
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

    const targetUser = await User.findById(id);
    if (!targetUser) return res.status(404).json({ success: false, message: 'User not found' });

    if (!isSuperAdmin) {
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
      blogs,
      faqs,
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
            .populate({ path: 'deletedBy', select: 'name email avatar', options: { includeDeleted: true } })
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
      type === 'all' || type === 'blog'
        ? Blog.find({ isDeleted: true })
            .select('title slug status authorName deletedAt deletedBy updatedAt')
            .populate('deletedBy', 'name email avatar')
            .lean()
        : [],
      type === 'all' || type === 'faq'
        ? Faq.find({ isDeleted: true })
            .select('question category status deletedAt deletedBy updatedAt')
            .populate('deletedBy', 'name email avatar')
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

    const { formatDateTimeInZone } = require('../utils/timezone');
    meetings.forEach((m) => {
      items.push({
        _id: m._id,
        type: 'meeting',
        title: m.title,
        subtitle: `Host: ${m.createdBy?.name || 'Unknown'} • ${formatDateTimeInZone(m.startTime)}`,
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

    blogs.forEach((b) => {
      items.push({
        _id: b._id,
        type: 'blog',
        title: b.title,
        subtitle: `/blog/${b.slug} • ${b.status === 'published' ? 'Was published' : 'Draft'}${b.authorName ? ` • ${b.authorName}` : ''}`,
        projectName: 'Blog',
        deletedAt: b.deletedAt || b.updatedAt,
        deletedBy: b.deletedBy || null,
      });
    });

    faqs.forEach((f) => {
      items.push({
        _id: f._id,
        type: 'faq',
        title: f.question,
        subtitle: `${f.category || 'General'} • ${f.status === 'published' ? 'Was published' : 'Draft'}`,
        projectName: 'FAQ',
        deletedAt: f.deletedAt || f.updatedAt,
        deletedBy: f.deletedBy || null,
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
      blog: Blog,
      faq: Faq,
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
      blog: Blog,
      faq: Faq,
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
    if (!isAuthorizedSuperAdmin(superAdmin)) {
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

    res.cookie('token', token, buildAuthCookieOptions(req, 4 * 60 * 60 * 1000));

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
 * Lists recorded API requests with IP address, user, method, path, status, and duration.
 * Query: ?search=...&method=GET|POST|...&status=2xx|4xx|5xx&userId=...&range=24h|7d|all&page=1&limit=50
 */
exports.getApiActivity = async (req, res) => {
  try {
    const {
      search = '',
      method = 'ALL',
      category = 'ALL',
      status = 'all',
      userId = '',
      range = 'all',
      page = 1,
      limit = 50,
    } = req.query;

    const baseFilter = {};
    const andClauses = [];

    if (method && method !== 'ALL') {
      baseFilter.method = String(method).toUpperCase();
    }

    const normalizedCategory = String(category || 'ALL').trim().toUpperCase();
    if (ACTIVITY_CATEGORIES.includes(normalizedCategory)) {
      const legacyConditions = {
        CREATE: { method: 'POST', path: { $not: /^\/api\/(auth\/|admin\/users\/[^/]+\/impersonate)/i } },
        READ: { method: 'GET' },
        UPDATE: { method: { $in: ['PATCH', 'PUT'] } },
        DELETE: { method: 'DELETE' },
        AUTH: {
          path: /^\/api\/(auth\/(login|signup|logout|forgot-password|reset-password|change-password|stop-impersonation)|admin\/users\/[^/]+\/impersonate)/i,
        },
      };
      andClauses.push({
        $or: [
          { category: normalizedCategory },
          { category: { $exists: false }, ...(legacyConditions[normalizedCategory] || {}) },
          { category: null, ...(legacyConditions[normalizedCategory] || {}) },
        ],
      });
    }

    if (status === '2xx') {
      baseFilter.statusCode = { $gte: 200, $lt: 300 };
    } else if (status === '4xx') {
      baseFilter.statusCode = { $gte: 400, $lt: 500 };
    } else if (status === '5xx') {
      baseFilter.statusCode = { $gte: 500 };
    }

    if (userId && mongoose.Types.ObjectId.isValid(String(userId))) {
      baseFilter.user = new mongoose.Types.ObjectId(String(userId));
    }

    const q = String(search || '').trim();
    if (q) {
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      andClauses.push({
        $or: [
          { path: regex },
          { ip: regex },
          { serverIp: regex },
          { clientReportedIp: regex },
          { userName: regex },
          { userEmail: regex },
          { outcomeMessage: regex },
          { actionLabel: regex },
          { category: regex },
        ],
      });
    }

    if (andClauses.length === 1) {
      Object.assign(baseFilter, andClauses[0]);
    } else if (andClauses.length > 1) {
      baseFilter.$and = andClauses;
    }

    const nowMs = Date.now();
    const since24h = new Date(nowMs - 24 * 60 * 60 * 1000);
    const filter = { ...baseFilter };
    if (range === '24h') {
      filter.createdAt = { $gte: since24h };
    } else if (range === '7d') {
      filter.createdAt = { $gte: new Date(nowMs - 7 * 24 * 60 * 60 * 1000) };
    }

    const parsedLimit = Math.min(150, Math.max(10, parseInt(limit, 10) || 50));
    const totalCount = await ApiActivityLog.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(totalCount / parsedLimit));
    const parsedPage = Math.min(totalPages, Math.max(1, parseInt(page, 10) || 1));

    const errorFilter = filter.statusCode
      ? status === '2xx'
        ? null
        : filter
      : { ...filter, statusCode: { $gte: 400 } };

    const [logs, totalLast24h, uniqueIpAgg, matchingErrors] = await Promise.all([
      ApiActivityLog.find(filter)
        .populate('user', 'name email avatar isSuperAdmin')
        .populate('impersonatedBy', 'name email')
        .sort({ createdAt: -1 })
        .skip((parsedPage - 1) * parsedLimit)
        .limit(parsedLimit)
        .lean(),
      ApiActivityLog.countDocuments({ ...baseFilter, createdAt: { $gte: since24h } }),
      ApiActivityLog.aggregate([
        { $match: filter },
        { $project: { effectiveIp: { $ifNull: ['$serverIp', '$ip'] } } },
        { $match: { effectiveIp: { $nin: [null, ''] } } },
        { $group: { _id: '$effectiveIp' } },
        { $count: 'count' },
      ]),
      errorFilter ? ApiActivityLog.countDocuments(errorFilter) : Promise.resolve(0),
    ]);

    const uniqueIpsCount = uniqueIpAgg[0]?.count || 0;
    const enrichedLogs = logs.map((log) => {
      const classified = classifyApiActivity(log.method, log.path);
      return {
        ...log,
        category: log.category || classified.category,
        actionLabel: log.actionLabel || classified.actionLabel,
      };
    });

    res.json({
      success: true,
      logs: enrichedLogs,
      totalCount,
      page: parsedPage,
      limit: parsedLimit,
      totalPages,
      stats: {
        range: range === '24h' || range === '7d' ? range : 'all',
        totalMatching: totalCount,
        totalLast24h,
        uniqueIpsCount,
        uniqueIpsLast24h: uniqueIpsCount,
        errorsCount: matchingErrors,
        errorsLast24h: matchingErrors,
        retentionDays: ApiActivityLog.API_ACTIVITY_TTL_DAYS || 60,
      },
    });
  } catch (err) {
    console.error('Admin getApiActivity error:', err);
    res.status(500).json({ success: false, message: 'Failed to load API activity logs' });
  }
};

function buildAdminNotificationFilter(filterType = 'all') {
  const normalized = String(filterType || 'all').trim().toLowerCase();
  const baseNoiseExclusion = { $not: /^\/api\/(admin\/(notifications|activity)|events)/i };

  if (normalized === 'auth') {
    return {
      path: baseNoiseExclusion,
      $or: [
        { category: 'AUTH' },
        {
          category: { $exists: false },
          path: /^\/api\/(auth\/(login|signup|logout|verify-signup-otp|resend-signup-otp|forgot-password|reset-password|change-password|stop-impersonation|me\/delete-otp)|admin\/users\/[^/]+\/impersonate)/i,
        },
      ],
    };
  }

  const targetCategories = normalized === 'changes' ? ['CREATE', 'UPDATE', 'DELETE'] : ['AUTH', 'CREATE', 'UPDATE', 'DELETE'];
  return {
    path: baseNoiseExclusion,
    $or: [
      { category: { $in: targetCategories } },
      { category: { $exists: false }, method: { $ne: 'GET' } },
      { category: null, method: { $ne: 'GET' } },
    ],
  };
}

/**
 * GET /api/admin/notifications
 * Paginated Super Admin activity notifications covering all user activity & auth events (20 chunks).
 */
exports.getAdminNotifications = async (req, res) => {
  try {
    const filterType = String(req.query?.filter || 'all').trim().toLowerCase();
    const parsedPage = Math.max(1, parseInt(req.query?.page, 10) || 1);
    const parsedLimit = Math.min(50, Math.max(1, parseInt(req.query?.limit, 10) || 20));
    const skip = (parsedPage - 1) * parsedLimit;

    const queryFilter = buildAdminNotificationFilter(filterType);
    const allFeedFilter = buildAdminNotificationFilter('all');
    const storedReadAt = req.user?.adminNotificationsReadAt ? new Date(req.user.adminNotificationsReadAt) : null;
    const unreadBaseline =
      storedReadAt && !Number.isNaN(storedReadAt.getTime())
        ? storedReadAt
        : new Date(Date.now() - 24 * 60 * 60 * 1000);

    const listQuery = ApiActivityLog.find(queryFilter)
      .populate('user', 'name email avatar isSuperAdmin')
      .populate('impersonatedBy', 'name email')
      .sort({ createdAt: -1 });
    if (skip > 0 && typeof listQuery.skip === 'function') {
      listQuery.skip(skip);
    }

    const [logs, totalCount, unreadCount] = await Promise.all([
      listQuery.limit(parsedLimit).lean(),
      ApiActivityLog.countDocuments(queryFilter),
      ApiActivityLog.countDocuments({
        ...allFeedFilter,
        createdAt: { $gt: unreadBaseline },
      }),
    ]);

    const notifications = logs.map((log) => {
      const classified = classifyApiActivity(log.method, log.path);
      const createdTime = log.createdAt ? new Date(log.createdAt).getTime() : 0;
      return {
        _id: String(log._id),
        user: log.user || null,
        userName: log.user?.name || log.userName || null,
        userEmail: log.user?.email || log.userEmail || null,
        method: log.method,
        category: log.category || classified.category,
        actionLabel: log.actionLabel || classified.actionLabel,
        path: log.path,
        statusCode: log.statusCode,
        ip: log.serverIp || log.ip || null,
        outcomeMessage: log.outcomeMessage || null,
        impersonatedBy: log.impersonatedBy || null,
        createdAt: log.createdAt,
        isRead: createdTime <= unreadBaseline.getTime(),
      };
    });

    res.json({
      success: true,
      notifications,
      totalCount,
      unreadCount,
      readAt: storedReadAt ? storedReadAt.toISOString() : null,
      page: parsedPage,
      limit: parsedLimit,
      hasMore: skip + notifications.length < totalCount,
    });
  } catch (err) {
    console.error('Admin getAdminNotifications error:', err);
    res.status(500).json({ success: false, message: 'Failed to load admin notifications' });
  }
};

/**
 * PUT / PATCH /api/admin/notifications/read
 * Marks Super Admin activity notifications as read up to the current timestamp.
 */
exports.markAdminNotificationsRead = async (req, res) => {
  try {
    const readAt = new Date();
    await User.updateOne({ _id: req.user._id }, { $set: { adminNotificationsReadAt: readAt } });
    res.json({ success: true, readAt: readAt.toISOString(), unreadCount: 0 });
  } catch (err) {
    console.error('Admin markAdminNotificationsRead error:', err);
    res.status(500).json({ success: false, message: 'Failed to mark admin notifications read' });
  }
};

function escapeAttendanceRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * GET /api/admin/attendance
 * Platform-wide user attendance shifts, live clocked-in status, and global IP policy evaluation.
 */
exports.getAttendance = async (req, res) => {
  try {
    const {
      userId = '',
      search = '',
      startDate = '',
      endDate = '',
      type = 'all',
      page: rawPage = 1,
      limit: rawLimit = 25,
    } = req.query;

    const regularUserFilter = {
      isSuperAdmin: { $ne: true },
      isAdmin: { $ne: true },
    };

    const allRegularUsers = await User.find(regularUserFilter)
      .select('name email avatar isActive isClockedIn lastClockIn lastClockOut lastClockInIp lastClockInReportedIp lastClockOutIp lastClockOutReportedIp')
      .sort({ isClockedIn: -1, name: 1 })
      .lean();

    // Auto-close any stale open shifts (> 14h)
    const staleThreshold = new Date(Date.now() - 14 * 60 * 60 * 1000);
    const expiredIds = allRegularUsers
      .filter((u) => u.isClockedIn && u.lastClockIn && new Date(u.lastClockIn) < staleThreshold)
      .map((u) => u._id);

    if (expiredIds.length > 0) {
      const expiredDocs = await User.find({ _id: { $in: expiredIds } });
      for (const doc of expiredDocs) {
        await autoClockOutIfExceeded(doc);
      }
    }

    const refreshedUsers =
      expiredIds.length > 0
        ? await User.find(regularUserFilter)
            .select('name email avatar isActive isClockedIn lastClockIn lastClockOut lastClockInIp lastClockInReportedIp lastClockOutIp lastClockOutReportedIp')
            .sort({ isClockedIn: -1, name: 1 })
            .lean()
        : allRegularUsers;

    const regularUserIds = refreshedUsers.map((u) => u._id);

    const logQuery = { user: { $in: regularUserIds } };
    const selectedUserId = String(userId || '').trim();
    if (selectedUserId && mongoose.Types.ObjectId.isValid(selectedUserId)) {
      logQuery.user = new mongoose.Types.ObjectId(selectedUserId);
    }

    if (type === 'auto') {
      logQuery.autoClockedOut = true;
    } else if (type === 'standard') {
      logQuery.autoClockedOut = { $ne: true };
    }

    const startStr = String(startDate || '').trim();
    const endStr = String(endDate || '').trim();
    if (startStr || endStr) {
      const clockInFilter = {};
      if (startStr) {
        const parsedStart = new Date(startStr);
        if (!Number.isNaN(parsedStart.getTime())) clockInFilter.$gte = parsedStart;
      }
      if (endStr) {
        const parsedEnd = new Date(endStr);
        if (!Number.isNaN(parsedEnd.getTime())) {
          if (/^\d{4}-\d{2}-\d{2}$/.test(endStr)) {
            parsedEnd.setUTCHours(23, 59, 59, 999);
          }
          clockInFilter.$lte = parsedEnd;
        }
      }
      if (Object.keys(clockInFilter).length > 0) {
        logQuery.clockIn = clockInFilter;
      }
    }

    const searchRaw = String(search || '').trim();
    let liveUsersFiltered = refreshedUsers;
    if (selectedUserId && mongoose.Types.ObjectId.isValid(selectedUserId)) {
      liveUsersFiltered = liveUsersFiltered.filter((u) => u._id.toString() === selectedUserId);
    }

    if (searchRaw) {
      const regex = new RegExp(escapeAttendanceRegex(searchRaw), 'i');
      const matchingUsers = refreshedUsers.filter(
        (u) =>
          regex.test(u.name || '') ||
          regex.test(u.email || '') ||
          regex.test(u.lastClockInIp || '') ||
          regex.test(u.lastClockOutIp || '') ||
          regex.test(u.lastClockInReportedIp || '') ||
          regex.test(u.lastClockOutReportedIp || '')
      );
      liveUsersFiltered = matchingUsers;
      const matchingIds = matchingUsers.map((u) => u._id);

      const orClauses = [
        { clockInIp: regex },
        { clockOutIp: regex },
        { clockInReportedIp: regex },
        { clockOutReportedIp: regex },
      ];
      if (matchingIds.length > 0) {
        orClauses.push({ user: { $in: matchingIds } });
      }
      logQuery.$or = orClauses;
    }

    const limit = Math.min(100, Math.max(10, parseInt(String(rawLimit), 10) || 25));
    const total = await AttendanceLog.countDocuments(logQuery);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const page = Math.min(totalPages, Math.max(1, parseInt(String(rawPage), 10) || 1));

    const [rawLogs, setting, summaryAgg, autoCount] = await Promise.all([
      AttendanceLog.find(logQuery)
        .populate('user', 'name email avatar isActive')
        .sort({ clockIn: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      WorkspaceSetting.findOne({ key: 'global' }).lean(),
      AttendanceLog.aggregate([
        { $match: logQuery },
        { $group: { _id: null, totalMinutes: { $sum: '$durationMinutes' } } },
      ]),
      AttendanceLog.countDocuments({ ...logQuery, autoClockedOut: true }),
    ]);

    const allowedOfficeIps = Array.isArray(setting?.allowedOfficeIps) ? setting.allowedOfficeIps : [];
    const strictEnforcement = Boolean(setting?.strictEnforcement);

    const logs = rawLogs.map((log) => {
      const inEval = log.clockInIp ? evaluateIpPolicy(log.clockInIp, allowedOfficeIps) : { allowed: null };
      const outEval = log.clockOutIp ? evaluateIpPolicy(log.clockOutIp, allowedOfficeIps) : { allowed: null };
      return {
        ...log,
        clockInPolicyAllowed: inEval.allowed,
        clockOutPolicyAllowed: outEval.allowed,
      };
    });

    const liveUsers = liveUsersFiltered.map((u) => {
      const activeIp = u.isClockedIn ? u.lastClockInIp : u.lastClockOutIp;
      const evalRes = activeIp ? evaluateIpPolicy(activeIp, allowedOfficeIps) : { allowed: null };
      return {
        ...u,
        policyAllowed: evalRes.allowed,
      };
    });

    const currentlyClockedInCount = refreshedUsers.filter((u) => u.isClockedIn).length;

    res.json({
      success: true,
      logs,
      liveUsers,
      usersDirectory: refreshedUsers.map((u) => ({
        _id: u._id,
        name: u.name,
        email: u.email,
        isClockedIn: Boolean(u.isClockedIn),
      })),
      summary: {
        totalLogs: total,
        totalMinutes: summaryAgg?.[0]?.totalMinutes || 0,
        currentlyClockedInCount,
        autoClockOutCount: autoCount,
      },
      policy: {
        allowedOfficeIps,
        strictEnforcement,
        updatedAt: setting?.updatedAt || null,
        canManage: true,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    });
  } catch (err) {
    console.error('Admin getAttendance error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch platform attendance logs' });
  }
};

/**
 * PUT /api/admin/attendance/policy
 * Updates global workspace office IP / CIDR rules from Admin Panel.
 */
exports.updateAttendancePolicy = async (req, res) => {
  try {
    const rawList = Array.isArray(req.body?.allowedOfficeIps) ? req.body.allowedOfficeIps : [];
    const strictEnforcement = Boolean(req.body?.strictEnforcement);

    const normalizedList = [];
    const invalidEntries = [];
    for (const entry of rawList) {
      if (typeof entry !== 'string' || !entry.trim()) continue;
      const normalized = normalizeIpRule(entry);
      if (!normalized) {
        invalidEntries.push(entry.trim());
      } else if (!normalizedList.includes(normalized)) {
        normalizedList.push(normalized);
      }
    }

    if (invalidEntries.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Invalid IP or CIDR entry: ${invalidEntries.join(', ')}`,
      });
    }

    const updated = await WorkspaceSetting.findOneAndUpdate(
      { key: 'global' },
      {
        key: 'global',
        allowedOfficeIps: normalizedList,
        strictEnforcement,
        updatedBy: req.user._id,
      },
      { upsert: true, new: true }
    ).lean();

    res.json({
      success: true,
      policy: {
        allowedOfficeIps: updated?.allowedOfficeIps || normalizedList,
        strictEnforcement: Boolean(updated?.strictEnforcement ?? strictEnforcement),
        updatedAt: updated?.updatedAt || new Date(),
        canManage: true,
      },
    });
  } catch (err) {
    console.error('Admin updateAttendancePolicy error:', err);
    res.status(500).json({ success: false, message: 'Failed to update attendance IP policy' });
  }
};

/**
 * POST /api/admin/attendance/users/:id/force-clockout
 * Super Admin ends an active shift on behalf of a user and records the AttendanceLog entry.
 */
exports.forceClockOutUser = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID' });
    }

    const targetUser = await User.findById(id);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (!targetUser.isClockedIn) {
      return res.status(400).json({ success: false, message: `${targetUser.name} is not currently clocked in` });
    }

    const MAX_SHIFT_MINUTES = 14 * 60;
    const MAX_SHIFT_MS = MAX_SHIFT_MINUTES * 60 * 1000;
    const { serverIp, clientReportedIp } = resolveIpPair(req);

    const now = new Date();
    let clockOutTime = now;

    if (targetUser.lastClockIn) {
      const clockInTime = new Date(targetUser.lastClockIn);
      const rawMinutes = Math.floor((now.getTime() - clockInTime.getTime()) / 60000);
      const isCapped = rawMinutes > MAX_SHIFT_MINUTES;
      const durationMinutes = isCapped ? MAX_SHIFT_MINUTES : Math.max(0, rawMinutes);
      clockOutTime = isCapped ? new Date(clockInTime.getTime() + MAX_SHIFT_MS) : now;

      await AttendanceLog.create({
        user: targetUser._id,
        clockIn: clockInTime,
        clockOut: clockOutTime,
        durationMinutes,
        clockInIp: targetUser.lastClockInIp || null,
        clockInReportedIp: targetUser.lastClockInReportedIp || null,
        clockOutIp: serverIp,
        clockOutReportedIp: clientReportedIp,
        autoClockedOut: isCapped,
      });
    }

    targetUser.isClockedIn = false;
    targetUser.lastClockOut = clockOutTime;
    targetUser.lastClockOutIp = serverIp;
    targetUser.lastClockOutReportedIp = clientReportedIp;
    await targetUser.save({ validateBeforeSave: false });

    void emitAttendanceToTeam(targetUser._id, 'attendance:updated', {
      isClockedIn: false,
      forcedByAdmin: true,
    });

    res.json({
      success: true,
      message: `Clocked out ${targetUser.name} successfully.`,
      user: targetUser.toPublicJSON(),
    });
  } catch (err) {
    console.error('Admin forceClockOutUser error:', err);
    res.status(500).json({ success: false, message: 'Failed to clock out user' });
  }
};

/**
 * GET /api/admin/payments/:userId/invoices/:paymentRef
 * Allows Super Admin to download any user's payment invoice PDF (including archived/deleted users).
 */
exports.downloadUserInvoice = async (req, res) => {
  try {
    const userId = req.params?.userId;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID' });
    }

    const targetUser = await User.findById(userId)
      .setOptions({ includeDeleted: true })
      .select('name email')
      .lean();

    return await streamSubscriptionInvoice({
      targetUser: targetUser || { _id: userId, name: 'Karyoflow Customer', email: '' },
      paymentRef: req.params?.paymentRef,
      res,
    });
  } catch (err) {
    console.error('Admin downloadUserInvoice error:', err);
    return res.status(500).json({ success: false, message: 'Failed to generate invoice PDF' });
  }
};
