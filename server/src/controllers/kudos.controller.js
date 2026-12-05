const Kudos = require('../models/Kudos');
const Task = require('../models/Task');
const Doc = require('../models/Doc');
const ProjectMember = require('../models/ProjectMember');
const Project = require('../models/Project');
const { getProjectAccess } = require('../utils/projectAccess');
const { eligibleRecipients, monthRange, buildKudosRecap } = require('../utils/kudos');

const isObjectId = (v) => typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v);

const KUDOS_POPULATE = [
  { path: 'from', select: 'name avatar' },
  { path: 'to', select: 'name avatar' },
];

/**
 * POST /api/projects/:projectId/kudos
 * Body: { targetType: 'task'|'comment'|'doc', targetId, commentId?, to?, message? }
 * For comments, targetId is the task id and commentId the comment.
 * Without `to`, every eligible person (e.g. all task assignees) is thanked.
 */
exports.giveKudos = async (req, res) => {
  try {
    const { projectId } = req.params;
    const access = await getProjectAccess(projectId, req.user);
    if (!access.project || !access.isMember) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const { targetType, targetId, commentId, to } = req.body || {};
    const message = String(req.body?.message || '').trim().slice(0, 280);
    if (!['task', 'comment', 'doc'].includes(targetType) || !isObjectId(targetId)) {
      return res.status(400).json({ success: false, message: 'Invalid kudos target' });
    }
    if (targetType === 'comment' && !isObjectId(commentId)) {
      return res.status(400).json({ success: false, message: 'Comment id is required' });
    }

    let task = null;
    let comment = null;
    let doc = null;
    if (targetType === 'doc') {
      doc = await Doc.findOne({ _id: targetId, project: projectId }).select('title createdBy lastEditedBy').lean();
    } else {
      task = await Task.findOne({ _id: targetId, project: projectId }).select('title status assignedTo comments').lean();
      if (task && targetType === 'comment') {
        comment = (task.comments || []).find((c) => String(c._id) === commentId) || null;
      }
    }

    const eligible = eligibleRecipients({ targetType, task, comment, doc });
    if (!eligible.ok) return res.status(400).json({ success: false, message: eligible.message });

    const self = req.user._id.toString();
    let recipients = eligible.recipients.filter((id) => id !== self);
    if (to) {
      if (!recipients.includes(String(to))) {
        return res.status(400).json({ success: false, message: 'That person did not work on this item' });
      }
      recipients = [String(to)];
    }
    if (!recipients.length) {
      return res.status(400).json({ success: false, message: "You can't give kudos to yourself" });
    }

    const created = [];
    for (const recipient of recipients) {
      try {
        const k = await Kudos.create({
          from: req.user._id,
          to: recipient,
          project: projectId,
          targetType,
          task: task ? task._id : null,
          commentId: comment ? comment._id : null,
          doc: doc ? doc._id : null,
          targetTitle: String(eligible.title || '').slice(0, 200),
          message,
        });
        created.push(k);
        require('./notification.controller').createNotification({
          recipient,
          sender: req.user._id,
          type: 'kudos',
          project: projectId,
          task: task ? task._id : undefined,
          text: `gave you kudos for ${targetType === 'doc' ? `the doc "${eligible.title}"` : targetType === 'comment' ? `your ${eligible.title.charAt(0).toLowerCase()}${eligible.title.slice(1)}` : `finishing "${eligible.title}"`}${message ? `: "${message}"` : ''}`,
        });
      } catch (err) {
        if (err && err.code === 11000) continue; // already given
        throw err;
      }
    }

    if (!created.length) {
      return res.status(409).json({ success: false, message: 'You already gave kudos for this' });
    }

    const populated = await Kudos.find({ _id: { $in: created.map((k) => k._id) } }).populate(KUDOS_POPULATE).lean();
    res.status(201).json({ success: true, kudos: populated });
  } catch (err) {
    console.error('Give kudos error:', err);
    res.status(500).json({ success: false, message: 'Failed to give kudos' });
  }
};

/**
 * GET /api/projects/:projectId/kudos?task=ID | ?doc=ID
 * Kudos on a task (including its comments) or on a doc.
 */
exports.listKudos = async (req, res) => {
  try {
    const { projectId } = req.params;
    const access = await getProjectAccess(projectId, req.user);
    if (!access.project || !access.isMember) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    const filter = { project: projectId };
    if (isObjectId(req.query.task)) filter.task = req.query.task;
    else if (isObjectId(req.query.doc)) filter.doc = req.query.doc;
    else return res.status(400).json({ success: false, message: 'task or doc is required' });

    const kudos = await Kudos.find(filter).populate(KUDOS_POPULATE).sort({ createdAt: 1 }).lean();
    res.json({ success: true, kudos });
  } catch (err) {
    console.error('List kudos error:', err);
    res.status(500).json({ success: false, message: 'Failed to load kudos' });
  }
};

/**
 * DELETE /api/projects/:projectId/kudos/:kudosId — the giver can take it back.
 */
exports.removeKudos = async (req, res) => {
  try {
    const { projectId, kudosId } = req.params;
    if (!isObjectId(kudosId)) return res.status(404).json({ success: false, message: 'Kudos not found' });
    const result = await Kudos.deleteOne({ _id: kudosId, project: projectId, from: req.user._id });
    if (!result.deletedCount) return res.status(404).json({ success: false, message: 'Kudos not found' });
    res.json({ success: true });
  } catch (err) {
    console.error('Remove kudos error:', err);
    res.status(500).json({ success: false, message: 'Failed to remove kudos' });
  }
};

/**
 * GET /api/dashboard/kudos?month=YYYY-MM&user=ID
 * Monthly recap. Anyone can see their own; project admins can see the recap of
 * people in projects they administer (limited to those projects), plus a team table.
 */
exports.getKudosRecap = async (req, res) => {
  try {
    const { start, end, key } = monthRange(req.query.month);
    const self = req.user._id.toString();
    const targetUser = isObjectId(req.query.user) ? req.query.user : self;

    const adminMemberships = await ProjectMember.find({ user: req.user._id, role: 'admin' }).select('project').lean();
    const adminProjects = await Project.find({ _id: { $in: adminMemberships.map((m) => m.project) } }).select('_id').lean();
    const adminProjectIds = adminProjects.map((p) => p._id);

    const receivedFilter = { to: targetUser, createdAt: { $gte: start, $lt: end } };
    const givenFilter = { from: targetUser, createdAt: { $gte: start, $lt: end } };
    if (targetUser !== self && !req.user.isSuperAdmin) {
      if (!adminProjectIds.length) return res.status(403).json({ success: false, message: 'Access denied' });
      const shared = await ProjectMember.exists({ user: targetUser, project: { $in: adminProjectIds } });
      if (!shared) return res.status(403).json({ success: false, message: 'Access denied' });
      receivedFilter.project = { $in: adminProjectIds };
      givenFilter.project = { $in: adminProjectIds };
    }

    const [received, givenCount, team] = await Promise.all([
      Kudos.find(receivedFilter)
        .populate({ path: 'from', select: 'name avatar' })
        .populate({ path: 'project', select: 'name color' })
        .sort({ createdAt: -1 })
        .limit(200)
        .lean(),
      Kudos.countDocuments(givenFilter),
      adminProjectIds.length
        ? Kudos.aggregate([
            { $match: { project: { $in: adminProjectIds }, createdAt: { $gte: start, $lt: end } } },
            { $group: { _id: '$to', received: { $sum: 1 }, givers: { $addToSet: '$from' } } },
            { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
            { $unwind: '$user' },
            {
              $project: {
                _id: 0,
                user: { _id: '$user._id', name: '$user.name', avatar: '$user.avatar' },
                received: 1,
                uniqueGivers: { $size: '$givers' },
              },
            },
            { $sort: { received: -1 } },
            { $limit: 50 },
          ])
        : Promise.resolve(null),
    ]);

    res.json({
      success: true,
      recap: {
        month: key,
        userId: targetUser,
        ...buildKudosRecap(received, givenCount),
        received,
        team,
      },
    });
  } catch (err) {
    console.error('Kudos recap error:', err);
    res.status(500).json({ success: false, message: 'Failed to load kudos recap' });
  }
};

