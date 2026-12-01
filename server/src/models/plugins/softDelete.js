const mongoose = require('mongoose');

/**
 * Mongoose Soft Delete Plugin
 * - Adds `isDeleted`, `deletedAt`, and `deletedBy` fields to the schema.
 * - Automatically excludes soft-deleted documents from queries unless
 *   `setOptions({ includeDeleted: true })` is set or `isDeleted` is explicitly queried.
 * - Provides `.softDelete(userId)` and `.restore()` instance methods.
 */
function softDeletePlugin(schema) {
  schema.add({
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  });

  // Automatically filter out soft-deleted docs on standard Mongoose find/count/distinct queries
  schema.pre(/^find|countDocuments|distinct/, function () {
    const opts = typeof this.getOptions === 'function' ? this.getOptions() : {};
    const filter = typeof this.getFilter === 'function' ? this.getFilter() : {};

    if (!opts.includeDeleted && filter.isDeleted === undefined) {
      this.where({ isDeleted: { $ne: true } });
    }
  });

  // Automatically filter out soft-deleted docs in aggregation pipelines unless opted out
  schema.pre('aggregate', function () {
    const opts = this.options || {};
    if (opts.includeDeleted) return;

    const pipeline = this.pipeline();
    const hasDeletedMatch = pipeline.some(
      (stage) => stage.$match && stage.$match.isDeleted !== undefined
    );

    if (!hasDeletedMatch) {
      // If pipeline starts with $geoNear, $match must come after it; otherwise prepend
      if (pipeline.length > 0 && pipeline[0].$geoNear) {
        pipeline.splice(1, 0, { $match: { isDeleted: { $ne: true } } });
      } else {
        pipeline.unshift({ $match: { isDeleted: { $ne: true } } });
      }
    }
  });

  schema.methods.softDelete = function (userId = null) {
    this.isDeleted = true;
    this.deletedAt = new Date();
    this.deletedBy = userId;
    return this.save({ validateBeforeSave: false });
  };

  schema.methods.restore = function () {
    this.isDeleted = false;
    this.deletedAt = null;
    this.deletedBy = null;
    return this.save({ validateBeforeSave: false });
  };
}

module.exports = softDeletePlugin;
