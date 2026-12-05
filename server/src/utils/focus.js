/**
 * Focus mode: while a user's timer runs they're "focusing". Non-urgent
 * notifications are stored as held and delivered together when focus ends.
 */
const MAX_FOCUS_MINUTES = 4 * 60;
const DEFAULT_FOCUS_MINUTES = 60;

// System notices (billing, security, admin) always get through.
const HOLDABLE_TYPES = new Set(['mention', 'comment', 'status', 'assignment', 'kudos']);

function isFocusing(user, now = new Date()) {
  return Boolean(user && user.focusUntil && new Date(user.focusUntil) > now);
}

function shouldHold(type, recipient, now = new Date()) {
  return HOLDABLE_TYPES.has(type) && isFocusing(recipient, now);
}

function clampFocusMinutes(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_FOCUS_MINUTES;
  return Math.min(Math.round(n), MAX_FOCUS_MINUTES);
}

/**
 * Ends focus for a user and delivers anything held, as one realtime event.
 * Safe to call repeatedly. Returns the number of released notifications.
 */
async function endFocus(userId) {
  const User = require('../models/User');
  const Notification = require('../models/Notification');
  const { emitToUser } = require('./realtime');

  await User.updateOne({ _id: userId }, { $set: { focusUntil: null, focusTask: null } });
  const held = await Notification.find({ recipient: userId, held: true }).select('_id type text').lean();
  if (!held.length) return 0;

  await Notification.updateMany({ _id: { $in: held.map((n) => n._id) } }, { $set: { held: false } });
  try {
    const mentions = held.filter((n) => n.type === 'mention').length;
    emitToUser(userId, 'notifications:released', { count: held.length, mentions });
  } catch {
    // realtime is best-effort
  }
  return held.length;
}

/** Releases focus sessions that ran out without an explicit stop (closed tab, etc.). */
async function releaseExpiredFocus(now = new Date()) {
  const User = require('../models/User');
  const expired = await User.find({ focusUntil: { $ne: null, $lte: now } }).select('_id').lean();
  for (const u of expired) {
    await endFocus(u._id);
  }
  return expired.length;
}

module.exports = {
  isFocusing,
  shouldHold,
  clampFocusMinutes,
  endFocus,
  releaseExpiredFocus,
  HOLDABLE_TYPES,
  DEFAULT_FOCUS_MINUTES,
  MAX_FOCUS_MINUTES,
};
