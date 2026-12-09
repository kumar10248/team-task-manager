// ─── routes/auth.js ──────────────────────────────────────────────────────────
const express = require('express');
const router = express.Router();
const auth = require('../controllers/auth.controller');
const { protect } = require('../middleware/auth.middleware');
const { authLimiter, accountLoginLimiter, passwordResetLimiter } = require('../middleware/rateLimit.middleware');

router.post('/signup', authLimiter, auth.signup);
router.post('/verify-signup-otp', passwordResetLimiter, auth.verifySignupOtp);
router.post('/resend-signup-otp', passwordResetLimiter, auth.resendSignupOtp);
router.post('/login', authLimiter, accountLoginLimiter, auth.login);
router.post('/forgot-password', passwordResetLimiter, auth.forgotPassword);
router.post('/reset-password', passwordResetLimiter, auth.resetPassword);
router.post('/logout', auth.logout);
router.post('/stop-impersonation', protect, auth.stopImpersonation);
router.get('/me', protect, auth.getMe);
router.patch('/me', protect, auth.updateMe);
router.post('/me/delete-otp', protect, passwordResetLimiter, auth.requestDeleteAccountOtp);
router.delete('/me', protect, auth.deleteMyAccount);
router.post('/avatar', protect, auth.uploadAvatar);
router.delete('/avatar', protect, auth.deleteAvatar);
router.post('/change-password', protect, auth.changePassword);
router.post('/clock-in', protect, auth.clockIn);
router.post('/clock-out', protect, auth.clockOut);
router.get('/check-in', protect, require('../controllers/checkin.controller').getMyCheckIn);
router.post('/check-in', protect, require('../controllers/checkin.controller').submitCheckIn);

module.exports = router;