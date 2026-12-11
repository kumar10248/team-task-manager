const mongoose = require('mongoose');
const softDeletePlugin = require('./plugins/softDelete');

const blogSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters'],
      maxlength: [160, 'Title cannot exceed 160 characters'],
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 180,
      match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug may only contain lowercase letters, numbers and dashes'],
    },
    excerpt: {
      type: String,
      trim: true,
      maxlength: [320, 'Excerpt cannot exceed 320 characters'],
      default: '',
    },
    // Markdown body; rendered safely (no raw HTML) on the public page.
    content: {
      type: String,
      required: [true, 'Content is required'],
      maxlength: [100000, 'Content is too long'],
    },
    coverImage: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    tags: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ['draft', 'published'],
      default: 'draft',
      index: true,
    },
    publishedAt: {
      type: Date,
      default: null,
      index: true,
    },
    metaTitle: { type: String, trim: true, maxlength: 70, default: '' },
    metaDescription: { type: String, trim: true, maxlength: 170, default: '' },
    readingMinutes: { type: Number, default: 1 },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    authorName: { type: String, trim: true, maxlength: 80, default: '' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

blogSchema.index({ status: 1, publishedAt: -1 });
blogSchema.index({ tags: 1 });

// Deleted posts go to the admin Trash (restore or delete forever) instead of vanishing.
blogSchema.plugin(softDeletePlugin);

module.exports = mongoose.model('Blog', blogSchema);
