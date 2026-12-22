// Storage + auth helpers. Uses Upstash Redis over REST (Vercel Marketplace → Upstash Redis
// injects KV_REST_API_URL / KV_REST_API_TOKEN automatically). No npm dependencies.
import crypto from 'node:crypto';

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
// ROUND: change this to start a completely fresh round (old data stays in the database, untouched).
const ROUND = 'r2';
const P = 'lss26' + ROUND + ':'; // key prefix

export async function redis(...cmd) {
  if (!URL_ || !TOKEN) throw new HttpError(500, 'Database not connected. Add an Upstash Redis store to this Vercel project.');
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}

export const keys = {
  config: P + 'config',
  pairs: P + 'pairs',
  member: (n) => P + 'm:' + n.toLowerCase(),
  fails: (n) => P + 'fail:' + n.toLowerCase(),
};

export async function getJSON(k) { const v = await redis('GET', k); return v ? JSON.parse(v) : null; }
export async function setJSON(k, v) { return redis('SET', k, JSON.stringify(v)); }

// LIVERA team (Secret Santa 2026 participant list + late additions). The organiser page can still edit this.
export const TEAM = ["Raman Sir", "Ranjan Sir", "Sarthak Sir", "Harkomal Sir", "Aryan", "Ritik", "Suman Sir", "Manjeet Sir", "Mithlesh Sir", "Mahender Sir", "Parveen Bhaiya", "Mohit Bhaiya", "Subodh Ji", "Deepak Bhaiya", "Tarik Sir", "Sourabh Sir", "Navya Mam", "Ansheeta", "Sejal", "Manisha Mam", "Poonam Mam", "Laxmi Di", "Anjali Di", "Monika Mam", "Archit Sir", "Vidhita Mam", "Rishit Sir (Canada)", "Shikha Mam", "Tvisha Mam", "Monica (Archit's mom)", "Parul Mam", "Shyam Bhaiya", "Karishma Mam", "Nazeem Bhaiya"];
export const DEFAULT_CONFIG = { roster: TEAM, budget: 1000, date: '2026-12-24', note: '', revealTime: '18:00' };
// When the Big reveal opens (India time). Settings can move it later, never before the floor.
const REVEAL_FLOOR = Date.parse('2026-12-24T00:00:00+05:30');
export function revealAt(c) {
  const t = /^([01]\d|2[0-3]):[0-5]\d$/.test(c.revealTime) ? c.revealTime : '18:00';
  const at = Date.parse(`${c.date || '2026-12-24'}T${t}:00+05:30`);
  return Math.max(REVEAL_FLOOR, Number.isNaN(at) ? 0 : at);
}
// Saved settings win, but anyone in TEAM is always included (late additions never drop out).
// Spelling fixes: old name -> new name. Saved PIN, wishlist and draw move across once.
export const RENAMES = { 'Vidita Mam': 'Vidhita Mam' };
let renamed = false;
export async function applyRenames() {
  if (renamed) return; renamed = true;
  for (const [from, to] of Object.entries(RENAMES)) {
    if (!(await redis('SET', P + 'renamed:' + from.toLowerCase(), '1', 'NX'))) continue; // already done
    const old = await getJSON(keys.member(from));
    if (old && !(await getJSON(keys.member(to)))) { await setJSON(keys.member(to), old); await redis('DEL', keys.member(from)); }
    const pairs = await getJSON(keys.pairs);
    if (pairs) {
      const f = from.toLowerCase(), t = to.toLowerCase(), next = {};
      for (const [g, r] of Object.entries(pairs)) next[g === f ? t : g] = r === from ? to : r;
      await setJSON(keys.pairs, next);
    }
    const cfg = await getJSON(keys.config);
    if (cfg?.roster?.includes(from)) await setJSON(keys.config, { ...cfg, roster: cfg.roster.map((n) => (n === from ? to : n)) });
  }
}
export async function getConfig() {
  await applyRenames();
  const c = { ...DEFAULT_CONFIG, ...(await getJSON(keys.config)) };
  const have = new Set(c.roster.map((n) => n.toLowerCase()));
  const gone = new Set(Object.keys(RENAMES));
  return { ...c, roster: [...c.roster.filter((n) => !gone.has(n)), ...TEAM.filter((n) => !have.has(n.toLowerCase()))] };
}
export async function getMember(n) { return (await getJSON(keys.member(n))) || { hasWishlist: false, hasSpun: false, wishlist: null }; }

// PINs: salted scrypt
export function hashPin(pin, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(String(pin), salt, 32).toString('hex') };
}
export function checkPin(pin, m) {
  const h = crypto.scryptSync(String(pin), m.salt, 32);
  return crypto.timingSafeEqual(h, Buffer.from(m.pinHash, 'hex'));
}

// Session tokens: name.hmac (stateless)
function secret() {
  return ROUND + '|' + (process.env.SESSION_SECRET || crypto.createHash('sha256').update('lss|' + (TOKEN || 'dev')).digest('hex'));
}
export function sign(name) {
  const n = Buffer.from(name).toString('base64url');
  return n + '.' + crypto.createHmac('sha256', secret()).update(n).digest('base64url');
}
export function verify(req) {
  const t = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const [n, s] = t.split('.');
  if (!n || !s) throw new HttpError(401, 'Please log in again.');
  const good = crypto.createHmac('sha256', secret()).update(n).digest('base64url');
  if (s.length !== good.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(good))) throw new HttpError(401, 'Please log in again.');
  const name = Buffer.from(n, 'base64url').toString();
  if (RENAMES[name]) throw new HttpError(401, 'Your name was updated. Please log in again with the same PIN.');
  return name;
}

export class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

export function route(fn) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      let body = req.body;
      if (typeof body === 'string') { try { body = JSON.parse(body || '{}'); } catch { body = {}; } }
      const out = await fn(req, body || {});
      res.status(200).json(out);
    } catch (e) {
      res.status(e.status || 500).json({ error: e.message || 'Something went wrong' });
    }
  };
}

// Quick-pick options shown on the wishlist form (server only accepts these values).
export const PREFS = {
  love: ['Gadgets & tech', 'Books', 'Home décor', 'Plants', 'Chocolates & snacks', 'Stationery', 'Fragrance', 'Skincare & grooming', 'Fashion accessories', 'Mugs & drinkware', 'Games & puzzles', 'Art & DIY', 'Fitness', 'Gift card', 'Surprise me'],
  avoid: ['Sweets', 'Strong scents', 'Clothing', 'Showpieces', 'Mugs', 'Non-veg food'],
  size: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
  colours: ['Black', 'White', 'Red', 'Blue', 'Green', 'Pink', 'Purple', 'Yellow', 'Pastels', 'Earthy tones'],
};
export function cleanWishlist(w = {}) {
  const s = (x, n) => String(x ?? '').trim().slice(0, n);
  const pick = (arr, ok) => [...new Set((Array.isArray(arr) ? arr : []).filter((x) => ok.includes(x)))];
  const p = w.prefs || {};
  return {
    w1: s(w.w1, 200), w2: s(w.w2, 200), w3: s(w.w3, 200), notes: s(w.notes, 500),
    prefs: { love: pick(p.love, PREFS.love), avoid: pick(p.avoid, PREFS.avoid), size: PREFS.size.includes(p.size) ? p.size : '', colours: pick(p.colours, PREFS.colours) },
  };
}

// People added after the draw started: slot each one into the loop right after someone
// who hasn't spun yet, so no match anyone has already seen ever changes.
export async function addLateJoiners(roster) {
  const pairs = await getJSON(keys.pairs);
  if (!pairs) return null;
  const missing = roster.filter((n) => !pairs[n.toLowerCase()]);
  if (!missing.length) return pairs;
  if (!(await redis('SET', P + 'lock', '1', 'NX', 'EX', 10))) { await new Promise((r) => setTimeout(r, 800)); return getJSON(keys.pairs); }
  try {
    const fresh = await getJSON(keys.pairs);
    const raw = await redis('MGET', ...Object.keys(fresh).map((g) => P + 'm:' + g));
    const open = Object.keys(fresh).filter((g, i) => !(raw[i] && JSON.parse(raw[i]).hasSpun));
    for (const n of roster.filter((x) => !fresh[x.toLowerCase()])) {
      if (!open.length) break;                          // everyone already spun: organiser must reset
      const g = open.splice(crypto.randomInt(open.length), 1)[0];
      fresh[n.toLowerCase()] = fresh[g]; fresh[g] = n;  // g → newcomer → g's old match
      open.push(n.toLowerCase());
    }
    await setJSON(keys.pairs, fresh);
    return fresh;
  } finally { await redis('DEL', P + 'lock'); }
}

// One random cycle through everyone: nobody draws themself, nobody is left stuck.
export function makeCycle(roster) {
  const a = [...roster];
  for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  const pairs = {};
  a.forEach((g, i) => { pairs[g.toLowerCase()] = a[(i + 1) % a.length]; });
  return pairs;
}
