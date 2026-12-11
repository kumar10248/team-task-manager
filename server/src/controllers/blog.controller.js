const Blog = require('../models/Blog');
const { getCloudinary } = require('../config/cloudinary');

const PUBLIC_LIST_FIELDS = 'title slug excerpt coverImage tags publishedAt readingMinutes authorName';
const MAX_TAGS = 8;

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

async function uniqueSlug(base, excludeId) {
  const root = slugify(base) || 'post';
  let candidate = root;
  for (let i = 2; i < 200; i += 1) {
    const query = { slug: candidate };
    if (excludeId) query._id = { $ne: excludeId };
    // Posts in Trash keep their slug reserved, so a restore never collides.
    // eslint-disable-next-line no-await-in-loop
    const taken = await Blog.exists(query).setOptions({ includeDeleted: true });
    if (!taken) return candidate;
    candidate = `${root}-${i}`;
  }
  return `${root}-${Date.now()}`;
}

function readingMinutes(content) {
  const words = String(content || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

function cleanTags(tags) {
  const list = Array.isArray(tags) ? tags : typeof tags === 'string' ? tags.split(',') : [];
  return Array.from(
    new Set(
      list
        .map((t) => String(t || '').trim().toLowerCase().slice(0, 30))
        .filter(Boolean)
    )
  ).slice(0, MAX_TAGS);
}

function cleanCoverImage(value) {
  const url = String(value || '').trim();
  if (!url) return '';
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch {
    // fall through
  }
  const err = new Error('Cover image must be a valid http(s) URL');
  err.statusCode = 400;
  throw err;
}

/** Builds the editable fields from a request body (only the keys that were sent). */
function pickBlogFields(body) {
  const data = {};
  if (body.title !== undefined) data.title = String(body.title || '').trim();
  if (body.excerpt !== undefined) data.excerpt = String(body.excerpt || '').trim();
  if (body.content !== undefined) data.content = String(body.content || '');
  if (body.coverImage !== undefined) data.coverImage = cleanCoverImage(body.coverImage);
  if (body.tags !== undefined) data.tags = cleanTags(body.tags);
  if (body.metaTitle !== undefined) data.metaTitle = String(body.metaTitle || '').trim();
  if (body.metaDescription !== undefined) data.metaDescription = String(body.metaDescription || '').trim();
  if (body.status !== undefined) data.status = body.status === 'published' ? 'published' : 'draft';
  return data;
}

function sendError(res, err, fallback) {
  if (err.statusCode) {
    return res.status(err.statusCode).json({ success: false, message: err.message });
  }
  if (err.name === 'ValidationError') {
    const first = Object.values(err.errors || {})[0];
    return res.status(400).json({ success: false, message: first?.message || 'Invalid blog data' });
  }
  if (err.code === 11000) {
    return res.status(409).json({ success: false, message: 'Another post already uses this URL slug' });
  }
  if (err.name === 'CastError') {
    return res.status(404).json({ success: false, message: 'Blog post not found' });
  }
  console.error(fallback, err);
  return res.status(500).json({ success: false, message: fallback });
}

// ─── Public ──────────────────────────────────────────────────────────────────

/** GET /api/blogs?page=&limit=&tag= — published posts, newest first */
exports.listPublished = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 12));
    const query = { status: 'published', publishedAt: { $ne: null, $lte: new Date() } };
    const tag = typeof req.query.tag === 'string' ? req.query.tag.trim().toLowerCase() : '';
    if (tag) query.tags = tag;

    const [posts, total, tags] = await Promise.all([
      Blog.find(query)
        .select(PUBLIC_LIST_FIELDS)
        .sort({ publishedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Blog.countDocuments(query),
      Blog.distinct('tags', { status: 'published' }),
    ]);

    res.json({
      success: true,
      posts,
      tags: tags.sort(),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    sendError(res, err, 'Failed to load blog posts');
  }
};

/** GET /api/blogs/:slug — one published post plus a few related ones */
exports.getPublishedBySlug = async (req, res) => {
  try {
    const slug = String(req.params.slug || '').toLowerCase();
    const post = await Blog.findOne({ slug, status: 'published', publishedAt: { $ne: null, $lte: new Date() } })
      .select(`${PUBLIC_LIST_FIELDS} content metaTitle metaDescription updatedAt`)
      .lean();
    if (!post) {
      return res.status(404).json({ success: false, message: 'Blog post not found' });
    }

    const related = await Blog.find({
      _id: { $ne: post._id },
      status: 'published',
      publishedAt: { $ne: null, $lte: new Date() },
      ...(post.tags?.length ? { tags: { $in: post.tags } } : {}),
    })
      .select(PUBLIC_LIST_FIELDS)
      .sort({ publishedAt: -1 })
      .limit(3)
      .lean();

    res.json({ success: true, post, related });
  } catch (err) {
    sendError(res, err, 'Failed to load blog post');
  }
};

// ─── Admin (permission-checked in admin.route.js) ────────────────────────────

/** GET /api/admin/blogs?search=&status= */
exports.adminList = async (req, res) => {
  try {
    const query = {};
    const status = req.query.status;
    if (status === 'draft' || status === 'published') query.status = status;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search) {
      const rx = { $regex: escapeRegex(search), $options: 'i' };
      query.$or = [{ title: rx }, { slug: rx }, { tags: rx }];
    }
    const posts = await Blog.find(query)
      .select('-content')
      .sort({ updatedAt: -1 })
      .limit(500)
      .lean();
    const counts = {
      all: await Blog.countDocuments({}),
      published: await Blog.countDocuments({ status: 'published' }),
      draft: await Blog.countDocuments({ status: 'draft' }),
    };
    res.json({ success: true, posts, counts });
  } catch (err) {
    sendError(res, err, 'Failed to load blog posts');
  }
};

/** GET /api/admin/blogs/:id */
exports.adminGet = async (req, res) => {
  try {
    const post = await Blog.findById(req.params.id).lean();
    if (!post) return res.status(404).json({ success: false, message: 'Blog post not found' });
    res.json({ success: true, post });
  } catch (err) {
    sendError(res, err, 'Failed to load blog post');
  }
};

/** POST /api/admin/blogs */
exports.adminCreate = async (req, res) => {
  try {
    const data = pickBlogFields(req.body || {});
    if (!data.title) return res.status(400).json({ success: false, message: 'Title is required' });
    if (!data.content || !data.content.trim()) {
      return res.status(400).json({ success: false, message: 'Content is required' });
    }
    data.slug = await uniqueSlug(req.body.slug || data.title);
    data.readingMinutes = readingMinutes(data.content);
    data.author = req.user._id;
    data.authorName = req.body.authorName ? String(req.body.authorName).trim() : req.user.name;
    data.updatedBy = req.user._id;
    if (data.status === 'published') data.publishedAt = new Date();

    const post = await Blog.create(data);
    res.locals.activityNote = `Created blog post "${post.title}"`;
    res.status(201).json({ success: true, message: 'Blog post created', post });
  } catch (err) {
    sendError(res, err, 'Failed to create blog post');
  }
};

/** PATCH /api/admin/blogs/:id */
exports.adminUpdate = async (req, res) => {
  try {
    const post = await Blog.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Blog post not found' });

    const data = pickBlogFields(req.body || {});
    if (data.title !== undefined && !data.title) {
      return res.status(400).json({ success: false, message: 'Title is required' });
    }
    if (data.content !== undefined && !data.content.trim()) {
      return res.status(400).json({ success: false, message: 'Content is required' });
    }
    if (req.body.slug !== undefined && slugify(req.body.slug) !== post.slug) {
      data.slug = await uniqueSlug(req.body.slug || data.title || post.title, post._id);
    }
    if (req.body.authorName !== undefined) {
      data.authorName = String(req.body.authorName || '').trim() || post.authorName;
    }
    if (data.content !== undefined) data.readingMinutes = readingMinutes(data.content);
    if (data.status === 'published' && !post.publishedAt) data.publishedAt = new Date();
    data.updatedBy = req.user._id;

    post.set(data);
    await post.save();
    res.locals.activityNote = `Updated blog post "${post.title}"`;
    res.json({ success: true, message: 'Blog post updated', post });
  } catch (err) {
    sendError(res, err, 'Failed to update blog post');
  }
};

/** DELETE /api/admin/blogs/:id — moves the post to Trash (restore from Trash & Recovery) */
exports.adminDelete = async (req, res) => {
  try {
    const post = await Blog.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Blog post not found' });
    await post.softDelete(req.user._id);
    res.locals.activityNote = `Moved blog post "${post.title}" to Trash`;
    res.json({ success: true, softDeleted: true, message: `"${post.title}" moved to Trash` });
  } catch (err) {
    sendError(res, err, 'Failed to delete blog post');
  }
};

const ALLOWED_IMAGE_TYPES = /^data:image\/(png|jpe?g|webp|gif|avif);base64,/i;
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;

/**
 * POST /api/admin/blogs/upload-image  { image: dataURI, kind?: 'cover' | 'inline' }
 * Uploads a blog image to Cloudinary and returns its https URL.
 */
exports.uploadImage = async (req, res) => {
  try {
    const image = req.body?.image;
    if (typeof image !== 'string' || !ALLOWED_IMAGE_TYPES.test(image)) {
      return res.status(400).json({ success: false, message: 'Upload a PNG, JPG, WebP, GIF or AVIF image.' });
    }
    const approxBytes = Math.floor(((image.length - image.indexOf(',') - 1) * 3) / 4);
    if (approxBytes > MAX_IMAGE_BYTES) {
      return res.status(413).json({ success: false, message: 'Image is too large. The limit is 6 MB.' });
    }

    const cl = getCloudinary();
    if (!cl) {
      return res.status(503).json({
        success: false,
        message: 'Image uploads need Cloudinary. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in the server .env.',
      });
    }

    const isCover = req.body?.kind === 'cover';
    const result = await cl.uploader.upload(image, {
      folder: 'karyoflow_blog',
      resource_type: 'image',
      transformation: [
        { width: isCover ? 2000 : 1600, crop: 'limit' },
        { quality: 'auto', fetch_format: 'auto' },
      ],
    });

    res.locals.activityNote = 'Uploaded a blog image';
    res.status(201).json({
      success: true,
      url: result.secure_url,
      width: result.width,
      height: result.height,
    });
  } catch (err) {
    console.error('Blog image upload error:', err);
    res.status(500).json({ success: false, message: err.message || 'Failed to upload image' });
  }
};
