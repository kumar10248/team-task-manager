const mongoose = require('mongoose');

const workspaceSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'global',
    },
    allowedOfficeIps: {
      type: [String],
      default: [],
    },
    strictEnforcement: {
      type: Boolean,
      default: false,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('WorkspaceSetting', workspaceSettingSchema);
