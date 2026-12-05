/**
 * Finds which project members a comment @-mentions.
 * Matches "@Full Name" first, then "@FirstName" when that first name is unique.
 */
function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findMentionedUsers(text, members) {
  if (!text || !text.includes('@')) return [];
  const found = new Set();
  const lower = text.toLowerCase();

  const firstNameCounts = new Map();
  for (const m of members) {
    const first = String(m.name || '').trim().split(/\s+/)[0].toLowerCase();
    if (first) firstNameCounts.set(first, (firstNameCounts.get(first) || 0) + 1);
  }

  for (const m of members) {
    const name = String(m.name || '').trim();
    if (!name) continue;
    const id = String(m._id);
    const full = new RegExp(`(^|[^\\w@])@${escapeRegex(name.toLowerCase())}(?![\\w])`);
    if (full.test(lower)) {
      found.add(id);
      continue;
    }
    const first = name.split(/\s+/)[0].toLowerCase();
    if (firstNameCounts.get(first) === 1) {
      const short = new RegExp(`(^|[^\\w@])@${escapeRegex(first)}(?![\\w])`);
      if (short.test(lower)) found.add(id);
    }
  }
  return [...found];
}

module.exports = { findMentionedUsers };
