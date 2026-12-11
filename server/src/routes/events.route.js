const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth.middleware');
const { registerClient } = require('../utils/realtime');

router.get('/stream', protect, (req, res) => {
  registerClient(req.user._id, req, res, Boolean(req.user?.isSuperAdmin));
});

module.exports = router;
