const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth.middleware');
const { registerClient } = require('../utils/realtime');
const { hasAdminPermission } = require('../utils/adminPermissions');

router.get('/stream', protect, (req, res) => {
  // Admin-activity events go to the Super Admin and to admins allowed to see activity.
  registerClient(req.user._id, req, res, hasAdminPermission(req.user, 'activity', 'read'));
});

module.exports = router;
