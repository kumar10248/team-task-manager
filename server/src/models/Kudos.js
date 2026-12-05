const mongoose = require('mongoose');

/**
 * A "thank you" tied to a concrete piece of work: a finished task,
 * a task comment, or a project doc.
 */
const kudosSchema = new mongoose.Schema(
  {
    from: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    to: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    targetType: { type: String, enum: ['task', 'comment', 'doc'], required: true },
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', default: null },
    commentId: { type: mongoose.Schema.Types.ObjectId, default: null },
    doc: { type: mongoose.Schema.Types.ObjectId, ref: 'Doc', default: null },
    // Snapshot so the recap still reads well if the task/doc is renamed or removed.
    targetTitle: { type: String, trim: true, maxlength: 200, default: '' },
    message: { type: String, trim: true, maxlength: 280, default: '' },
  },
  { timestamps: true }
);

// One kudos per giver, per recipient, per piece of work.
kudosSchema.index({ from: 1, to: 1, targetType: 1, task: 1, commentId: 1, doc: 1 }, { unique: true });
kudosSchema.index({ to: 1, createdAt: -1 });
kudosSchema.index({ project: 1, task: 1 });
kudosSchema.index({ project: 1, doc: 1 });

module.exports = mongoose.model('Kudos', kudosSchema);
