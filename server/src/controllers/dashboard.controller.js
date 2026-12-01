const mongoose = require('mongoose');
const Task = require('../models/Task');
const Project = require('../models/Project');
const ProjectMember = require('../models/ProjectMember');
const AttendanceLog = require('../models/AttendanceLog');
const User = require('../models/User');
const { autoClockOutIfExceeded } = require('./auth.controller');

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
            .populate('user', 'name email avatar isClockedIn lastClockIn lastClockOut lastClockInIp lastClockInReportedIp lastClockOutIp lastClockOutReportedIp')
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
 * Detailed attendance logs for the user's team across projects (or just themselves).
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

    const [logs, teamDocs] = await Promise.all([
      AttendanceLog.find({ user: { $in: targetUsers } })
        .populate('user', 'name email avatar')
        .sort({ clockIn: -1 })
        .limit(200)
        .lean(),
      User.find({ _id: { $in: targetUsers } })
        .select('name email avatar isClockedIn lastClockIn lastClockOut lastClockInIp lastClockInReportedIp lastClockOutIp lastClockOutReportedIp')
        .sort({ isClockedIn: -1, name: 1 })
        .lean(),
    ]);

    res.json({ success: true, logs, teamAttendance: teamDocs });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch attendance logs' });
  }
};