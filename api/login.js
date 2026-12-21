// First visit sets a 4-digit PIN; later visits check it. 8 wrong tries → 15 min lock.
import { route, getConfig, getMember, setJSON, keys, hashPin, checkPin, sign, redis, HttpError } from '../lib/store.js';
export default route(async (req, b) => {
  if (req.method !== 'POST') throw new HttpError(405, 'POST only');
  const c = await getConfig();
  const name = c.roster.find((n) => n.toLowerCase() === String(b.name || '').toLowerCase());
  if (!name) throw new HttpError(404, 'That name is not on the team list.');
  const pin = String(b.pin || '');
  if (!/^\d{4}$/.test(pin)) throw new HttpError(400, 'PIN must be 4 digits.');
  const fails = Number(await redis('GET', keys.fails(name))) || 0;
  if (fails >= 8) throw new HttpError(429, 'Too many wrong tries. Wait 15 minutes, or ask the organiser to reset your PIN.');
  const m = await getMember(name);
  if (!m.pinHash) {
    const { salt, hash } = hashPin(pin);
    await setJSON(keys.member(name), { ...m, salt, pinHash: hash, updatedAt: Date.now() });
    return { token: sign(name), name, created: true };
  }
  if (!checkPin(pin, m)) {
    await redis('INCR', keys.fails(name)); await redis('EXPIRE', keys.fails(name), 900);
    throw new HttpError(401, 'Wrong PIN. Try again.');
  }
  await redis('DEL', keys.fails(name));
  return { token: sign(name), name, created: false };
});
