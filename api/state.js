// Public team status. Never returns pairings, PINs or wishlists.
import { route, getConfig, keys, redis, PREFS, revealAt } from '../lib/store.js';
export default route(async () => {
  const c = await getConfig();
  const raw = c.roster.length ? await redis('MGET', ...c.roster.map(keys.member)) : [];
  const members = c.roster.map((name, i) => {
    const m = raw[i] ? JSON.parse(raw[i]) : {};
    return { name, hasPin: !!m.pinHash, hasWishlist: !!m.hasWishlist, hasSpun: !!m.hasSpun };
  });
  const locked = !!(await redis('EXISTS', keys.pairs));
  return { budget: c.budget, date: c.date, note: c.note, members, locked, prefs: PREFS, revealAt: revealAt(c) };
});
