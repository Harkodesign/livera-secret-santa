// The Big reveal: every pair, for logged-in team members, only after the unlock time.
import { route, verify, getConfig, revealAt, addLateJoiners, HttpError } from '../lib/store.js';
export default route(async (req) => {
  const c = await getConfig(), at = revealAt(c);
  if (Date.now() < at) return { open: false, at };
  verify(req);
  const pairs = await addLateJoiners(c.roster);
  if (!pairs) throw new HttpError(404, 'Nobody has spun yet, so there is nothing to reveal.');
  return { open: true, at, pairs: c.roster.filter((n) => pairs[n.toLowerCase()]).map((n) => [n, pairs[n.toLowerCase()]]) };
});
