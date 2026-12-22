// Organiser tools, protected by the ADMIN_KEY env var. Never exposes who drew whom.
import { route, getConfig, setJSON, getMember, keys, redis, HttpError } from '../lib/store.js';
export default route(async (req, b) => {
  const key = process.env.ADMIN_KEY;
  if (!key) throw new HttpError(500, 'Set ADMIN_KEY in Vercel → Settings → Environment Variables.');
  if (req.headers['x-admin-key'] !== key) throw new HttpError(401, 'Wrong organiser key.');
  const c = await getConfig();
  const locked = !!(await redis('EXISTS', keys.pairs));
  const act = b.action || 'get';
  if (act === 'get') return { ...c, locked };
  if (act === 'saveConfig') {
    const roster = [...new Set((b.roster || []).map((s) => String(s).trim().slice(0, 40)).filter(Boolean))];
    const removed = c.roster.filter((n) => !roster.includes(n));
    if (locked && removed.length) throw new HttpError(409, 'The draw has started: you can add names, but removing ' + removed.join(', ') + ' needs a draw reset.');
    const next = { roster, budget: Math.max(0, Math.round(Number(b.budget) || 0)), date: String(b.date || '').slice(0, 10), note: String(b.note || '').slice(0, 200), revealTime: String(b.revealTime || c.revealTime).slice(0, 5) };
    await setJSON(keys.config, next);
    return { ...next, locked };
  }
  if (act === 'resetPin') {
    const n = c.roster.find((x) => x === b.name); if (!n) throw new HttpError(404, 'Unknown name');
    const m = await getMember(n); delete m.pinHash; delete m.salt;
    await setJSON(keys.member(n), m); await redis('DEL', keys.fails(n));
    return { ok: true };
  }
  if (act === 'resetDraw') {
    await redis('DEL', keys.pairs);
    for (const n of c.roster) { const m = await getMember(n); if (m.hasSpun) await setJSON(keys.member(n), { ...m, hasSpun: false }); }
    return { ok: true };
  }
  throw new HttpError(400, 'Unknown action');
});
