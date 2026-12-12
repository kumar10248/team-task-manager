/**
 * Admin-panel permissions for staff "Admin" accounts created by the Super Admin.
 *
 * Each admin-panel section (page) carries its own CRUD flags. A section only
 * exposes the actions that exist on that page, e.g. Payments is read-only.
 * Super Admins always have every permission; regular users have none.
 */
const { isAuthorizedSuperAdmin } = require('./superAdmin');

const ADMIN_ACTIONS = ['read', 'create', 'update', 'delete'];

/** section key -> actions that the section supports */
const ADMIN_SECTIONS = {
  overview: ['read'],
  users: ['read', 'update', 'delete'],
  attendance: ['read', 'update'],
  projects: ['read', 'delete'],
  trash: ['read', 'update', 'delete'],
  payments: ['read'],
  activity: ['read'],
  blogs: ['read', 'create', 'update', 'delete'],
  faqs: ['read', 'create', 'update', 'delete'],
};

const ADMIN_SECTION_KEYS = Object.keys(ADMIN_SECTIONS);

/**
 * Turns any client input into a complete, valid permission map.
 * Unsupported actions are dropped, and any write action implies `read`
 * (an admin cannot edit a page they are not allowed to open).
 */
function normalizeAdminPermissions(input) {
  const source = input && typeof input === 'object' ? input : {};
  const out = {};
  for (const section of ADMIN_SECTION_KEYS) {
    const raw = source[section] && typeof source[section] === 'object' ? source[section] : {};
    const flags = {};
    for (const action of ADMIN_ACTIONS) {
      flags[action] = ADMIN_SECTIONS[section].includes(action) && raw[action] === true;
    }
    if (flags.create || flags.update || flags.delete) flags.read = true;
    out[section] = flags;
  }
  return out;
}

function isStaffAdmin(user) {
  return Boolean(user && user.isAdmin === true && !isAuthorizedSuperAdmin(user));
}

/** True for anyone allowed into the admin panel at all. */
function isAdminPanelUser(user) {
  return isAuthorizedSuperAdmin(user) || isStaffAdmin(user);
}

function hasAdminPermission(user, section, action = 'read') {
  if (!user) return false;
  if (isAuthorizedSuperAdmin(user)) return true;
  if (!isStaffAdmin(user)) return false;
  const perms = normalizeAdminPermissions(user.adminPermissions);
  return Boolean(perms[section] && perms[section][action]);
}

module.exports = {
  ADMIN_ACTIONS,
  ADMIN_SECTIONS,
  ADMIN_SECTION_KEYS,
  normalizeAdminPermissions,
  isStaffAdmin,
  isAdminPanelUser,
  hasAdminPermission,
};
