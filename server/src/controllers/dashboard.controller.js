const mongoose = require('mongoose');
const Task = require('../models/Task');
const Project = require('../models/Project');
const ProjectMember = require('../models/ProjectMember');
const AttendanceLog = require('../models/AttendanceLog');
const User = require('../models/User');
const WorkspaceSetting = require('../models/WorkspaceSetting');
const { autoClockOutIfExceeded } = require('./auth.controller');
const { normalizeIpRule, evaluateIpPolicy } = require('../utils/ip');
const { computeWorkload } = require('../utils/workload');

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function canManageAttendancePolicy(user) {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  const adminMembership = await ProjectMember.findOne({ user: user._id, role: 'admin' }).select('_id').lean();
  return Boolean(adminMembership);
}

/**
 * GET /api/dashboard
 * Returns aggregated stats scoped to the authenticated user.
 *
 * Admin view  → stats across ALL projects they admin.
 * Member view → stats across their assigned tasks.
 *
 * Response shape:
 * {
 *   totalTasks, tasksByStatus, tasksByPriority,
 *   tasksPerUser, overdueCount, overdueTasks, recentTasks,
 *   projectSummaries, teamAttendance
 * }
 */
exports.getDashboard = async (req, res) => {
  try {
    const now = new Date();

    // All memberships for this user (filtered to non-deleted projects)
    const memberships = await ProjectMember.find({ user: req.user._id }).lean();
    const rawProjectIds = memberships.map((m) => m.project);
    const activeProjectDocs = await Project.find({ _id: { $in: rawProjectIds } }).select('_id').lean();
    const activeSet = new Set(activeProjectDocs.map((p) => p._id.toString()));

    const activeMemberships = memberships.filter((m) => activeSet.has(m.project.toString()));
    const projectIds = activeMemberships.map((m) => m.project);
    const adminProjectIds = activeMemberships
      .filter((m) => m.role === 'admin')
      .map((m) => m.project);

    // Filter for user-visible tasks
    const taskFilter = {
      $or: [
        { project: { $in: adminProjectIds } },
        { assignedTo: req.user._id, project: { $in: projectIds } },
      ],
    };

    const overdueFilter = {
      ...taskFilter,
      dueDate: { $lt: now },
      status: { $in: ['backlog', 'todo', 'in_progress', 'in_review'] },
    };

    // Parallelize all independent aggregations and queries
    const [
      tasksByStatus,
      tasksByPriority,
      tasksPerUser,
      overdueTasks,
      overdueCount,
      recentTasks,
      projects,
      projectTaskStats,
      teamMemberships,
    ] = await Promise.all([
      // 1. Status breakdown
      Task.aggregate([
        { $match: taskFilter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),

      // 2. Priority breakdown
      Task.aggregate([
        { $match: taskFilter },
        { $group: { _id: '$priority', count: { $sum: 1 } } },
      ]),

      // 3. Tasks per user (admin projects only)
      adminProjectIds.length
        ? Task.aggregate([
            { $match: { project: { $in: adminProjectIds }, assignedTo: { $exists: true, $ne: [] } } },
            { $unwind: '$assignedTo' },
            { $group: { _id: '$assignedTo', count: { $sum: 1 } } },
            {
              $lookup: {
                from: 'users',
                localField: '_id',
                foreignField: '_id',
                as: 'user',
              },
            },
            { $unwind: '$user' },
            {
              $project: {
                _id: 0,
                userId: '$_id',
                name: '$user.name',
                email: '$user.email',
                avatar: '$user.avatar',
                count: 1,
              },
            },
            { $sort: { count: -1 } },
          ])
        : Promise.resolve([]),

      // 4. Overdue tasks list
      Task.find(overdueFilter)
        .populate('assignedTo', 'name email')
        .populate('project', 'name')
        .sort({ dueDate: 1 })
        .limit(10)
        .lean(),

      // 5. Overdue tasks count
      Task.countDocuments(overdueFilter),

      // 6. Recent tasks
      Task.find(taskFilter)
        .populate('assignedTo', 'name email avatar')
        .populate('project', 'name color')
        .sort({ updatedAt: -1 })
        .limit(10)
        .lean(),

      // 7. Projects list (exclude archived projects from dashboard overview)
      Project.find({ _id: { $in: projectIds }, status: { $ne: 'archived' } }).lean(),

      // 8. Project task statistics
      Task.aggregate([
        { $match: { project: { $in: projectIds } } },
        {
          $group: {
            _id: { project: '$project', status: '$status' },
            count: { $sum: 1 },
          },
        },
      ]),

      // 9. Team Attendance across projects user belongs to
      projectIds.length > 0
        ? ProjectMember.find({ project: { $in: projectIds } })
            .populate('user', 'name email avatar isClockedIn lastClockIn lastClockOut lastClockInIp lastClockInReportedIp lastClockOutIp lastClockOutReportedIp focusUntil')
            .lean()
        : Promise.resolve([]),
    ]);

    // Build project stats map
    const statsMap = {};
    projectTaskStats.forEach(({ _id, count }) => {
      const pid = _id.project.toString();
      if (!statsMap[pid]) statsMap[pid] = { backlog: 0, todo: 0, in_progress: 0, in_review: 0, done: 0, canceled: 0, total: 0 };
      statsMap[pid][_id.status] = count;
      statsMap[pid].total += count;
    });

    const projectSummaries = projects.map((p) => ({
      _id: p._id,
      name: p.name,
      color: p.color,
      status: p.status,
      myRole: memberships.find((m) => m.project.toString() === p._id.toString())?.role,
      taskStats: statsMap[p._id.toString()] || { backlog: 0, todo: 0, in_progress: 0, in_review: 0, done: 0, canceled: 0, total: 0 },
    }));

    // Deduplicate team attendance users and handle auto-clockout if exceeded 14h
    const uniqueUsers = new Map();
    for (const m of teamMemberships) {
      if (m.user && !uniqueUsers.has(m.user._id.toString())) {
        let memberUser = m.user;
        if (memberUser.isClockedIn && memberUser.lastClockIn) {
          const elapsed = Date.now() - new Date(memberUser.lastClockIn).getTime();
          if (elapsed > 14 * 60 * 60 * 1000) {
            const fullDoc = await User.findById(memberUser._id);
            if (fullDoc && fullDoc.isClockedIn) {
              await autoClockOutIfExceeded(fullDoc);
              memberUser.isClockedIn = false;
              memberUser.lastClockOut = fullDoc.lastClockOut;
            }
          }
        }
        uniqueUsers.set(memberUser._id.toString(), {
          _id: memberUser._id,
          name: memberUser.name,
          email: memberUser.email,
          avatar: memberUser.avatar,
          isClockedIn: memberUser.isClockedIn,
          lastClockIn: memberUser.lastClockIn,
          lastClockOut: memberUser.lastClockOut,
          focusUntil: memberUser.focusUntil || null,
          lastClockInIp: memberUser.lastClockInIp || null,
          lastClockInReportedIp: memberUser.lastClockInReportedIp || null,
          lastClockOutIp: memberUser.lastClockOutIp || null,
          lastClockOutReportedIp: memberUser.lastClockOutReportedIp || null,
        });
      }
    }
    const teamAttendance = Array.from(uniqueUsers.values());

    // Normalize tasksByStatus and compute totalTasks without an extra countDocuments query
    const statusSummary = { backlog: 0, todo: 0, in_progress: 0, in_review: 0, done: 0, canceled: 0 };
    let totalTasks = 0;
    tasksByStatus.forEach(({ _id, count }) => {
      statusSummary[_id] = count;
      totalTasks += count;
    });

    res.json({
      success: true,
      dashboard: {
        totalTasks,
        tasksByStatus: statusSummary,
        tasksByPriority,
        tasksPerUser,
        overdueCount,
        overdueTasks,
        recentTasks,
        projectSummaries,
        teamAttendance,
      },
    });
  } catch (err) {
    console.error('Dashboard error:', err);
    res.status(500).json({ success: false, message: 'Failed to load dashboard' });
  }
};

/**
 * GET /api/dashboard/project/:projectId
 * Detailed stats for a single project. Admin only.
 */
exports.getProjectDashboard = async (req, res) => {
  try {
    const { projectId } = req.params;
    const membership = await ProjectMember.findOne({
      project: projectId,
      user: req.user._id,
    });

    if (!membership || membership.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin access required' });
    }

    const now = new Date();

    const [
      totalTasks,
      tasksByStatus,
      tasksByPriority,
      tasksPerUser,
      overdueCount,
      completionTimeline,
    ] = await Promise.all([
      Task.countDocuments({ project: projectId }),
      Task.aggregate([
        { $match: { project: require('mongoose').Types.ObjectId(projectId) } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Task.aggregate([
        { $match: { project: require('mongoose').Types.ObjectId(projectId) } },
        { $group: { _id: '$priority', count: { $sum: 1 } } },
      ]),
      Task.aggregate([
        {
          $match: {
            project: require('mongoose').Types.ObjectId(projectId),
            assignedTo: { $exists: true, $ne: [] },
          },
        },
        { $unwind: '$assignedTo' },
        { $group: { _id: '$assignedTo', count: { $sum: 1 } } },
        {
          $lookup: {
            from: 'users',
            localField: '_id',
            foreignField: '_id',
            as: 'user',
          },
        },
        { $unwind: '$user' },
        {
          $project: {
            _id: 0,
            userId: '$_id',
            name: '$user.name',
            email: '$user.email',
            avatar: '$user.avatar',
            count: 1,
          },
        },
      ]),
      Task.countDocuments({
        project: projectId,
        dueDate: { $lt: now },
        status: { $ne: 'done' },
      }),
      // Tasks completed per day over last 30 days
      Task.aggregate([
        {
          $match: {
            project: require('mongoose').Types.ObjectId(projectId),
            status: 'done',
            completedAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$completedAt' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    res.json({
      success: true,
      stats: {
        totalTasks,
        tasksByStatus,
        tasksByPriority,
        tasksPerUser,
        overdueCount,
        completionTimeline,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load project dashboard' });
  }
};

/**
 * GET /api/dashboard/attendance-logs
 * Detailed attendance logs with date-range filtering, search, pagination, and workspace office IP policy status.
 */
exports.getAttendanceLogs = async (req, res) => {
  try {
    const memberships = await ProjectMember.find({ user: req.user._id }).lean();
    const projectIds = memberships.map((m) => m.project);

    let targetUsers = [req.user._id]; // at least the user themselves

    if (projectIds.length > 0) {
      const teamMemberships = await ProjectMember.find({ project: { $in: projectIds } }).lean();
      targetUsers = [...new Set(teamMemberships.map((m) => m.user.toString()))];
    }

    // Auto-clockout any active users in target group who exceeded 14h
    const expiredUsers = await User.find({
      _id: { $in: targetUsers },
      isClockedIn: true,
      lastClockIn: { $lt: new Date(Date.now() - 14 * 60 * 60 * 1000) },
    });

    for (const u of expiredUsers) {
      await autoClockOutIfExceeded(u);
    }

    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '25'), 10) || 25));
    const scope = req.query.scope === 'mine' ? 'mine' : 'all';
    const searchRaw = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const logQuery = {
      user: scope === 'mine' ? req.user._id : { $in: targetUsers },
    };

    const startDateStr = typeof req.query.startDate === 'string' ? req.query.startDate.trim() : '';
    const endDateStr = typeof req.query.endDate === 'string' ? req.query.endDate.trim() : '';
    if (startDateStr || endDateStr) {
      const dateFilter = {};
      if (startDateStr) {
        const parsedStart = new Date(startDateStr);
        if (!Number.isNaN(parsedStart.getTime())) {
          dateFilter.$gte = parsedStart;
        }
      }
      if (endDateStr) {
        const parsedEnd = new Date(endDateStr);
        if (!Number.isNaN(parsedEnd.getTime())) {
          // Include full calendar day if passed as YYYY-MM-DD
          if (/^\d{4}-\d{2}-\d{2}$/.test(endDateStr)) {
            parsedEnd.setUTCHours(23, 59, 59, 999);
          }
          dateFilter.$lte = parsedEnd;
        }
      }
      if (Object.keys(dateFilter).length > 0) {
        logQuery.clockIn = dateFilter;
      }
    }

    if (searchRaw) {
      const regex = new RegExp(escapeRegex(searchRaw), 'i');
      const matchingUsers = await User.find({
        _id: scope === 'mine' ? req.user._id : { $in: targetUsers },
        $or: [{ name: regex }, { email: regex }],
      })
        .select('_id')
        .lean();
      const matchingUserIds = matchingUsers.map((u) => u._id);

      const orClauses = [
        { clockInIp: regex },
        { clockOutIp: regex },
        { clockInReportedIp: regex },
        { clockOutReportedIp: regex },
      ];
      if (matchingUserIds.length > 0) {
        orClauses.push({ user: { $in: matchingUserIds } });
      }
      logQuery.$or = orClauses;
    }

    const skip = (page - 1) * limit;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [rawLogs, totalLogs, teamDocs, setting, canManage, summaryAgg, myTodayAgg] = await Promise.all([
      AttendanceLog.find(logQuery)
        .populate('user', 'name email avatar')
        .sort({ clockIn: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      AttendanceLog.countDocuments(logQuery),
      User.find({ _id: { $in: targetUsers } })
        .select('name email avatar isClockedIn lastClockIn lastClockOut lastClockInIp lastClockInReportedIp lastClockOutIp lastClockOutReportedIp')
        .sort({ isClockedIn: -1, name: 1 })
        .lean(),
      WorkspaceSetting.findOne({ key: 'global' }).lean(),
      canManageAttendancePolicy(req.user),
      AttendanceLog.aggregate([
        { $match: logQuery },
        { $group: { _id: null, totalMinutes: { $sum: '$durationMinutes' } } },
      ]),
      AttendanceLog.aggregate([
        { $match: { user: req.user._id, clockIn: { $gte: todayStart } } },
        { $group: { _id: null, todayMinutes: { $sum: '$durationMinutes' } } },
      ]),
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

    const teamAttendance = teamDocs.map((member) => {
      const activeIp = member.isClockedIn ? member.lastClockInIp : member.lastClockOutIp;
      const evalRes = activeIp ? evaluateIpPolicy(activeIp, allowedOfficeIps) : { allowed: null };
      return {
        ...member,
        policyAllowed: evalRes.allowed,
      };
    });

    const totalPages = Math.max(1, Math.ceil(totalLogs / limit));
    const filteredTotalMinutes = summaryAgg?.[0]?.totalMinutes || 0;
    const myTodayLoggedMinutes = myTodayAgg?.[0]?.todayMinutes || 0;

    res.json({
      success: true,
      logs,
      teamAttendance,
      pagination: {
        page,
        limit,
        total: totalLogs,
        totalPages,
      },
      summary: {
        filteredTotalMinutes,
        myTodayLoggedMinutes,
      },
      policy: {
        allowedOfficeIps,
        strictEnforcement,
        updatedAt: setting?.updatedAt || null,
        canManage,
      },
    });
  } catch (err) {
    console.error('getAttendanceLogs error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch attendance logs' });
  }
};

/**
 * GET /api/dashboard/attendance-policy
 * Fetches workspace office IP / CIDR rules for attendance verification.
 */
exports.getAttendancePolicy = async (req, res) => {
  try {
    const [setting, canManage] = await Promise.all([
      WorkspaceSetting.findOne({ key: 'global' }).lean(),
      canManageAttendancePolicy(req.user),
    ]);
    res.json({
      success: true,
      policy: {
        allowedOfficeIps: Array.isArray(setting?.allowedOfficeIps) ? setting.allowedOfficeIps : [],
        strictEnforcement: Boolean(setting?.strictEnforcement),
        updatedAt: setting?.updatedAt || null,
        canManage,
      },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load attendance policy' });
  }
};

/**
 * PUT /api/dashboard/attendance-policy
 * Updates workspace allowed office IPs / CIDR subnets. Restricted to Super Admin or project admins.
 */
exports.updateAttendancePolicy = async (req, res) => {
  try {
    const allowed = await canManageAttendancePolicy(req.user);
    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: 'Only workspace project admins or Super Admins can update office IP rules',
      });
    }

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
    console.error('updateAttendancePolicy error:', err);
    res.status(500).json({ success: false, message: 'Failed to update attendance policy' });
  }
};
/**
 * GET /api/dashboard/workload?days=14&tzOffset=-330
 * Team workload heatmap across every project the caller administers:
 * hours worked per day (attendance + task time logs) next to remaining
 * estimated work, with an overload flag per person.
 */
exports.getWorkload = async (req, res) => {
  try {
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 14, 1), 31);
    const rawOffset = parseInt(req.query.tzOffset, 10);
    const tzOffsetMinutes = Number.isFinite(rawOffset) && Math.abs(rawOffset) <= 14 * 60 ? rawOffset : 0;
    const now = new Date();

    const adminMemberships = await ProjectMember.find({ user: req.user._id, role: 'admin' }).select('project').lean();
    const activeProjects = await Project.find({
      _id: { $in: adminMemberships.map((m) => m.project) },
      status: { $ne: 'archived' },
    })
      .select('_id')
      .lean();
    const projectIds = activeProjects.map((p) => p._id);

    if (!projectIds.length) {
      return res.status(403).json({ success: false, message: 'Admin access to at least one project is required' });
    }

    const teamMemberships = await ProjectMember.find({ project: { $in: projectIds } })
      .populate('user', 'name avatar isActive')
      .lean();
    const members = teamMemberships
      .map((m) => m.user)
      .filter((u) => u && u.isActive !== false);
    const userIds = [...new Set(members.map((u) => u._id.toString()))].map((id) => new mongoose.Types.ObjectId(id));

    // One extra day on each side so time-zone shifts never drop an edge day.
    const since = new Date(now.getTime() - (days + 1) * 24 * 60 * 60 * 1000);

    const [attendance, timeLogs, openTasks] = await Promise.all([
      AttendanceLog.find({ user: { $in: userIds }, clockIn: { $gte: since } })
        .select('user clockIn durationMinutes')
        .lean(),
      Task.aggregate([
        { $match: { project: { $in: projectIds }, 'timeLogs.loggedAt': { $gte: since } } },
        { $unwind: '$timeLogs' },
        { $match: { 'timeLogs.loggedAt': { $gte: since }, 'timeLogs.user': { $in: userIds } } },
        { $project: { _id: 0, user: '$timeLogs.user', minutes: '$timeLogs.minutes', loggedAt: '$timeLogs.loggedAt' } },
      ]),
      Task.find({
        project: { $in: projectIds },
        status: { $in: ['todo', 'in_progress', 'in_review'] },
        assignedTo: { $in: userIds },
      })
        .select('status assignedTo estimatedHours loggedMinutes dueDate')
        .lean(),
    ]);

    const workload = computeWorkload({ members, attendance, timeLogs, openTasks, now, days, tzOffsetMinutes });
    res.json({ success: true, workload });
  } catch (err) {
    console.error('Workload error:', err);
    res.status(500).json({ success: false, message: 'Failed to load workload' });
  }
};
