const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const softDeletePlugin = require('./plugins/softDelete');
const { ALL_PAGE_KEYS } = require('../utils/pageAccess');
const { serializePublicUser } = require('../utils/userSerializer');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [50, 'Name cannot exceed 50 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false, // Never return password by default
    },
    avatar: {
      type: String,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLogin: {
      type: Date,
      default: null,
    },
    isClockedIn: {
      type: Boolean,
      default: false,
    },
    lastClockIn: {
      type: Date,
      default: null,
    },
    lastClockOut: {
      type: Date,
      default: null,
    },
    lastClockInIp: {
      type: String,
      default: null,
    },
    lastClockInReportedIp: {
      type: String,
      default: null,
    },
    lastClockOutIp: {
      type: String,
      default: null,
    },
    lastClockOutReportedIp: {
      type: String,
      default: null,
    },
    failedLoginAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    lockUntil: {
      type: Date,
      default: null,
      select: false,
    },
    lastFailedLoginAt: {
      type: Date,
      default: null,
      select: false,
    },
    projectAddPrivacy: {
      type: String,
      enum: ['anyone', 'nobody', 'request'],
      default: 'anyone',
    },
    isSuperAdmin: {
      type: Boolean,
      default: false,
    },
    // Staff admin account created by the Super Admin; can open only the admin
    // pages and actions granted in `adminPermissions` (see utils/adminPermissions).
    isAdmin: {
      type: Boolean,
      default: false,
      index: true,
    },
    adminPermissions: {
      type: mongoose.Schema.Types.Mixed,
      default: undefined,
    },
    createdByAdmin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    accessScope: {
      type: String,
      enum: ['all', 'custom'],
      default: 'all',
    },
    allowedPages: {
      type: [String],
      enum: ALL_PAGE_KEYS,
      default: () => [...ALL_PAGE_KEYS],
    },
    pageAccessOverride: {
      type: Boolean,
      default: false,
    },
    isEmailVerified: {
      type: Boolean,
      default: true,
    },
    emailVerificationCode: {
      type: String,
      select: false,
    },
    emailVerificationExpires: {
      type: Date,
      select: false,
    },
    emailVerificationAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    deleteAccountCode: {
      type: String,
      select: false,
    },
    deleteAccountExpires: {
      type: Date,
      select: false,
    },
    deleteAccountAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    resetPasswordCode: {
      type: String,
      select: false,
    },
    resetPasswordExpires: {
      type: Date,
      select: false,
    },
    resetPasswordAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    // Focus mode: while set and in the future, non-urgent notifications are held.
    focusUntil: {
      type: Date,
      default: null,
    },
    focusTask: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      default: null,
    },
    adminNotificationsReadAt: {
      type: Date,
      default: null,
    },
    // IANA zone (e.g. "Asia/Kolkata"), detected from the browser; used for deadlines.
    timezone: {
      type: String,
      trim: true,
      maxlength: 64,
      default: null,
    },
    preferences: {
      emailNotifs: { type: Boolean, default: true },
      pushNotifs: { type: Boolean, default: false },
      darkMode: { type: Boolean, default: false },
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual: projects this user belongs to
userSchema.virtual('projects', {
  ref: 'ProjectMember',
  localField: '_id',
  foreignField: 'user',
});

// Hash password before saving
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;

  this.password = await bcrypt.hash(this.password, 12);
});

// Instance method: compare passwords
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// Instance method: safe public profile
userSchema.methods.toPublicJSON = function () {
  return serializePublicUser(this);
};

userSchema.plugin(softDeletePlugin);

module.exports = mongoose.model('User', userSchema);