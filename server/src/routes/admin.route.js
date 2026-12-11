const express = require('express');
const router = express.Router();
const adminController = require('../controllers/admin.controller');
const { protect } = require('../middleware/auth.middleware');
const { requireSuperAdmin } = require('../middleware/admin.middleware');

// All admin routes require authentication + strictly Super Admin role
router.use(protect);
router.use(requireSuperAdmin);

router.get('/metrics', adminController.getMetrics);
router.get('/activity', adminController.getApiActivity);
router.get('/notifications', adminController.getAdminNotifications);
router.put('/notifications/read', adminController.markAdminNotificationsRead);
router.patch('/notifications/read', adminController.markAdminNotificationsRead);
router.get('/payments', adminController.getPayments);
router.get('/payments/:userId/invoices/:paymentRef', adminController.downloadUserInvoice);
router.get('/attendance', adminController.getAttendance);
router.put('/attendance/policy', adminController.updateAttendancePolicy);
router.post('/attendance/users/:id/force-clockout', adminController.forceClockOutUser);

// User directory, full account inspection, custom subscription access, role & deletion
router.get('/users', adminController.getUsers);
router.get('/users/:id', adminController.getUserDetails);
router.post('/users/:id/impersonate', adminController.impersonateUser);
router.patch('/users/:id/subscription', adminController.updateUserSubscription);
router.patch('/users/:id/page-access', adminController.updateUserPageAccess);
router.patch('/users/:id/role', adminController.toggleSuperAdmin);
router.patch('/users/:id/status', adminController.toggleUserStatus);
router.delete('/users/:id', adminController.deleteUser);

// Platform projects
router.get('/projects', adminController.getProjects);
router.delete('/projects/:id', adminController.deleteProjectPermanently);

// Soft Delete Trash / Recycle Bin (Restore & Permanent Delete — Super Admin ONLY)
router.get('/trash', adminController.getTrashItems);
router.post('/trash/:type/:id/restore', adminController.restoreTrashItem);
router.delete('/trash/:type/:id', adminController.permanentDeleteTrashItem);

module.exports = router;
