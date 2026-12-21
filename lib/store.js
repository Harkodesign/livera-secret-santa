// Storage + auth helpers. Uses Upstash Redis over REST (Vercel Marketplace → Upstash Redis
// injects KV_REST_API_URL / KV_REST_API_TOKEN automatically). No npm dependencies.
import crypto from 'node:crypto';

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const P = 'lss26:'; // key prefix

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

// LIVERA team (Secret Santa 2026 participant list, 24 people). The organiser page can still edit this.
export const TEAM = ["Raman Sir", "Ranjan Sir", "Sarthak Sir", "Harkomal Sir", "Aryan", "Ritik", "Suman Sir", "Manjeet Sir", "Mithlesh Sir", "Mahender Sir", "Parveen Bhaiya", "Mohit Bhaiya", "Subodh Ji", "Deepak Bhaiya", "Tarik Sir", "Sourabh Sir", "Navya Mam", "Ansheeta", "Sejal", "Manisha Mam", "Poonam Mam", "Laxmi Di", "Anjali Di", "Monika Mam"];
export const DEFAULT_CONFIG = { roster: TEAM, budget: 1000, date: '2026-12-24', note: '' };
export async function getConfig() { return { ...DEFAULT_CONFIG, ...(await getJSON(keys.config)) }; }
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
  return process.env.SESSION_SECRET || crypto.createHash('sha256').update('lss|' + (TOKEN || 'dev')).digest('hex');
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
  return Buffer.from(n, 'base64url').toString();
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

export function cleanWishlist(w = {}) {
  const s = (x, n) => String(x ?? '').trim().slice(0, n);
  return { w1: s(w.w1, 200), w2: s(w.w2, 200), w3: s(w.w3, 200), notes: s(w.notes, 500) };
}

// One random cycle through everyone: nobody draws themself, nobody is left stuck.
export function makeCycle(roster) {
  const a = [...roster];
  for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  const pairs = {};
  a.forEach((g, i) => { pairs[g.toLowerCase()] = a[(i + 1) % a.length]; });
  return pairs;
}
