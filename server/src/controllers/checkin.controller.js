const CheckIn = require('../models/CheckIn');
const ProjectMember = require('../models/ProjectMember');
const Project = require('../models/Project');
const { buildMoraleTrend } = require('../utils/morale');
const { dayKey } = require('../utils/workload');

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Client sends its local calendar day; only accept today ± 1 (time zones), never backfills. */
function isPlausibleToday(day, now = new Date()) {
  if (!DAY_RE.test(day || '')) return false;
  const t = Date.parse(`${day}T12:00:00Z`);
  return Number.isFinite(t) && Math.abs(t - now.getTime()) <= 1.6 * DAY_MS;
}

/**
 * POST /api/auth/check-in  { energy: 1-5, day: 'YYYY-MM-DD' }
 * Records (or updates) today's optional energy answer.
 */
exports.submitCheckIn = async (req, res) => {
  try {
    const energy = Number(req.body?.energy);
    const day = String(req.body?.day || '');
    if (!Number.isInteger(energy) || energy < 1 || energy > 5) {
      return res.status(400).json({ success: false, message: 'Energy must be a whole number from 1 to 5' });
    }
    if (!isPlausibleToday(day)) {
      return res.status(400).json({ success: false, message: 'Check-ins can only be recorded for today' });
    }
    const checkIn = await CheckIn.findOneAndUpdate(
      { user: req.user._id, day },
      { $set: { energy } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    ).lean();
    res.json({ success: true, checkIn: { day: checkIn.day, energy: checkIn.energy } });
  } catch (err) {
    console.error('Check-in error:', err);
    res.status(500).json({ success: false, message: 'Failed to save check-in' });
  }
};

/** GET /api/auth/check-in?day=YYYY-MM-DD — has the caller answered today? */
exports.getMyCheckIn = async (req, res) => {
  try {
    const day = String(req.query.day || '');
    if (!DAY_RE.test(day)) return res.status(400).json({ success: false, message: 'day is required' });
    const checkIn = await CheckIn.findOne({ user: req.user._id, day }).select('day energy').lean();
    res.json({ success: true, checkIn: checkIn ? { day: checkIn.day, energy: checkIn.energy } : null });
  } catch (err) {
    console.error('Get check-in error:', err);
    res.status(500).json({ success: false, message: 'Failed to load check-in' });
  }
};

/**
 * GET /api/dashboard/morale?days=30&tzOffset=-330
 * Anonymous team energy trend for people in projects the caller administers,
 * plus the caller's own answers. Non-admins get only their own series.
 */
exports.getMorale = async (req, res) => {
  try {
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 7), 90);
    const rawOffset = parseInt(req.query.tzOffset, 10);
    const tz = Number.isFinite(rawOffset) && Math.abs(rawOffset) <= 14 * 60 ? rawOffset : 0;
    const now = new Date();
    const keys = [];
    for (let i = days - 1; i >= 0; i -= 1) keys.push(dayKey(new Date(now.getTime() - i * DAY_MS), tz));

    const adminMemberships = await ProjectMember.find({ user: req.user._id, role: 'admin' }).select('project').lean();
    const adminProjects = await Project.find({ _id: { $in: adminMemberships.map((m) => m.project) } }).select('_id').lean();

    let userIds = [req.user._id];
    let isTeamView = false;
    if (adminProjects.length) {
      const team = await ProjectMember.find({ project: { $in: adminProjects.map((p) => p._id) } }).select('user').lean();
      userIds = [...new Set([...team.map((m) => String(m.user)), String(req.user._id)])];
      isTeamView = userIds.length > 1;
    }

    const checkIns = await CheckIn.find({ user: { $in: userIds }, day: { $gte: keys[0], $lte: keys[keys.length - 1] } })
      .select('user day energy')
      .lean();

    const trend = buildMoraleTrend(checkIns, keys, req.user._id);
    if (!isTeamView) {
      // Personal view: never expose team aggregates.
      trend.series = trend.series.map((d) => ({ day: d.day, mine: d.mine, responses: 0, average: null, lowShare: null }));
      trend.overallAverage = null;
      trend.weekOverWeek = null;
    }
    res.json({ success: true, morale: { ...trend, isTeamView, teamSize: isTeamView ? userIds.length : 1 } });
  } catch (err) {
    console.error('Morale error:', err);
    res.status(500).json({ success: false, message: 'Failed to load morale trend' });
  }
};

exports._isPlausibleToday = isPlausibleToday;
