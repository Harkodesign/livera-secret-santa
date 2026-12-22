// The logged-in person's own data, plus their match (and match's live wishlist) once they've spun.
import { route, verify, getMember, getJSON, keys, applyRenames } from '../lib/store.js';
export default route(async (req) => {
  await applyRenames();
  const name = verify(req);
  const m = await getMember(name);
  let match = null;
  if (m.hasSpun) {
    const pairs = await getJSON(keys.pairs);
    const to = pairs?.[name.toLowerCase()];
    if (to) { const t = await getMember(to); match = { name: to, wishlist: t.wishlist, hasWishlist: !!t.hasWishlist }; }
  }
  return { name, wishlist: m.wishlist, hasWishlist: !!m.hasWishlist, hasSpun: !!m.hasSpun, match };
});
