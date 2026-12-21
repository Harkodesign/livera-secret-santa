import { route, verify, getMember, setJSON, keys, cleanWishlist, HttpError } from '../lib/store.js';
export default route(async (req, b) => {
  if (req.method !== 'POST') throw new HttpError(405, 'POST only');
  const name = verify(req);
  const w = cleanWishlist(b.wishlist);
  if (!w.w1) throw new HttpError(400, 'Wish #1 is required.');
  const m = await getMember(name);
  await setJSON(keys.member(name), { ...m, wishlist: w, hasWishlist: true, updatedAt: Date.now() });
  return { ok: true, wishlist: w };
});
