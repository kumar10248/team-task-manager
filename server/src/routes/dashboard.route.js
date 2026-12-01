const express = require('express');
const router = express.Router();
const dashboard = require('../controllers/dashboard.controller');
const { protect } = require('../middleware/auth.middleware');

router.use(protect);

router.get('/', dashboard.getDashboard);
router.get('/attendance-logs', dashboard.getAttendanceLogs);
router.get('/attendance-policy', dashboard.getAttendancePolicy);
router.put('/attendance-policy', dashboard.updateAttendancePolicy);
router.get('/project/:projectId', dashboard.getProjectDashboard);

module.exports = router;