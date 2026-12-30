// Anti-spam and concurrency protection.
const recentClicks = new Map();
const busy = new Set();

function tooFast(key, ms = 2000) {
  const t = Date.now();
  if (t - (recentClicks.get(key) || 0) < ms) return true;
  recentClicks.set(key, t);
  if (recentClicks.size > 5000) recentClicks.clear();
  return false;
}

async function exclusive(key, fn) {
  if (busy.has(key)) throw new UserError('This is already being processed. Please wait a moment.');
  busy.add(key);
  try { return await fn(); } finally { busy.delete(key); }
}

/** Errors whose message is safe to show to the user. */
class UserError extends Error {}

const clean = (s, max = 1000) => String(s ?? '').replace(/[\u0000-\u0008\u000B-\u001F]/g, '').trim().slice(0, max);

module.exports = { tooFast, exclusive, UserError, clean };
