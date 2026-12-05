const mongoose = require('mongoose');

/** One optional "energy today" answer per person per day, given at clock-in. */
const checkInSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Calendar day in the person's own time zone, YYYY-MM-DD.
    day: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    energy: { type: Number, required: true, min: 1, max: 5 },
  },
  { timestamps: true }
);

checkInSchema.index({ user: 1, day: 1 }, { unique: true });
checkInSchema.index({ day: 1 });

module.exports = mongoose.model('CheckIn', checkInSchema);
