const ALL_PAGE_KEYS = [
  'dashboard',
  'projects',
  'tasks',
  'attendance',
  'meetings',
  'billing',
  'settings',
];

const VALID_PAGE_SET = new Set(ALL_PAGE_KEYS);

/**
 * Normalizes page access configuration (`accessScope` + `allowedPages`).
 * - `'all'` ("Everything") grants full access across every workspace page.
 * - `'custom'` grants access strictly to the validated `allowedPages` list.
 */
function normalizePageAccess(accessScope, allowedPages) {
  const scope = accessScope === 'custom' ? 'custom' : 'all';

  if (scope === 'all') {
    return {
      accessScope: 'all',
      allowedPages: [...ALL_PAGE_KEYS],
    };
  }

  const cleanPages = Array.isArray(allowedPages)
    ? Array.from(
        new Set(
          allowedPages
            .map((p) => String(p || '').trim().toLowerCase())
            .filter((p) => VALID_PAGE_SET.has(p))
        )
      )
    : [];

  return {
    accessScope: 'custom',
    allowedPages: cleanPages,
  };
}

/**
 * Returns the effective list of allowed page keys for a user.
 */
function getUserAllowedPages(user) {
  if (!user) return [];
  if (user.isSuperAdmin) return [...ALL_PAGE_KEYS];
  if (user.accessScope !== 'custom') return [...ALL_PAGE_KEYS];
  if (!Array.isArray(user.allowedPages)) return [];
  return Array.from(
    new Set(
      user.allowedPages
        .map((p) => String(p || '').trim().toLowerCase())
        .filter((p) => VALID_PAGE_SET.has(p))
    )
  );
}

/**
 * Checks whether a user can access a specific application page key.
 */
function hasPageAccess(user, pageKey) {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  if (user.accessScope !== 'custom') return true;
  return getUserAllowedPages(user).includes(pageKey);
}

/**
 * Returns true if Super Admin explicitly configured page-wise access
 * or manually granted page permissions on the user account.
 */
function hasManualPageGrant(user) {
  if (!user) return false;
  return user.accessScope === 'custom' || user.pageAccessOverride === true;
}

module.exports = {
  ALL_PAGE_KEYS,
  normalizePageAccess,
  getUserAllowedPages,
  hasPageAccess,
  hasManualPageGrant,
};
