// The first spin of anyone fixes one secret cycle for the whole team (stored server-side only).
// Each spin just reveals the caller's own slot.
import { route, verify, getConfig, getMember, setJSON, getJSON, keys, makeCycle, redis, HttpError } from '../lib/store.js';
export default route(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'POST only');
  const name = verify(req);
  const c = await getConfig();
  if (c.roster.length < 3) throw new HttpError(400, 'The organiser needs at least 3 names on the team list.');
  const m = await getMember(name);
  if (!m.hasWishlist) throw new HttpError(400, 'Save your wishlist first.');
  await redis('SET', keys.pairs, JSON.stringify(makeCycle(c.roster)), 'NX'); // only the first call wins
  const pairs = await getJSON(keys.pairs);
  const to = pairs[name.toLowerCase()];
  if (!to) throw new HttpError(409, 'You were added after the draw. Ask the organiser to reset the draw.');
  if (!m.hasSpun) await setJSON(keys.member(name), { ...m, hasSpun: true, updatedAt: Date.now() });
  return { match: to, already: !!m.hasSpun };
});
