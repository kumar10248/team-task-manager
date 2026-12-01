const mongoose = require('mongoose');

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
    path: {
      type: String,
      required: true,
    },
    statusCode: {
      type: Number,
      required: true,
    },
    ip: {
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

apiActivityLogSchema.index({ createdAt: -1 });
apiActivityLogSchema.index({ ip: 1, createdAt: -1 });
apiActivityLogSchema.index({ user: 1, createdAt: -1 });
apiActivityLogSchema.index({ method: 1, statusCode: 1, createdAt: -1 });

module.exports = mongoose.model('ApiActivityLog', apiActivityLogSchema);
