const Faq = require('../models/Faq');

const PUBLIC_FIELDS = 'question answer category showOnHome order updatedAt';
const MAX_HOME_FAQS = 8;

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pickFaqFields(body) {
  const data = {};
  if (body.question !== undefined) data.question = String(body.question || '').trim();
  if (body.answer !== undefined) data.answer = String(body.answer || '').trim();
  if (body.category !== undefined) data.category = String(body.category || '').trim() || 'General';
  if (body.showOnHome !== undefined) data.showOnHome = Boolean(body.showOnHome);
  if (body.status !== undefined) data.status = body.status === 'published' ? 'published' : 'draft';
  return data;
}

function sendError(res, err, fallback) {
  if (err.name === 'ValidationError') {
    const first = Object.values(err.errors || {})[0];
    return res.status(400).json({ success: false, message: first?.message || 'Invalid FAQ data' });
  }
  if (err.name === 'CastError') {
    return res.status(404).json({ success: false, message: 'FAQ not found' });
  }
  console.error(fallback, err);
  return res.status(500).json({ success: false, message: fallback });
}

// ─── Public ──────────────────────────────────────────────────────────────────

/** GET /api/faqs?home=1 — published FAQs in display order (home=1: landing page subset) */
exports.listPublished = async (req, res) => {
  try {
    const home = req.query.home === '1' || req.query.home === 'true';
    const query = { status: 'published' };
    if (home) query.showOnHome = true;
    let q = Faq.find(query).select(PUBLIC_FIELDS).sort({ order: 1, createdAt: 1 });
    if (home) q = q.limit(MAX_HOME_FAQS);
    const faqs = await q.lean();
    const categories = Array.from(new Set(faqs.map((f) => f.category || 'General')));
    res.json({ success: true, faqs, categories });
  } catch (err) {
    sendError(res, err, 'Failed to load FAQs');
  }
};

// ─── Admin (permission-checked in admin.route.js) ────────────────────────────

/** GET /api/admin/faqs?search=&status= */
exports.adminList = async (req, res) => {
  try {
    const query = {};
    if (req.query.status === 'draft' || req.query.status === 'published') query.status = req.query.status;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search) {
      const rx = { $regex: escapeRegex(search), $options: 'i' };
      query.$or = [{ question: rx }, { answer: rx }, { category: rx }];
    }
    const [faqs, all, published, draft] = await Promise.all([
      Faq.find(query).sort({ order: 1, createdAt: 1 }).limit(500).lean(),
      Faq.countDocuments({}),
      Faq.countDocuments({ status: 'published' }),
      Faq.countDocuments({ status: 'draft' }),
    ]);
    res.json({ success: true, faqs, counts: { all, published, draft } });
  } catch (err) {
    sendError(res, err, 'Failed to load FAQs');
  }
};

/** POST /api/admin/faqs */
exports.adminCreate = async (req, res) => {
  try {
    const data = pickFaqFields(req.body || {});
    if (!data.question) return res.status(400).json({ success: false, message: 'Question is required' });
    if (!data.answer) return res.status(400).json({ success: false, message: 'Answer is required' });
    // New FAQs go to the end of the list.
    const last = await Faq.findOne({}).setOptions({ includeDeleted: true }).sort({ order: -1 }).select('order').lean();
    data.order = (last?.order ?? -1) + 1;
    data.createdBy = req.user._id;
    data.updatedBy = req.user._id;
    if (data.status === 'published') data.publishedAt = new Date();
    const faq = await Faq.create(data);
    res.locals.activityNote = `Created FAQ "${faq.question}"`;
    res.status(201).json({ success: true, message: 'FAQ created', faq });
  } catch (err) {
    sendError(res, err, 'Failed to create FAQ');
  }
};

/** PATCH /api/admin/faqs/:id */
exports.adminUpdate = async (req, res) => {
  try {
    const faq = await Faq.findById(req.params.id);
    if (!faq) return res.status(404).json({ success: false, message: 'FAQ not found' });
    const data = pickFaqFields(req.body || {});
    if (data.question !== undefined && !data.question) {
      return res.status(400).json({ success: false, message: 'Question is required' });
    }
    if (data.answer !== undefined && !data.answer) {
      return res.status(400).json({ success: false, message: 'Answer is required' });
    }
    if (data.status === 'published' && !faq.publishedAt) data.publishedAt = new Date();
    data.updatedBy = req.user._id;
    faq.set(data);
    await faq.save();
    res.locals.activityNote = `Updated FAQ "${faq.question}"`;
    res.json({ success: true, message: 'FAQ updated', faq });
  } catch (err) {
    sendError(res, err, 'Failed to update FAQ');
  }
};

/** PATCH /api/admin/faqs/reorder  { ids: [...] } — saves the given display order */
exports.adminReorder = async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
    if (!ids.length || ids.length > 500) {
      return res.status(400).json({ success: false, message: 'Send the FAQ ids in their new order' });
    }
    await Faq.bulkWrite(
      ids.map((id, index) => ({ updateOne: { filter: { _id: id }, update: { $set: { order: index } } } }))
    );
    res.locals.activityNote = 'Reordered FAQs';
    res.json({ success: true, message: 'FAQ order saved' });
  } catch (err) {
    sendError(res, err, 'Failed to reorder FAQs');
  }
};

/** DELETE /api/admin/faqs/:id — moves the FAQ to Trash */
exports.adminDelete = async (req, res) => {
  try {
    const faq = await Faq.findById(req.params.id);
    if (!faq) return res.status(404).json({ success: false, message: 'FAQ not found' });
    await faq.softDelete(req.user._id);
    res.locals.activityNote = `Moved FAQ "${faq.question}" to Trash`;
    res.json({ success: true, softDeleted: true, message: 'FAQ moved to Trash' });
  } catch (err) {
    sendError(res, err, 'Failed to delete FAQ');
  }
};
