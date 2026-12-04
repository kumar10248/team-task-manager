const mongoose = require('mongoose');
const { ACTIVITY_CATEGORIES } = require('../utils/activityClassifier');

const rawTtlDays = parseInt(process.env.API_ACTIVITY_TTL_DAYS || '60', 10);
const API_ACTIVITY_TTL_DAYS = Number.isFinite(rawTtlDays)
  ? Math.min(365, Math.max(7, rawTtlDays))
  : 60;
const TTL_SECONDS = API_ACTIVITY_TTL_DAYS * 24 * 60 * 60;

const apiActivityLogSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    userName: {
      type: String,
      default: null,
    },
    userEmail: {
      type: String,
      default: null,
    },
    method: {
      type: String,
      required: true,
      uppercase: true,
    },
    category: {
      type: String,
      enum: ACTIVITY_CATEGORIES,
      default: 'READ',
    },
    actionLabel: {
      type: String,
      default: null,
    },
    path: {
      type: String,
      required: true,
    },
    statusCode: {
      type: Number,
      required: true,
    },
    // Authoritative server-observed IP (trusted proxy req.ip / socket)
    ip: {
      type: String,
      default: null,
    },
    serverIp: {
      type: String,
      default: null,
    },
    // Supplementary IP reported by client (body / X-Client-IP header), never trusted over serverIp
    clientReportedIp: {
      type: String,
      default: null,
    },
    userAgent: {
      type: String,
      default: null,
    },
    durationMs: {
      type: Number,
      default: 0,
    },
    outcomeMessage: {
      type: String,
      default: null,
    },
    requestPayload: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    responsePayload: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    impersonatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// MongoDB TTL auto-expiration keeps collection bounded and queries fast
apiActivityLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: TTL_SECONDS });
apiActivityLogSchema.index({ ip: 1, createdAt: -1 });
apiActivityLogSchema.index({ user: 1, createdAt: -1 });
apiActivityLogSchema.index({ method: 1, statusCode: 1, createdAt: -1 });
apiActivityLogSchema.index({ category: 1, createdAt: -1 });

const ApiActivityLog = mongoose.model('ApiActivityLog', apiActivityLogSchema);
ApiActivityLog.API_ACTIVITY_TTL_DAYS = API_ACTIVITY_TTL_DAYS;

module.exports = ApiActivityLog;
