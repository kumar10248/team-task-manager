const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const User = require('../models/User');
const AttendanceLog = require('../models/AttendanceLog');
const WorkspaceSetting = require('../models/WorkspaceSetting');
const { resolveIpPair, evaluateIpPolicy } = require('../utils/ip');
const { emitAttendanceToTeam } = require('../utils/realtime');

const LOGIN_LOCK_THRESHOLD = 5;
const STALE_FAILED_WINDOW_MS = 30 * 60 * 1000;
const BASE_LOCK_MINUTES = 5;
const MAX_LOCK_MINUTES = 60;
const Subscription = require('../models/Subscription');
const { checkUserSubscriptionCoverage } = require('./subscription.controller');
const { sendPasswordResetEmail, sendSignupOtpEmail, sendAccountDeleteOtpEmail, sendWelcomeEmail } = require('../utils/email');
const { cloudinary, getCloudinary, isConfigured: isCloudinaryConfigured } = require('../config/cloudinary');
const { JWT_SECRET } = require('../config/jwt');

const OTP_EXPIRY_MS = 15 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

async function createHashedOtp() {
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  const hashed = await bcrypt.hash(code, 10);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);
  return { code, hashed, expiresAt };
}

// ─── Helpers ────────────────────────────────────────────────────────────────

const signToken = (userId) =>
  jwt.sign({ id: userId }, JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  });

const buildAuthCookieOptions = (req, maxAgeMs = 24 * 60 * 60 * 1000) => {
  const isProduction = process.env.NODE_ENV === 'production';
  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const isHttps = Boolean(req?.secure || forwardedProto === 'https');
  const rawSameSite = (process.env.COOKIE_SAMESITE || (isProduction ? 'none' : 'lax')).trim().toLowerCase();
  const sameSite = ['lax', 'strict', 'none'].includes(rawSameSite) ? rawSameSite : 'lax';
  const secure = sameSite === 'none' ? true : isProduction || isHttps;
  const domain = (process.env.COOKIE_DOMAIN || '').trim();

  const options = {
    expires: new Date(Date.now() + maxAgeMs),
    maxAge: maxAgeMs,
    httpOnly: true, // Prevents client-side script access (mitigates XSS)
    secure,
    sameSite,
    path: '/',
  };
  if (domain) {
    options.domain = domain;
  }
  return options;
};

const sendTokenResponse = (user, statusCode, res, message = 'Authenticated successfully') => {
  const token = signToken(user._id);
  const cookieOptions = buildAuthCookieOptions(res?.req);

  res.cookie('token', token, cookieOptions);

  res.status(statusCode).json({
    success: true,
    message,
    token,
    user: user.toPublicJSON(),
  });
};

// ─── Controllers ────────────────────────────────────────────────────────────

/**
 * POST /api/auth/signup
 * Body: { name, email, password }
 * Registers an unverified user, hashes a 6-digit OTP, and emails it before granting a session.
 */
exports.signup = async (req, res) => {
  try {
    const { name, email, password } = req.body;
    const trimmedName = typeof name === 'string' ? name.trim() : '';
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!trimmedName || !normalizedEmail || !password) {
      return res.status(400).json({
        success: false,
        message: 'Name, email, and password are required',
      });
    }

    if (String(password).length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters',
      });
    }

    // Check for existing user (including soft-deleted accounts)
    const existing = await User.findOne({ email: normalizedEmail })
      .setOptions({ includeDeleted: true })
      .select('+emailVerificationCode +emailVerificationExpires +emailVerificationAttempts');

    let user;
    let createdNewUser = false;

    if (existing) {
      req.attemptedUser = existing;
      if (existing.isDeleted) {
        return res.status(409).json({
          success: false,
          message: 'An account with this email was previously deleted and cannot be used to sign up.',
        });
      }
      if (existing.isEmailVerified !== false) {
        return res.status(409).json({
          success: false,
          message: 'An account with this email already exists',
        });
      }

      // Unverified account retrying signup: refresh details and resend a fresh OTP
      const { code, hashed, expiresAt } = await createHashedOtp();
      existing.name = trimmedName;
      existing.password = password;
      existing.emailVerificationCode = hashed;
      existing.emailVerificationExpires = expiresAt;
      existing.emailVerificationAttempts = 0;
      await existing.save();
      user = existing;

      try {
        const emailResult = await sendSignupOtpEmail({
          to: user.email,
          name: user.name,
          code,
        });
        req.user = user;
        res.locals.activityNote = 'Signup verification OTP re-sent';
        return res.status(200).json({
          success: true,
          requiresVerification: true,
          email: user.email,
          message:
            emailResult && (emailResult.renderBlocked || emailResult.sandboxForwarded)
              ? emailResult.message
              : `A 6-digit verification OTP has been sent to ${user.email}.`,
          user: user.toPublicJSON(),
        });
      } catch (emailErr) {
        console.error('[Email Service] Failed to send signup OTP email:', emailErr);
        const detail = emailErr?.message || 'Email delivery failed';
        return res.status(500).json({
          success: false,
          message: `Unable to deliver verification OTP email: ${detail}`,
          error: detail,
        });
      }
    }

    const { code, hashed, expiresAt } = await createHashedOtp();
    user = await User.create({
      name: trimmedName,
      email: normalizedEmail,
      password,
      isEmailVerified: false,
      emailVerificationCode: hashed,
      emailVerificationExpires: expiresAt,
      emailVerificationAttempts: 0,
    });
    createdNewUser = true;

    try {
      const emailResult = await sendSignupOtpEmail({
        to: user.email,
        name: user.name,
        code,
      });

      req.user = user;
      res.locals.activityNote = 'Signup OTP sent; awaiting email verification';
      return res.status(201).json({
        success: true,
        requiresVerification: true,
        email: user.email,
        message:
          emailResult && (emailResult.renderBlocked || emailResult.sandboxForwarded)
            ? emailResult.message
            : `A 6-digit verification OTP has been sent to ${user.email}.`,
        user: user.toPublicJSON(),
      });
    } catch (emailErr) {
      if (createdNewUser && user?._id && typeof User.deleteOne === 'function') {
        await User.deleteOne({ _id: user._id }).catch(() => {});
      }
      console.error('[Email Service] Failed to send signup OTP email:', emailErr);
      const detail = emailErr?.message || 'Email delivery failed';
      return res.status(500).json({
        success: false,
        message: `Unable to deliver verification OTP email: ${detail}`,
        error: detail,
      });
    }
  } catch (err) {
    if (err.name === 'ValidationError') {
      const messages = Object.values(err.errors).map((e) => e.message);
      return res.status(400).json({ success: false, message: messages.join(', ') });
    }

    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/auth/verify-signup-otp
 * Body: { email, code }
 */
exports.verifySignupOtp = async (req, res) => {
  try {
    const normalizedEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = req.body?.code !== undefined && req.body?.code !== null ? String(req.body.code).trim() : '';

    if (!normalizedEmail || !code) {
      return res.status(400).json({
        success: false,
        message: 'Email and 6-digit verification OTP are required',
      });
    }

    const user = await User.findOne({ email: normalizedEmail })
      .setOptions({ includeDeleted: true })
      .select('+emailVerificationCode +emailVerificationExpires +emailVerificationAttempts');

    if (!user) {
      return res.status(404).json({ success: false, message: 'No pending signup found with that email address' });
    }

    if (user.isDeleted) {
      return res.status(403).json({
        success: false,
        message: 'This account has been deleted.',
      });
    }

    if (!user.isActive) {
      return res.status(403).json({ success: false, message: 'Account is deactivated' });
    }

    if (user.isEmailVerified !== false) {
      return res.status(400).json({
        success: false,
        message: 'This email is already verified. Please sign in.',
      });
    }

    if (!user.emailVerificationCode || !user.emailVerificationExpires) {
      return res.status(400).json({
        success: false,
        message: 'No active verification OTP found. Please request a new OTP.',
      });
    }

    if (new Date() > new Date(user.emailVerificationExpires)) {
      user.emailVerificationCode = undefined;
      user.emailVerificationExpires = undefined;
      user.emailVerificationAttempts = 0;
      await user.save({ validateBeforeSave: false });
      return res.status(400).json({
        success: false,
        message: 'Verification OTP has expired. Please request a new OTP.',
      });
    }

    if ((user.emailVerificationAttempts || 0) >= MAX_OTP_ATTEMPTS) {
      user.emailVerificationCode = undefined;
      user.emailVerificationExpires = undefined;
      user.emailVerificationAttempts = 0;
      await user.save({ validateBeforeSave: false });
      return res.status(429).json({
        success: false,
        message: 'Too many incorrect OTP attempts. This code has been revoked. Please request a new OTP.',
      });
    }

    const isMatch = await bcrypt.compare(code, user.emailVerificationCode);
    if (!isMatch) {
      user.emailVerificationAttempts = (user.emailVerificationAttempts || 0) + 1;
      const attemptsLeft = Math.max(0, MAX_OTP_ATTEMPTS - user.emailVerificationAttempts);

      if (attemptsLeft === 0) {
        user.emailVerificationCode = undefined;
        user.emailVerificationExpires = undefined;
        user.emailVerificationAttempts = 0;
        await user.save({ validateBeforeSave: false });
        return res.status(429).json({
          success: false,
          message: 'Too many incorrect OTP attempts. This code has been revoked. Please request a new OTP.',
        });
      }

      await user.save({ validateBeforeSave: false });
      return res.status(400).json({
        success: false,
        message: `Invalid verification OTP. ${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} remaining.`,
      });
    }

    user.isEmailVerified = true;
    user.emailVerificationCode = undefined;
    user.emailVerificationExpires = undefined;
    user.emailVerificationAttempts = 0;
    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    // Send best-effort welcome confirmation email after account activation
    try {
      await sendWelcomeEmail({ to: user.email, name: user.name });
    } catch (welcomeErr) {
      console.error('[Email Service] Failed to send welcome confirmation email:', welcomeErr.message);
    }

    req.user = user;
    res.locals.activityNote = 'Email verified and account registered';
    sendTokenResponse(user, 200, res, 'Email verified successfully! Account activated.');
  } catch (err) {
    console.error('verifySignupOtp error:', err);
    res.status(500).json({ success: false, message: 'Server error verifying signup OTP' });
  }
};

/**
 * POST /api/auth/resend-signup-otp
 * Body: { email }
 */
exports.resendSignupOtp = async (req, res) => {
  try {
    const normalizedEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!normalizedEmail) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    const user = await User.findOne({ email: normalizedEmail })
      .setOptions({ includeDeleted: true })
      .select('+emailVerificationCode +emailVerificationExpires +emailVerificationAttempts');

    if (!user) {
      return res.status(404).json({ success: false, message: 'No account found with that email address' });
    }

    if (user.isDeleted) {
      return res.status(403).json({
        success: false,
        message: 'This account has been deleted.',
      });
    }

    if (!user.isActive) {
      return res.status(403).json({ success: false, message: 'Account is deactivated' });
    }

    if (user.isEmailVerified !== false) {
      return res.status(400).json({
        success: false,
        message: 'This email is already verified. Please sign in.',
      });
    }

    const { code, hashed, expiresAt } = await createHashedOtp();
    user.emailVerificationCode = hashed;
    user.emailVerificationExpires = expiresAt;
    user.emailVerificationAttempts = 0;
    await user.save({ validateBeforeSave: false });

    try {
      const emailResult = await sendSignupOtpEmail({
        to: user.email,
        name: user.name,
        code,
      });

      if (emailResult && (emailResult.renderBlocked || emailResult.sandboxForwarded)) {
        return res.json({
          success: true,
          message: emailResult.message || 'Verification OTP sent!',
        });
      }
    } catch (emailErr) {
      console.error('[Email Service] Failed to resend signup OTP:', emailErr);
      const detail = emailErr?.message || 'Email delivery failed';
      return res.status(500).json({
        success: false,
        message: `Unable to deliver verification OTP email: ${detail}`,
        error: detail,
      });
    }

    res.json({
      success: true,
      message: `A new 6-digit verification OTP has been sent to ${user.email}.`,
    });
  } catch (err) {
    console.error('resendSignupOtp error:', err);
    res.status(500).json({ success: false, message: 'Server error resending verification OTP' });
  }
};

/**
 * POST /api/auth/login
 * Body: { email, password }
 */
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    // Explicitly select password & brute-force lockout fields (select:false)
    const user = await User.findOne({ email: email.toLowerCase() })
      .setOptions({ includeDeleted: true })
      .select('+password +failedLoginAttempts +lockUntil +lastFailedLoginAt');

    if (user) {
      req.attemptedUser = user;
    }

    if (!user) {
      res.locals.activityNote = 'Failed login: account not found';
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    if (user.isDeleted) {
      return res.status(403).json({
        success: false,
        message: 'This account has been deleted.',
      });
    }

    if (!user.isActive) {
      return res.status(403).json({ success: false, message: 'Account is deactivated' });
    }

    // Check active per-account exponential lockout before checking password
    if (user.lockUntil && new Date(user.lockUntil).getTime() > Date.now()) {
      const retryMins = Math.max(1, Math.ceil((new Date(user.lockUntil).getTime() - Date.now()) / 60000));
      res.locals.activityNote = `Blocked: account locked (${retryMins}m remaining)`;
      return res.status(429).json({
        success: false,
        message: `Too many failed login attempts for this account. Please try again in ${retryMins} minute${retryMins === 1 ? '' : 's'}, or use Forgot Password to unlock.`,
      });
    }

    if (!(await user.comparePassword(password))) {
      const nowMs = Date.now();
      const lastFailedMs = user.lastFailedLoginAt ? new Date(user.lastFailedLoginAt).getTime() : 0;
      const isStaleWindow = !lastFailedMs || nowMs - lastFailedMs > STALE_FAILED_WINDOW_MS;
      const nextAttempts = isStaleWindow ? 1 : (user.failedLoginAttempts || 0) + 1;

      user.failedLoginAttempts = nextAttempts;
      user.lastFailedLoginAt = new Date(nowMs);

      if (nextAttempts >= LOGIN_LOCK_THRESHOLD) {
        const lockMinutes = Math.min(
          MAX_LOCK_MINUTES,
          BASE_LOCK_MINUTES * Math.pow(2, nextAttempts - LOGIN_LOCK_THRESHOLD)
        );
        user.lockUntil = new Date(nowMs + lockMinutes * 60 * 1000);
        await user.save({ validateBeforeSave: false });
        res.locals.activityNote = `Account locked (${lockMinutes}m) after ${nextAttempts} failed login attempts`;
        return res.status(429).json({
          success: false,
          message: `Account temporarily locked for ${lockMinutes} minute${lockMinutes === 1 ? '' : 's'} due to repeated failed login attempts.`,
        });
      }

      user.lockUntil = null;
      await user.save({ validateBeforeSave: false });
      res.locals.activityNote = `Failed login: wrong password (attempt ${nextAttempts}/${LOGIN_LOCK_THRESHOLD})`;
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    if (user.isEmailVerified === false) {
      res.locals.activityNote = 'Blocked login: email not verified yet';
      return res.status(403).json({
        success: false,
        requiresVerification: true,
        email: user.email,
        message: 'Please verify your email address with the 6-digit OTP before signing in.',
      });
    }

    // Successful login: clear any prior failed-attempt counters/locks
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    user.lastFailedLoginAt = null;
    user.lastLogin = new Date();

    await user.save({ validateBeforeSave: false });
    req.user = user;
    res.locals.activityNote = 'Logged in successfully';

    sendTokenResponse(user, 200, res, 'Logged in successfully');
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error during login' });
  }
};

/**
 * POST /api/auth/logout
 * Clears the secure httpOnly token cookie.
 */
exports.logout = async (req, res) => {
  const { httpOnly, secure, sameSite, path, domain } = buildAuthCookieOptions(req);
  res.clearCookie('token', {
    httpOnly,
    secure,
    sameSite,
    path,
    ...(domain ? { domain } : {}),
  });
  res.json({ success: true, message: 'Logged out successfully' });
};

const MAX_SHIFT_HOURS = 14;
const MAX_SHIFT_MINUTES = MAX_SHIFT_HOURS * 60; // 840 minutes
const MAX_SHIFT_MS = MAX_SHIFT_MINUTES * 60 * 1000;

/**
 * Checks if a clocked-in user has exceeded MAX_SHIFT_HOURS (14 hours).
 * If exceeded, automatically closes the shift, creates an AttendanceLog with autoClockedOut: true,
 * and sets isClockedIn: false.
 */
const autoClockOutIfExceeded = async (user) => {
  if (!user || !user.isClockedIn || !user.lastClockIn) return user;

  const clockInTime = new Date(user.lastClockIn);
  const elapsedMs = Date.now() - clockInTime.getTime();

  if (elapsedMs > MAX_SHIFT_MS) {
    const clockOutTime = new Date(clockInTime.getTime() + MAX_SHIFT_MS);
    await AttendanceLog.create({
      user: user._id,
      clockIn: clockInTime,
      clockOut: clockOutTime,
      durationMinutes: MAX_SHIFT_MINUTES,
      clockInIp: user.lastClockInIp || null,
      clockInReportedIp: user.lastClockInReportedIp || null,
      clockOutIp: null,
      clockOutReportedIp: null,
      autoClockedOut: true,
    });

    user.isClockedIn = false;
    user.lastClockOut = clockOutTime;
    await user.save({ validateBeforeSave: false });
  }

  return user;
};

exports.autoClockOutIfExceeded = autoClockOutIfExceeded;
exports.buildAuthCookieOptions = buildAuthCookieOptions;

/**
 * GET /api/auth/me
 * Returns the currently authenticated user.
 */
exports.getMe = async (req, res) => {
  try {
    // req.user is already fetched in protect middleware
    if (!req.user) return res.status(404).json({ success: false, message: 'User not found' });

    let user = req.user;
    if (user.isClockedIn) {
      user = await autoClockOutIfExceeded(user);
    }

    const publicUser =
      typeof user.toPublicJSON === 'function' ? user.toPublicJSON() : user;

    const response = {
      success: true,
      message: 'Session fetched successfully',
      user: publicUser,
    };

    if (!user.isSuperAdmin || req.impersonator) {
      const coverage = await checkUserSubscriptionCoverage(user._id);
      response.subscription = coverage.subscription;
      if (coverage.isCoveredByAdmin) {
        response.isCoveredByAdmin = true;
        if (coverage.coveringAdminName) {
          response.coveringAdminName = coverage.coveringAdminName;
        }
      }
      if (coverage.ownedProjectsCount > 0) {
        response.ownedProjectsCount = coverage.ownedProjectsCount;
      }
    }

    if (req.impersonator) {
      response.isImpersonating = true;
      response.impersonator = {
        _id: req.impersonator._id,
        name: req.impersonator.name,
        email: req.impersonator.email,
      };
    }

    res.json(response);
  } catch (err) {
    console.error('getMe error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * POST /api/auth/stop-impersonation
 * Restores the original Super Admin session from an active impersonation session.
 */
exports.stopImpersonation = async (req, res) => {
  try {
    if (!req.impersonator) {
      return res.status(400).json({
        success: false,
        message: 'You are not currently viewing another user account.',
      });
    }

    const superAdmin = await User.findById(req.impersonator._id);
    if (!superAdmin || !superAdmin.isActive || !superAdmin.isSuperAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Original Super Admin account is no longer valid.',
      });
    }

    sendTokenResponse(superAdmin, 200, res, 'Returned to Super Admin session');
  } catch (err) {
    console.error('stopImpersonation error:', err);
    res.status(500).json({ success: false, message: 'Failed to exit user view' });
  }
};

/**
 * PATCH /api/auth/me
 * Update name or avatar (not password — use /change-password).
 */
exports.updateMe = async (req, res) => {
  try {
    const allowed = ['name', 'avatar', 'projectAddPrivacy', 'timezone'];
    const updates = {};
    allowed.forEach((field) => {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    });

    if (updates.timezone !== undefined) {
      const { isValidTimeZone } = require('../utils/timezone');
      if (updates.timezone !== null && !isValidTimeZone(updates.timezone)) {
        return res.status(400).json({ success: false, message: 'Invalid time zone' });
      }
    }

    if (updates.projectAddPrivacy && !['anyone', 'nobody', 'request'].includes(updates.projectAddPrivacy)) {
      return res.status(400).json({ success: false, message: 'Invalid privacy setting. Must be "anyone", "nobody", or "request"' });
    }

    if (req.body.preferences !== undefined) {
      if (!req.body.preferences || typeof req.body.preferences !== 'object' || Array.isArray(req.body.preferences)) {
        return res.status(400).json({ success: false, message: 'Invalid preferences payload' });
      }
      const prefKeys = ['emailNotifs', 'pushNotifs', 'darkMode'];
      for (const key of prefKeys) {
        if (req.body.preferences[key] !== undefined) {
          if (typeof req.body.preferences[key] !== 'boolean') {
            return res.status(400).json({ success: false, message: `Preference "${key}" must be a boolean` });
          }
          updates[`preferences.${key}`] = req.body.preferences[key];
        }
      }
    }

    const user = await User.findByIdAndUpdate(req.user._id, updates, {
      new: true,
      runValidators: true,
    });

    res.json({ success: true, message: 'Profile updated successfully', user: user.toPublicJSON() });
  } catch (err) {
    if (err.name === 'ValidationError') {
      const messages = Object.values(err.errors).map((e) => e.message);
      return res.status(400).json({ success: false, message: messages.join(', ') });
    }
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * POST /api/auth/avatar
 * Uploads user avatar to Cloudinary with automatic face-detection crop & compression
 * Body: { image: string (base64 data URI) }
 */
exports.uploadAvatar = async (req, res) => {
  try {
    const { image } = req.body;
    if (!image) {
      return res.status(400).json({ success: false, message: 'Image data is required' });
    }

    if (typeof image !== 'string' || !image.startsWith('data:image/')) {
      return res.status(400).json({ success: false, message: 'Invalid image format. Expected a valid image data URI.' });
    }

    let avatarUrl = '';
    const cl = getCloudinary();

    if (cl) {
      // Real Cloudinary upload with face-detection thumbnail & auto-compression
      const uploadRes = await cl.uploader.upload(image, {
        folder: 'taskforge_avatars',
        transformation: [
          { width: 300, height: 300, crop: 'thumb', gravity: 'face' },
          { quality: 'auto', fetch_format: 'auto' },
        ],
      });
      avatarUrl = uploadRes.secure_url;
    } else {
      // Safe fallback if Cloudinary API keys are not configured: enforce 350KB max limit
      const approxSizeInBytes = (image.length * 3) / 4;
      if (approxSizeInBytes > 350 * 1024) {
        return res.status(400).json({
          success: false,
          message: 'Avatar image exceeds 350KB limit for direct database storage. Please configure Cloudinary or upload a smaller image.',
        });
      }
      avatarUrl = image;
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { avatar: avatarUrl },
      { new: true }
    );

    res.json({
      success: true,
      message: cl ? 'Avatar uploaded to Cloudinary successfully' : 'Avatar updated successfully',
      avatar: avatarUrl,
      user: updatedUser.toPublicJSON(),
      isCloudinary: Boolean(cl),
    });
  } catch (err) {
    console.error('Avatar upload error:', err);
    res.status(500).json({ success: false, message: err.message || 'Failed to upload avatar' });
  }
};

/**
 * DELETE /api/auth/avatar
 * Removes user avatar and resets back to initials
 */
exports.deleteAvatar = async (req, res) => {
  try {
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { avatar: null },
      { new: true }
    );

    res.json({
      success: true,
      message: 'Avatar removed successfully',
      user: updatedUser.toPublicJSON(),
    });
  } catch (err) {
    console.error('Avatar delete error:', err);
    res.status(500).json({ success: false, message: 'Failed to remove avatar' });
  }
};

/**
 * POST /api/auth/me/delete-otp
 * Body: { password }
 * Verifies current password and emails a 6-digit OTP to confirm account deletion.
 */
exports.requestDeleteAccountOtp = async (req, res) => {
  try {
    if (req.impersonator) {
      return res.status(403).json({
        success: false,
        message: 'Cannot delete an account while impersonating.',
      });
    }

    if (req.user?.isSuperAdmin) {
      return res.status(400).json({
        success: false,
        message: 'For security, you cannot delete your own Super Admin account.',
      });
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      return res.status(400).json({
        success: false,
        message: 'Current password is required to request an account deletion OTP.',
      });
    }

    const user = await User.findById(req.user._id).select('+password +deleteAccountCode +deleteAccountExpires +deleteAccountAttempts');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (!(await user.comparePassword(password))) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect' });
    }

    const { code, hashed, expiresAt } = await createHashedOtp();
    user.deleteAccountCode = hashed;
    user.deleteAccountExpires = expiresAt;
    user.deleteAccountAttempts = 0;
    await user.save({ validateBeforeSave: false });

    try {
      const emailResult = await sendAccountDeleteOtpEmail({
        to: user.email,
        name: user.name,
        code,
      });

      res.locals.activityNote = 'Account deletion OTP sent';
      if (emailResult && (emailResult.renderBlocked || emailResult.sandboxForwarded)) {
        return res.json({
          success: true,
          message: emailResult.message || 'Verification OTP sent!',
        });
      }
    } catch (emailErr) {
      console.error('[Email Service] Failed to send account deletion OTP:', emailErr);
      const detail = emailErr?.message || 'Email delivery failed';
      return res.status(500).json({
        success: false,
        message: `Unable to deliver verification OTP email: ${detail}`,
        error: detail,
      });
    }

    res.json({
      success: true,
      message: `A 6-digit verification OTP has been sent to ${user.email}.`,
    });
  } catch (err) {
    console.error('requestDeleteAccountOtp error:', err);
    res.status(500).json({ success: false, message: 'Failed to send account deletion OTP' });
  }
};

/**
 * DELETE /api/auth/me
 * Body: { password, code, consent }
 * Requires current password, valid 6-digit email OTP, and explicit deletion consent.
 * Soft-deletes the authenticated user's own account and clears their session.
 */
exports.deleteMyAccount = async (req, res) => {
  try {
    if (req.impersonator) {
      return res.status(403).json({
        success: false,
        message: 'Cannot delete an account while impersonating.',
      });
    }

    if (req.user?.isSuperAdmin) {
      return res.status(400).json({
        success: false,
        message: 'For security, you cannot delete your own Super Admin account.',
      });
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const code = req.body?.code !== undefined && req.body?.code !== null ? String(req.body.code).trim() : '';
    const hasConsent = req.body?.consent === true;

    if (!hasConsent) {
      return res.status(400).json({
        success: false,
        message: 'Please confirm your consent that your account and its data will be deleted permanently.',
      });
    }

    if (!password || !code) {
      return res.status(400).json({
        success: false,
        message: 'Current password and 6-digit verification OTP are required.',
      });
    }

    const user = await User.findById(req.user._id).select('+password +deleteAccountCode +deleteAccountExpires +deleteAccountAttempts');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (!(await user.comparePassword(password))) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect' });
    }

    if (!user.deleteAccountCode || !user.deleteAccountExpires) {
      return res.status(400).json({
        success: false,
        message: 'No account deletion OTP has been requested. Please request an OTP first.',
      });
    }

    if (new Date() > new Date(user.deleteAccountExpires)) {
      user.deleteAccountCode = undefined;
      user.deleteAccountExpires = undefined;
      user.deleteAccountAttempts = 0;
      await user.save({ validateBeforeSave: false });
      return res.status(400).json({
        success: false,
        message: 'Account deletion OTP has expired. Please request a new OTP.',
      });
    }

    if ((user.deleteAccountAttempts || 0) >= MAX_OTP_ATTEMPTS) {
      user.deleteAccountCode = undefined;
      user.deleteAccountExpires = undefined;
      user.deleteAccountAttempts = 0;
      await user.save({ validateBeforeSave: false });
      return res.status(429).json({
        success: false,
        message: 'Too many incorrect OTP attempts. For your security, this OTP has been revoked. Please request a new one.',
      });
    }

    const isOtpMatch = await bcrypt.compare(code, user.deleteAccountCode);
    if (!isOtpMatch) {
      user.deleteAccountAttempts = (user.deleteAccountAttempts || 0) + 1;
      const attemptsLeft = Math.max(0, MAX_OTP_ATTEMPTS - user.deleteAccountAttempts);

      if (attemptsLeft === 0) {
        user.deleteAccountCode = undefined;
        user.deleteAccountExpires = undefined;
        user.deleteAccountAttempts = 0;
        await user.save({ validateBeforeSave: false });
        return res.status(429).json({
          success: false,
          message: 'Too many incorrect OTP attempts. This OTP has been revoked. Please request a new one.',
        });
      }

      await user.save({ validateBeforeSave: false });
      return res.status(400).json({
        success: false,
        message: `Invalid verification OTP. ${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} remaining.`,
      });
    }

    if (user.isClockedIn) {
      user.isClockedIn = false;
      user.lastClockOut = new Date();
    }
    user.deleteAccountCode = undefined;
    user.deleteAccountExpires = undefined;
    user.deleteAccountAttempts = 0;
    user.isActive = false;
    await user.softDelete(user._id);

    const { httpOnly, secure, sameSite, path, domain } = buildAuthCookieOptions(req);
    res.clearCookie('token', {
      httpOnly,
      secure,
      sameSite,
      path,
      ...(domain ? { domain } : {}),
    });

    res.locals.activityNote = 'Account deleted by user';
    res.json({
      success: true,
      softDeleted: true,
      message: 'Your account has been deleted.',
    });
  } catch (err) {
    console.error('deleteMyAccount error:', err);
    res.status(500).json({ success: false, message: 'Failed to delete account' });
  }
};

/**
 * POST /api/auth/change-password
 * Body: { currentPassword, newPassword }
 */
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Both fields are required' });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!(await user.comparePassword(currentPassword))) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect' });
    }

    user.password = newPassword;
    await user.save();

    sendTokenResponse(user, 200, res);
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * POST /api/auth/forgot-password
 * Body: { email }
 */
exports.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    if (!normalizedEmail) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    const user = await User.findOne({ email: normalizedEmail }).select('+resetPasswordCode +resetPasswordExpires');
    if (!user) {
      return res.status(404).json({ success: false, message: 'No account found with that email address' });
    }

    if (!user.isActive) {
      return res.status(403).json({ success: false, message: 'Account is deactivated' });
    }

    // Generate a 6-digit verification code
    const resetCode = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    const hashedCode = await bcrypt.hash(resetCode, 10);
    user.resetPasswordCode = hashedCode;
    user.resetPasswordExpires = expiresAt;
    user.resetPasswordAttempts = 0; // Reset failed attempts counter on new code generation
    await user.save({ validateBeforeSave: false });

    // Send the password reset email
    try {
      const emailResult = await sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        code: resetCode,
      });

      if (emailResult && (emailResult.renderBlocked || emailResult.sandboxForwarded)) {
        return res.json({
          success: true,
          message: emailResult.message || 'Verification code sent!',
        });
      }
    } catch (emailErr) {
      console.error('[Email Service] Failed to send password reset email:', emailErr);
      const detail = emailErr?.message || 'SMTP delivery failed';
      return res.status(500).json({
        success: false,
        message: `Unable to deliver verification email: ${detail}`,
        error: detail,
      });
    }

    res.json({
      success: true,
      message: 'A 6-digit verification code has been sent to your email address.',
    });
  } catch (err) {
    console.error('forgotPassword error:', err);
    res.status(500).json({ success: false, message: 'Server error processing password reset request' });
  }
};

const MAX_RESET_ATTEMPTS = 5;

/**
 * POST /api/auth/reset-password
 * Body: { email, code, newPassword }
 * Protected against brute-force attacks via maximum attempt tracking & revocation.
 */
exports.resetPassword = async (req, res) => {
  try {
    const { email, code, newPassword } = req.body;
    if (!email || !code || !newPassword) {
      return res.status(400).json({ success: false, message: 'Email, reset code, and new password are required' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select(
      '+password +resetPasswordCode +resetPasswordExpires +resetPasswordAttempts'
    );
    if (!user) {
      return res.status(404).json({ success: false, message: 'No account found with that email address' });
    }

    if (!user.resetPasswordCode || !user.resetPasswordExpires) {
      return res.status(400).json({ success: false, message: 'No password reset was requested for this account' });
    }

    if (new Date() > new Date(user.resetPasswordExpires)) {
      user.resetPasswordCode = undefined;
      user.resetPasswordExpires = undefined;
      user.resetPasswordAttempts = 0;
      await user.save({ validateBeforeSave: false });
      return res.status(400).json({ success: false, message: 'Password reset code has expired. Please request a new one.' });
    }

    // Check if max failed attempts reached
    if ((user.resetPasswordAttempts || 0) >= MAX_RESET_ATTEMPTS) {
      user.resetPasswordCode = undefined;
      user.resetPasswordExpires = undefined;
      user.resetPasswordAttempts = 0;
      await user.save({ validateBeforeSave: false });
      return res.status(429).json({
        success: false,
        message: 'Too many incorrect verification attempts. For your security, this reset code has been revoked. Please request a new code.',
      });
    }

    const isMatch = await bcrypt.compare(String(code).trim(), user.resetPasswordCode);
    if (!isMatch) {
      user.resetPasswordAttempts = (user.resetPasswordAttempts || 0) + 1;
      const attemptsLeft = Math.max(0, MAX_RESET_ATTEMPTS - user.resetPasswordAttempts);

      if (attemptsLeft === 0) {
        user.resetPasswordCode = undefined;
        user.resetPasswordExpires = undefined;
        user.resetPasswordAttempts = 0;
        await user.save({ validateBeforeSave: false });
        return res.status(429).json({
          success: false,
          message: 'Too many incorrect attempts. This password reset code has been revoked. Please request a new code.',
        });
      }

      await user.save({ validateBeforeSave: false });
      return res.status(400).json({
        success: false,
        message: `Invalid reset code. ${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} remaining before the code is revoked.`,
      });
    }

    // Password reset successful: update password, verify email ownership, wipe reset token state & unlock account
    user.password = newPassword;
    user.isEmailVerified = true;
    user.emailVerificationCode = undefined;
    user.emailVerificationExpires = undefined;
    user.emailVerificationAttempts = 0;
    user.resetPasswordCode = undefined;
    user.resetPasswordExpires = undefined;
    user.resetPasswordAttempts = 0;
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    user.lastFailedLoginAt = null;
    await user.save();

    res.json({
      success: true,
      message: 'Password reset successfully! You can now sign in with your new password.',
    });
  } catch (err) {
    console.error('resetPassword error:', err);
    res.status(500).json({ success: false, message: 'Server error resetting password' });
  }
};

/**
 * POST /api/auth/clock-in
 * Marks the user as clocked in.
 */
exports.clockIn = async (req, res) => {
  try {
    let user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    // If user was previously clocked in and exceeded 14h, auto-close old shift first
    if (user.isClockedIn) {
      user = await autoClockOutIfExceeded(user);
    }

    const { serverIp, clientReportedIp } = resolveIpPair(req);

    // Optional workspace office IP / CIDR policy check
    let policyEval = { hasRules: false, allowed: null, matchedRule: null };
    try {
      const setting = await WorkspaceSetting.findOne({ key: 'global' }).lean();
      if (setting && Array.isArray(setting.allowedOfficeIps) && setting.allowedOfficeIps.length > 0) {
        policyEval = evaluateIpPolicy(serverIp, setting.allowedOfficeIps);
        if (setting.strictEnforcement && !req.user?.isSuperAdmin && !policyEval.allowed) {
          return res.status(403).json({
            success: false,
            outsideOfficePolicy: true,
            ip: serverIp,
            message: `Check-in blocked: your IP (${serverIp || 'unknown'}) is outside the workspace allowed office IP / subnet rules.`,
          });
        }
      }
    } catch {
      // Do not fail check-in if optional policy lookup cannot be read (e.g. unit test mocks)
    }

    user.isClockedIn = true;
    user.lastClockIn = new Date();
    user.lastClockInIp = serverIp;
    user.lastClockInReportedIp = clientReportedIp;
    await user.save({ validateBeforeSave: false });

    void emitAttendanceToTeam(user._id, 'attendance:updated', {
      isClockedIn: true,
      ip: serverIp,
    });

    res.json({
      success: true,
      message: 'Clocked in successfully',
      user: user.toPublicJSON(),
      ip: serverIp,
      reportedIp: clientReportedIp,
      policyAllowed: policyEval.allowed,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * POST /api/auth/clock-out
 * Marks the user as clocked out.
 */
exports.clockOut = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const { serverIp, clientReportedIp } = resolveIpPair(req);

    if (user.lastClockIn) {
      const now = new Date();
      const clockInTime = new Date(user.lastClockIn);
      const rawDurationMinutes = Math.floor((now.getTime() - clockInTime.getTime()) / 60000);
      const isAutoCapped = rawDurationMinutes > MAX_SHIFT_MINUTES;
      const durationMinutes = isAutoCapped ? MAX_SHIFT_MINUTES : Math.max(0, rawDurationMinutes);
      const clockOutTime = isAutoCapped
        ? new Date(clockInTime.getTime() + MAX_SHIFT_MS)
        : now;

      await AttendanceLog.create({
        user: user._id,
        clockIn: clockInTime,
        clockOut: clockOutTime,
        durationMinutes,
        clockInIp: user.lastClockInIp || null,
        clockInReportedIp: user.lastClockInReportedIp || null,
        clockOutIp: serverIp,
        clockOutReportedIp: clientReportedIp,
        autoClockedOut: isAutoCapped,
      });

      user.lastClockOut = clockOutTime;
    }

    user.lastClockOutIp = serverIp;
    user.lastClockOutReportedIp = clientReportedIp;
    user.isClockedIn = false;
    await user.save({ validateBeforeSave: false });

    void emitAttendanceToTeam(user._id, 'attendance:updated', {
      isClockedIn: false,
      ip: serverIp,
    });

    res.json({
      success: true,
      message: 'Clocked out successfully',
      user: user.toPublicJSON(),
      ip: serverIp,
      reportedIp: clientReportedIp,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};