const mongoose = require('mongoose');
const softDeletePlugin = require('./plugins/softDelete');

const faqSchema = new mongoose.Schema(
  {
    question: {
      type: String,
      required: [true, 'Question is required'],
      trim: true,
      minlength: [5, 'Question must be at least 5 characters'],
      maxlength: [200, 'Question cannot exceed 200 characters'],
    },
    // Markdown; rendered safely (no raw HTML) on the public site.
    answer: {
      type: String,
      required: [true, 'Answer is required'],
      maxlength: [5000, 'Answer cannot exceed 5000 characters'],
    },
    category: {
      type: String,
      trim: true,
      maxlength: [40, 'Category cannot exceed 40 characters'],
      default: 'General',
    },
    status: {
      type: String,
      enum: ['draft', 'published'],
      default: 'draft',
      index: true,
    },
    // Also shown in the landing page FAQ section (the /faq page shows every published FAQ).
    showOnHome: { type: Boolean, default: true },
    // Lower comes first.
    order: { type: Number, default: 0, index: true },
    publishedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

faqSchema.index({ status: 1, order: 1 });

// Deleted FAQs go to the admin Trash (restore or delete forever).
faqSchema.plugin(softDeletePlugin);

module.exports = mongoose.model('Faq', faqSchema);
