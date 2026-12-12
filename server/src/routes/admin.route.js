const express = require('express');
const router = express.Router();
const adminController = require('../controllers/admin.controller');
const staffAdminController = require('../controllers/staffAdmin.controller');
const blogController = require('../controllers/blog.controller');
const faqController = require('../controllers/faq.controller');
const { protect } = require('../middleware/auth.middleware');
const {
  requireSuperAdmin,
  requireAdminPanel,
  requireAdminPermission: can,
  protectStaffTarget,
} = require('../middleware/admin.middleware');

const { hasAdminPermission } = require('../utils/adminPermissions');

// Uploading a blog image is part of writing (create) or editing (update) a post.
const canWriteBlogs = (req, res, next) => {
  if (hasAdminPermission(req.user, 'blogs', 'create') || hasAdminPermission(req.user, 'blogs', 'update')) {
    return next();
  }
  return res.status(403).json({
    success: false,
    code: 'ADMIN_PERMISSION_DENIED',
    message: 'You do not have permission to upload blog images. Contact your Super Admin.',
  });
};

// Every admin route needs a signed-in Super Admin or staff Admin.
// Each route then checks the page (section) + action that admin was granted.
router.use(protect);
router.use(requireAdminPanel);

router.get('/metrics', can('overview', 'read'), adminController.getMetrics);
router.get('/activity', can('activity', 'read'), adminController.getApiActivity);
router.get('/notifications', can('activity', 'read'), adminController.getAdminNotifications);
router.put('/notifications/read', can('activity', 'read'), adminController.markAdminNotificationsRead);
router.patch('/notifications/read', can('activity', 'read'), adminController.markAdminNotificationsRead);
router.get('/payments', can('payments', 'read'), adminController.getPayments);
router.get('/payments/:userId/invoices/:paymentRef', can('payments', 'read'), adminController.downloadUserInvoice);
router.get('/attendance', can('attendance', 'read'), adminController.getAttendance);
router.put('/attendance/policy', can('attendance', 'update'), adminController.updateAttendancePolicy);
router.post('/attendance/users/:id/force-clockout', can('attendance', 'update'), protectStaffTarget, adminController.forceClockOutUser);

// User directory, full account inspection, custom subscription access, role & deletion
router.get('/users', can('users', 'read'), adminController.getUsers);
router.get('/users/:id', can('users', 'read'), protectStaffTarget, adminController.getUserDetails);
router.post('/users/:id/impersonate', requireSuperAdmin, adminController.impersonateUser);
router.patch('/users/:id/subscription', can('users', 'update'), protectStaffTarget, adminController.updateUserSubscription);
router.patch('/users/:id/page-access', can('users', 'update'), protectStaffTarget, adminController.updateUserPageAccess);
router.patch('/users/:id/role', requireSuperAdmin, adminController.toggleSuperAdmin);
router.patch('/users/:id/status', can('users', 'update'), protectStaffTarget, adminController.toggleUserStatus);
router.delete('/users/:id', can('users', 'delete'), protectStaffTarget, adminController.deleteUser);

// Platform projects
router.get('/projects', can('projects', 'read'), adminController.getProjects);
router.delete('/projects/:id', can('projects', 'delete'), adminController.deleteProjectPermanently);

// Soft Delete Trash / Recycle Bin
router.get('/trash', can('trash', 'read'), adminController.getTrashItems);
router.post('/trash/:type/:id/restore', can('trash', 'update'), adminController.restoreTrashItem);
router.delete('/trash/:type/:id', can('trash', 'delete'), adminController.permanentDeleteTrashItem);

// Blog posts (public site /blog)
router.get('/blogs', can('blogs', 'read'), blogController.adminList);
router.get('/blogs/:id', can('blogs', 'read'), blogController.adminGet);
router.post('/blogs/upload-image', canWriteBlogs, blogController.uploadImage);
router.post('/blogs', can('blogs', 'create'), blogController.adminCreate);
router.patch('/blogs/:id', can('blogs', 'update'), blogController.adminUpdate);
router.delete('/blogs/:id', can('blogs', 'delete'), blogController.adminDelete);

// FAQs (landing page FAQ section + public /faq page)
router.get('/faqs', can('faqs', 'read'), faqController.adminList);
router.post('/faqs', can('faqs', 'create'), faqController.adminCreate);
router.patch('/faqs/reorder', can('faqs', 'update'), faqController.adminReorder);
router.patch('/faqs/:id', can('faqs', 'update'), faqController.adminUpdate);
router.delete('/faqs/:id', can('faqs', 'delete'), faqController.adminDelete);

// Staff admin accounts — Super Admin only
router.get('/admins', requireSuperAdmin, staffAdminController.listAdmins);
router.post('/admins', requireSuperAdmin, staffAdminController.createAdmin);
router.patch('/admins/:id', requireSuperAdmin, staffAdminController.updateAdmin);
router.delete('/admins/:id', requireSuperAdmin, staffAdminController.deleteAdmin);

module.exports = router;
