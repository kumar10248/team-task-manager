const express = require('express');
const router = express.Router();
const dashboard = require('../controllers/dashboard.controller');
const { protect, requirePageAccess } = require('../middleware/auth.middleware');

router.use(protect);

router.get('/', requirePageAccess('dashboard'), dashboard.getDashboard);
router.get('/kudos', requirePageAccess('dashboard'), require('../controllers/kudos.controller').getKudosRecap);
router.get('/morale', requirePageAccess('dashboard'), require('../controllers/checkin.controller').getMorale);
router.get('/workload', requirePageAccess('dashboard'), dashboard.getWorkload);
router.get('/attendance-logs', requirePageAccess('attendance', 'dashboard'), dashboard.getAttendanceLogs);
router.get('/attendance-policy', requirePageAccess('attendance', 'dashboard'), dashboard.getAttendancePolicy);
router.put('/attendance-policy', requirePageAccess('attendance'), dashboard.updateAttendancePolicy);
router.get('/project/:projectId', requirePageAccess('projects', 'dashboard'), dashboard.getProjectDashboard);

module.exports = router;