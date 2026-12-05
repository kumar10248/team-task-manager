const IntakeTicket = require('../models/IntakeTicket');
const Project = require('../models/Project');
const ProjectMember = require('../models/ProjectMember');
const Task = require('../models/Task');
const { verifyProjectSubscription } = require('./subscription.controller');
const { getProjectAccess } = require('../utils/projectAccess');
const Cycle = require('../models/Cycle');
const { emitToProject } = require('../utils/realtime');
const { generateTrackingToken, buildPublicTicketStatus } = require('../utils/ticketStatus');

async function getMembership(projectId, userId, userObj = null) {
  const access = await getProjectAccess(projectId, userObj || { _id: userId });
  if (!access.project) return null;
  return access.membership;
}

/**
 * GET /api/intake/:projectId/info
 * Public endpoint to fetch project branding for public intake form.
 */
exports.getPublicProjectInfo = async (req, res) => {
  try {
    const { projectId } = req.params;
    const project = await Project.findById(projectId).select('name description color').lean();
    if (!project) {
      return res.status(404).json({ success: false, message: 'Project not found' });
    }

    res.json({
      success: true,
      project: {
        _id: project._id,
        name: project.name,
        description: project.description,
        color: project.color,
      },
    });
  } catch (err) {
    console.error('Get public project info error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch project info' });
  }
};

/**
 * POST /api/intake/:projectId
 * Public endpoint for clients to submit an intake ticket / inquiry.
 */
exports.submitPublicTicket = async (req, res) => {
  try {
    const { projectId } = req.params;
    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ success: false, message: 'Project not found' });
    }

    // Bot honeypot check: reject automated bot scrapers silently
    if (req.body.website_url || req.body.hp_field) {
      return res.status(200).json({
        success: true,
        message: 'Ticket submitted successfully! Our team will review your request.',
      });
    }

    const { title, description, clientName, clientEmail, company, priority, category } = req.body || {};

    const trimmedTitle = String(title || '').trim();
    const trimmedDesc = String(description || '').trim();
    const trimmedName = String(clientName || '').trim();
    const trimmedEmail = String(clientEmail || '').trim().toLowerCase();
    const trimmedCompany = String(company || '').trim();

    if (!trimmedTitle || trimmedTitle.length > 200) {
      return res.status(400).json({ success: false, message: 'Ticket subject is required and cannot exceed 200 characters' });
    }
    if (!trimmedDesc || trimmedDesc.length > 5000) {
      return res.status(400).json({ success: false, message: 'Ticket description is required and cannot exceed 5,000 characters' });
    }
    if (!trimmedName || trimmedName.length > 100) {
      return res.status(400).json({ success: false, message: 'Your name is required and cannot exceed 100 characters' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!trimmedEmail || trimmedEmail.length > 150 || !emailRegex.test(trimmedEmail)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address (maximum 150 characters)' });
    }
    if (trimmedCompany.length > 150) {
      return res.status(400).json({ success: false, message: 'Company name cannot exceed 150 characters' });
    }

    const ticket = await IntakeTicket.create({
      title: trimmedTitle,
      description: trimmedDesc,
      project: projectId,
      clientName: trimmedName,
      clientEmail: trimmedEmail,
      company: trimmedCompany,
      priority: priority && ['low', 'medium', 'high', 'urgent'].includes(priority) ? priority : 'medium',
      category: category && ['feature_request', 'bug_report', 'inquiry', 'support'].includes(category) ? category : 'feature_request',
      status: 'pending_review',
    });

    // Notify project admins of the new incoming client ticket
    try {
      const adminMembers = await ProjectMember.find({ project: projectId, role: 'admin' }).select('user');
      const { createNotification } = require('./notification.controller');
      for (const m of adminMembers) {
        createNotification({
          recipient: m.user,
          type: 'system',
          project: projectId,
          text: `New client ticket "${ticket.title}" submitted by ${ticket.clientName} (${ticket.clientEmail})`,
        });
      }
    } catch (notifErr) {
      console.error('Failed to notify admins of intake ticket:', notifErr);
    }

    void emitToProject(projectId, 'triage:updated', { action: 'created', ticketId: ticket._id });
    res.status(201).json({
      success: true,
      message: 'Ticket submitted successfully! Our team will review your request.',
      ticket: {
        _id: ticket._id,
        title: ticket.title,
        createdAt: ticket.createdAt,
        trackingToken: ticket.trackingToken,
      },
    });
  } catch (err) {
    console.error('Submit intake ticket error:', err);
    res.status(500).json({ success: false, message: err.message || 'Failed to submit ticket' });
  }
};

/**
 * GET /api/projects/:projectId/intake
 * List intake tickets for a project (Triage Inbox). Project members only.
 */
exports.getProjectTickets = async (req, res) => {
  try {
    const { projectId } = req.params;
    const membership = await getMembership(projectId, req.user._id, req.user);
    if (!membership) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const { status, category, search } = req.query;
    const filter = { project: projectId };

    if (status) filter.status = status;
    if (category) filter.category = category;
    if (search && search.trim()) {
      const q = search.trim();
      filter.$or = [
        { title: { $regex: q, $options: 'i' } },
        { description: { $regex: q, $options: 'i' } },
        { clientName: { $regex: q, $options: 'i' } },
        { clientEmail: { $regex: q, $options: 'i' } },
        { company: { $regex: q, $options: 'i' } },
      ];
    }

    const tickets = await IntakeTicket.find(filter)
      .populate('reviewedBy', 'name email avatar')
      .populate('convertedToTask', 'title status priority')
      .sort({ createdAt: -1 })
      .lean();

    // Tickets created before status links existed get a token on first view.
    const missing = tickets.filter((t) => !t.trackingToken);
    if (missing.length) {
      for (const t of missing) t.trackingToken = generateTrackingToken();
      await IntakeTicket.bulkWrite(
        missing.map((t) => ({
          updateOne: {
            filter: { _id: t._id, trackingToken: { $exists: false } },
            update: { $set: { trackingToken: t.trackingToken } },
          },
        })),
      );
    }

    const pendingCount = await IntakeTicket.countDocuments({ project: projectId, status: 'pending_review' });

    res.json({ success: true, tickets, pendingCount });
  } catch (err) {
    console.error('Get intake tickets error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch tickets' });
  }
};

/**
 * PATCH /api/projects/:projectId/intake/:ticketId
 * Update ticket status (e.g. decline or accept). Admin only.
 */
exports.updateTicketStatus = async (req, res) => {
  try {
    const { projectId, ticketId } = req.params;
    const membership = await getMembership(projectId, req.user._id, req.user);
    if (!membership || membership.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin access required' });
    }

    const ticket = await IntakeTicket.findOne({ _id: ticketId, project: projectId });
    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Ticket not found' });
    }

    const { status, declineReason } = req.body;
    if (status && ['pending_review', 'accepted', 'declined'].includes(status)) {
      ticket.status = status;
      if (status === 'declined' && declineReason) {
        ticket.declineReason = declineReason.trim();
      }
    }
    ticket.reviewedBy = req.user._id;
    ticket.reviewedAt = new Date();

    await ticket.save();

    const populated = await IntakeTicket.findById(ticket._id)
      .populate('reviewedBy', 'name email avatar')
      .populate('convertedToTask', 'title status priority');

    void emitToProject(projectId, 'triage:updated', { action: 'updated', ticketId: ticket._id, actorId: req.user._id });
    res.json({ success: true, ticket: populated });
  } catch (err) {
    console.error('Update ticket status error:', err);
    res.status(500).json({ success: false, message: err.message || 'Failed to update ticket' });
  }
};

/**
 * POST /api/projects/:projectId/intake/:ticketId/convert
 * Convert an intake ticket into an active project task. Admin only.
 */
exports.convertTicketToTask = async (req, res) => {
  try {
    const { projectId, ticketId } = req.params;
    const membership = await getMembership(projectId, req.user._id, req.user);
    if (!membership || membership.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Only admins can convert tickets to tasks' });
    }

    if (!req.user.isSuperAdmin) {
      const subCoverage = await verifyProjectSubscription(projectId);
      if (!subCoverage.hasActiveSubscription) {
        return res.status(403).json({
          success: false,
          message: 'An active subscription is required to create tasks.',
          isProjectLocked: true,
        });
      }
    }

    const ticket = await IntakeTicket.findOne({ _id: ticketId, project: projectId });
    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Ticket not found' });
    }

    const { priority, assignedTo, dueDate, cycle, module, customTitle, customDescription } = req.body;

    const taskTitle = customTitle && customTitle.trim() ? customTitle.trim() : ticket.title;
    const taskDescription = customDescription !== undefined
      ? customDescription
      : `**Client Request from:** ${ticket.clientName} (${ticket.clientEmail})${ticket.company ? ` - ${ticket.company}` : ''}\n\n${ticket.description}`;

    // Normalize assignees
    let assignees = [];
    if (Array.isArray(assignedTo)) {
      assignees = [...new Set(assignedTo.filter(Boolean).map((id) => id.toString()))];
    } else if (assignedTo) {
      assignees = [assignedTo.toString()];
    }

    const task = await Task.create({
      title: taskTitle,
      description: taskDescription,
      project: projectId,
      createdBy: req.user._id,
      assignedTo: assignees,
      status: 'todo',
      priority: priority || ticket.priority || 'medium',
      dueDate: dueDate || null,
      cycle: cycle || null,
      module: module || null,
      comments: [
        {
          user: req.user._id,
          text: `Converted from Client Intake Ticket submitted by ${ticket.clientName} (${ticket.clientEmail})`,
          type: 'activity',
        },
      ],
    });

    ticket.status = 'accepted';
    ticket.convertedToTask = task._id;
    ticket.reviewedBy = req.user._id;
    ticket.reviewedAt = new Date();
    await ticket.save();

    const populatedTask = await Task.findById(task._id)
      .populate('assignedTo', 'name email avatar')
      .populate('createdBy', 'name email avatar')
      .populate('cycle', 'name status')
      .populate('module', 'name status');

    const populatedTicket = await IntakeTicket.findById(ticket._id)
      .populate('reviewedBy', 'name email avatar')
      .populate('convertedToTask', 'title status priority');

    void emitToProject(projectId, 'triage:updated', { action: 'converted', ticketId: ticket._id, taskId: task._id, actorId: req.user._id });
    void emitToProject(projectId, 'task:updated', { action: 'created', taskId: task._id, actorId: req.user._id });
    res.status(201).json({
      success: true,
      message: 'Ticket successfully converted to task',
      task: populatedTask,
      ticket: populatedTicket,
    });
  } catch (err) {
    console.error('Convert ticket error:', err);
    res.status(500).json({ success: false, message: err.message || 'Failed to convert ticket to task' });
  }
};

/**
 * DELETE /api/projects/:projectId/intake/:ticketId
 * Delete an intake ticket. Admin only.
 * - Normal admin: Soft deletes the ticket (only Super Admin can restore).
 * - Super Admin: Permanently deletes the ticket.
 */
exports.deleteTicket = async (req, res) => {
  try {
    const { projectId, ticketId } = req.params;
    const isSuperAdmin = Boolean(req.user.isSuperAdmin);
    const membership = await getMembership(projectId, req.user._id, req.user);
    if (!membership || membership.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin access required' });
    }

    if (isSuperAdmin) {
      const deleted = await IntakeTicket.findOneAndDelete({ _id: ticketId, project: projectId }).setOptions({ includeDeleted: true });
      if (!deleted) {
        return res.status(404).json({ success: false, message: 'Ticket not found' });
      }
      void emitToProject(projectId, 'triage:updated', { action: 'deleted', ticketId, actorId: req.user._id });
      return res.json({
        success: true,
        permanentlyDeleted: true,
        message: 'Ticket permanently deleted by Super Admin',
      });
    }

    const ticket = await IntakeTicket.findOne({ _id: ticketId, project: projectId });
    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Ticket not found' });
    }

    await ticket.softDelete(req.user._id);
    void emitToProject(projectId, 'triage:updated', { action: 'deleted', ticketId, actorId: req.user._id });
    res.json({
      success: true,
      softDeleted: true,
      message: 'Ticket moved to Trash (only a Super Admin can restore it)',
    });
  } catch (err) {
    console.error('Delete ticket error:', err);
    res.status(500).json({ success: false, message: 'Failed to delete ticket' });
  }
};

/**
 * GET /api/intake/status/:token
 * Public, read-only progress view for the client who submitted a ticket.
 */
exports.getPublicTicketStatus = async (req, res) => {
  try {
    const token = String(req.params.token || '');
    if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) {
      return res.status(404).json({ success: false, message: 'Status link not found' });
    }

    const ticket = await IntakeTicket.findOne({ trackingToken: token }).lean();
    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Status link not found' });
    }

    const project = await Project.findById(ticket.project).select('name color').lean();
    if (!project) {
      return res.status(404).json({ success: false, message: 'Status link not found' });
    }

    let task = null;
    let cycle = null;
    if (ticket.convertedToTask) {
      task = await Task.findById(ticket.convertedToTask)
        .select('status dueDate completedAt checklist.completed cycle')
        .lean();
      if (task?.cycle) {
        cycle = await Cycle.findById(task.cycle).select('endDate').lean();
      }
    }

    res.set('Cache-Control', 'no-store');
    res.json({ success: true, status: buildPublicTicketStatus(ticket, project, task, cycle) });
  } catch (err) {
    console.error('Get public ticket status error:', err);
    res.status(500).json({ success: false, message: 'Failed to load ticket status' });
  }
};
