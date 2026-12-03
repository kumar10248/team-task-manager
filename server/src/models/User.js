const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const softDeletePlugin = require('./plugins/softDelete');
const { ALL_PAGE_KEYS, getUserAllowedPages } = require('../utils/pageAccess');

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
  return {
    _id: this._id,
    name: this.name,
    email: this.email,
    avatar: this.avatar,
    isClockedIn: this.isClockedIn,
    lastClockIn: this.lastClockIn,
    lastClockOut: this.lastClockOut,
    lastClockInIp: this.lastClockInIp || null,
    lastClockInReportedIp: this.lastClockInReportedIp || null,
    lastClockOutIp: this.lastClockOutIp || null,
    lastClockOutReportedIp: this.lastClockOutReportedIp || null,
    projectAddPrivacy: this.projectAddPrivacy || 'anyone',
    isSuperAdmin: Boolean(this.isSuperAdmin),
    accessScope: this.isSuperAdmin || this.accessScope !== 'custom' ? 'all' : 'custom',
    allowedPages: getUserAllowedPages(this),
    pageAccessOverride: Boolean(this.pageAccessOverride),
    isActive: this.isActive !== false,
    createdAt: this.createdAt,
  };
};

userSchema.plugin(softDeletePlugin);

module.exports = mongoose.model('User', userSchema);