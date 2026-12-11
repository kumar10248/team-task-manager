/**
 * Super Admin only: create and manage staff "Admin" accounts with
 * page-wise (admin section) and CRUD-wise permissions.
 */
const User = require('../models/User');
const { normalizeAdminPermissions } = require('../utils/adminPermissions');

const EMAIL_RX = /^\S+@\S+\.\S+$/;

function serializeAdmin(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    avatar: user.avatar || undefined,
    isActive: user.isActive !== false,
    adminPermissions: normalizeAdminPermissions(user.adminPermissions),
    lastLogin: user.lastLogin || undefined,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters';
  }
  if (password.length > 128) return 'Password is too long';
  return null;
}

/** GET /api/admin/admins */
exports.listAdmins = async (req, res) => {
  try {
    const admins = await User.find({ isAdmin: true, isSuperAdmin: { $ne: true } })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, admins: admins.map(serializeAdmin) });
  } catch (err) {
    console.error('listAdmins error:', err);
    res.status(500).json({ success: false, message: 'Failed to load admins' });
  }
};

/** POST /api/admin/admins  { name, email, password, permissions } */
exports.createAdmin = async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = req.body?.password;

    if (name.length < 2) return res.status(400).json({ success: false, message: 'Name must be at least 2 characters' });
    if (!EMAIL_RX.test(email)) return res.status(400).json({ success: false, message: 'Enter a valid email address' });
    const passwordError = validatePassword(password);
    if (passwordError) return res.status(400).json({ success: false, message: passwordError });

    const existing = await User.findOne({ email }).setOptions({ includeDeleted: true }).lean();
    if (existing) {
      return res.status(409).json({
        success: false,
        message: existing.isDeleted
          ? 'This email belongs to a deleted account. Restore or permanently delete it from Trash first.'
          : 'An account with this email already exists. Use a different email for the admin.',
      });
    }

    const admin = await User.create({
      name,
      email,
      password,
      isAdmin: true,
      adminPermissions: normalizeAdminPermissions(req.body?.permissions),
      createdByAdmin: req.user._id,
      isEmailVerified: true,
      isActive: true,
    });

    res.locals.activityNote = `Created admin account ${email}`;
    res.status(201).json({ success: true, message: `Admin "${name}" created`, admin: serializeAdmin(admin) });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists' });
    }
    if (err.name === 'ValidationError') {
      const first = Object.values(err.errors || {})[0];
      return res.status(400).json({ success: false, message: first?.message || 'Invalid admin data' });
    }
    console.error('createAdmin error:', err);
    res.status(500).json({ success: false, message: 'Failed to create admin' });
  }
};

async function findStaffAdmin(id) {
  const admin = await User.findById(id).select('+password');
  if (!admin || admin.isAdmin !== true || admin.isSuperAdmin === true) return null;
  return admin;
}

/** PATCH /api/admin/admins/:id  { name?, permissions?, isActive?, password? } */
exports.updateAdmin = async (req, res) => {
  try {
    const admin = await findStaffAdmin(req.params.id);
    if (!admin) return res.status(404).json({ success: false, message: 'Admin not found' });

    const body = req.body || {};
    if (body.name !== undefined) {
      const name = String(body.name || '').trim();
      if (name.length < 2) return res.status(400).json({ success: false, message: 'Name must be at least 2 characters' });
      admin.name = name;
    }
    if (body.permissions !== undefined) {
      admin.adminPermissions = normalizeAdminPermissions(body.permissions);
      admin.markModified('adminPermissions');
    }
    if (body.isActive !== undefined) {
      admin.isActive = Boolean(body.isActive);
    }
    if (body.password) {
      const passwordError = validatePassword(body.password);
      if (passwordError) return res.status(400).json({ success: false, message: passwordError });
      admin.password = body.password;
    }

    await admin.save();
    res.locals.activityNote = `Updated admin account ${admin.email}`;
    res.json({ success: true, message: `Admin "${admin.name}" updated`, admin: serializeAdmin(admin) });
  } catch (err) {
    if (err.name === 'CastError') return res.status(404).json({ success: false, message: 'Admin not found' });
    console.error('updateAdmin error:', err);
    res.status(500).json({ success: false, message: 'Failed to update admin' });
  }
};

/** DELETE /api/admin/admins/:id — removes the admin account permanently */
exports.deleteAdmin = async (req, res) => {
  try {
    const admin = await findStaffAdmin(req.params.id);
    if (!admin) return res.status(404).json({ success: false, message: 'Admin not found' });
    await User.deleteOne({ _id: admin._id });
    res.locals.activityNote = `Deleted admin account ${admin.email}`;
    res.json({ success: true, message: `Admin "${admin.name}" deleted` });
  } catch (err) {
    if (err.name === 'CastError') return res.status(404).json({ success: false, message: 'Admin not found' });
    console.error('deleteAdmin error:', err);
    res.status(500).json({ success: false, message: 'Failed to delete admin' });
  }
};
