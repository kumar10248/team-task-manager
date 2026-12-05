const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null, // null for system notifications
    },
    type: {
      type: String,
      enum: ['mention', 'assignment', 'status', 'comment', 'system', 'invitation', 'kudos'],
      required: true,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
    },
    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      default: null,
    },
    invitation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProjectInvitation',
      default: null,
    },
    text: {
      type: String,
      required: true,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    // Held while the recipient is in focus mode; released as a batch afterwards.
    held: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, isRead: 1 });
notificationSchema.index({ recipient: 1, held: 1 });

notificationSchema.post('save', (doc) => {
  if (!doc || !doc.recipient || doc.held) return;
  try {
    const { emitToUser } = require('../utils/realtime');
    emitToUser(doc.recipient, 'notification:new', {
      _id: doc._id,
      type: doc.type,
      project: doc.project,
      task: doc.task,
      text: doc.text,
      createdAt: doc.createdAt,
    });
  } catch {
    // Do not disrupt notification persistence if realtime stream fails
  }
});

module.exports = mongoose.model('Notification', notificationSchema);
