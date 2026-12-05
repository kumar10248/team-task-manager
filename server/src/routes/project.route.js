const express = require('express');
const router = express.Router();
const project = require('../controllers/project.controller');
const task = require('../controllers/task.controller');
const cycle = require('../controllers/cycle.controller');
const moduleController = require('../controllers/module.controller');
const docController = require('../controllers/doc.controller');
const intakeController = require('../controllers/intake.controller');
const kudosController = require('../controllers/kudos.controller');
const { protect, requirePageAccess } = require('../middleware/auth.middleware');

// All project routes require authentication
router.use(protect);

// Project CRUD
router.route('/')
  .get(project.getProjects)
  .post(requirePageAccess('projects'), project.createProject);

// Fast single-query user tasks
router.get('/my-tasks', requirePageAccess('tasks'), task.getMyTasks);

// Invitations (incoming & sent)
router.get('/invitations', project.getMyInvitations);
router.get('/sent-invitations', project.getMySentInvitations);
router.post('/invitations/:id/accept', project.acceptInvitation);
router.post('/invitations/:id/decline', project.declineInvitation);
router.delete('/invitations/:id', project.cancelInvitation);
router.post('/invitations/:id/resend', project.resendInvitation);

router.route('/:id')
  .get(project.getProject)
  .patch(project.updateProject)
  .delete(project.deleteProject);

// Member management
router.get('/:id/member-candidates', project.getMemberCandidates);
router.get('/:id/invitations', project.getProjectInvitations);

router.route('/:id/members')
  .post(project.addMember);

router.route('/:id/members/:userId')
  .patch(project.updateMemberRole)
  .delete(project.removeMember);

// Project custom tags (Case-Insensitive)
router.route('/:id/tags')
  .get(project.getProjectTags)
  .post(project.addProjectTag);

router.route('/:id/tags/:tag')
  .delete(project.deleteProjectTag);

// ── Tasks nested under project ─────────────────────────────────────────────
router.route('/:projectId/tasks')
  .get(task.getTasks)
  .post(task.createTask);

router.route('/:projectId/tasks/:taskId')
  .get(task.getTask)
  .patch(task.updateTask)
  .delete(task.deleteTask);

// Estimate accuracy (learned from completed tasks)
router.get('/:projectId/estimate-insights', task.getEstimateInsights);

// Time logs
router.route('/:projectId/tasks/:taskId/time-logs')
  .post(task.logTime);

// Comments
router.route('/:projectId/tasks/:taskId/comments')
  .post(task.addComment);

router.route('/:projectId/tasks/:taskId/comments/:commentId')
  .patch(task.updateComment)
  .delete(task.deleteComment);

// ── Cycles (Sprints) ────────────────────────────────────────────────────────
router.route('/:projectId/cycles')
  .get(cycle.getCycles)
  .post(cycle.createCycle);

router.route('/:projectId/cycles/:cycleId')
  .get(cycle.getCycle)
  .patch(cycle.updateCycle)
  .delete(cycle.deleteCycle);

router.post('/:projectId/cycles/:cycleId/rollover', cycle.rolloverCycle);

// ── Feature Modules ────────────────────────────────────────────────────────
router.route('/:projectId/modules')
  .get(moduleController.getModules)
  .post(moduleController.createModule);

router.route('/:projectId/modules/:moduleId')
  .get(moduleController.getModule)
  .patch(moduleController.updateModule)
  .delete(moduleController.deleteModule);

// ── Project Docs / Pages ───────────────────────────────────────────────────
router.route('/:projectId/docs')
  .get(docController.getDocs)
  .post(docController.createDoc);

router.route('/:projectId/docs/:docId')
  .get(docController.getDoc)
  .patch(docController.updateDoc)
  .delete(docController.deleteDoc);

// ── Kudos (recognition tied to real work) ─────────────────────────────────
router.route('/:projectId/kudos')
  .get(kudosController.listKudos)
  .post(kudosController.giveKudos);
router.delete('/:projectId/kudos/:kudosId', kudosController.removeKudos);

// ── Project Triage / Client Intake Management ──────────────────────────────
router.route('/:projectId/intake')
  .get(intakeController.getProjectTickets);

router.route('/:projectId/intake/:ticketId')
  .patch(intakeController.updateTicketStatus)
  .delete(intakeController.deleteTicket);

router.post('/:projectId/intake/:ticketId/convert', intakeController.convertTicketToTask);

module.exports = router;