// הרשימה הנעולה: אותו דירוג, אבל שווי השוק לפי הסגירה האחרונה מטיינגו (המפתח של נריה בלבד, TIINGO_KEY). שתי בקשות ביום, לכל החברות יחד.
// תנאי השימוש של טיינגו לא מתירים בבירור לפרסם דירוג שמבוסס על המחירים שלהם. לכן התוצאה והמעקב נשמרים מוצפנים,
// ונפתחים רק עם אותו מפתח, בדפדפן של מי שמחזיק בו. לא מודפסים לכאן מחירים, שמות חברות או המפתח: היומן של הריצה ציבורי.
// data/top/fresh.json: { v, date, it, salt, iv, ct }. PBKDF2 (SHA-256) ו־AES-GCM, כמו ב־src/app.js
import fs from 'node:fs';
import crypto from 'node:crypto';
import { withFresh, compute, topRows, readCos, addDay, track } from './top-daily.mjs';
const F = 'data/top/fresh.json', IT = 310000, PAD = 4096;
const derive = (key, salt, it) => crypto.pbkdf2Sync(key.trim().toLowerCase(), salt, it, 32, 'sha256');
export function seal(o, key, date) {
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', derive(key, salt, IT), iv);
  // ריפוד לגודל קבוע, כדי שגודל הקובץ לא יגלה כלום
  let t = Buffer.from(JSON.stringify(o)); t = Buffer.concat([t, Buffer.alloc((PAD - t.length % PAD) % PAD, 32)]);
  return { v: 1, date, it: IT, salt: salt.toString('base64'), iv: iv.toString('base64'), ct: Buffer.concat([c.update(t), c.final(), c.getAuthTag()]).toString('base64') };
}
export function unseal(b, key) {
  const d = Buffer.from(b.ct, 'base64'), c = crypto.createDecipheriv('aes-256-gcm', derive(key, Buffer.from(b.salt, 'base64'), b.it), Buffer.from(b.iv, 'base64'));
  c.setAuthTag(d.subarray(-16)); return JSON.parse(Buffer.concat([c.update(d.subarray(0, -16)), c.final()]).toString());
}
// הסגירה האחרונה. ref: הסגירה הרשמית האחרונה של SPY והתאריך שלה, מנתוני סוף היום.
// כשהיא שווה לשדה prevClose של SPY, השדה הזה הוא הסגירה האחרונה גם אצל כל השאר. זה המצב לפני המסחר ובמהלכו, ואז tngoLast הוא כבר מחיר של היום.
// אחרת היום כבר נסגר, והסגירה היא המחיר האחרון. מניה שלא נסחרה 6 ימים לא נכנסת
export function closes(rows, want, now, ref) {
  const T = x => String(x.ticker || '').toUpperCase().replace(/-/g, '.'), spy = rows.find(x => T(x) === 'SPY'), out = {};
  if (!spy || !ref || !(ref.close > 0)) return out;
  const prev = Math.abs(Number(spy.prevClose) - ref.close) < 0.011, day = ref.date.slice(0, 10).replace(/-/g, '');
  if (!prev && Math.abs(Number(spy.tngoLast) / ref.close - 1) > 0.01) return out; // לא ברור איזה מחיר הוא הסגירה: לא מנחשים
  for (const x of rows) { const t = T(x); if (!want.has(t) || !(now - new Date(x.timestamp) < 6 * 864e5)) continue; const p = Number(prev ? x.prevClose : x.tngoLast); if (p > 0) out[t] = [p, day]; }
  return out;
}
async function main() {
  const KEY = process.env.TIINGO_KEY; if (!KEY) { console.log('TIINGO_KEY is missing, locked list skipped'); return; }
  const J = f => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null, now = new Date(), D = now.toISOString().slice(0, 10);
  const S = J('data/top/px.json'), SH = J('data/top/shares.json'), want = new Set(Object.keys(S.px));
  // שתי בקשות ביום. במגבלה (429) אין ניסיון חוזר: הרשימה של אתמול נשארת
  const get = async u => { const r = await fetch('https://api.tiingo.com/' + u, { headers: { Authorization: `Token ${KEY}`, 'Content-Type': 'application/json' } }); if (!r.ok) throw new Error('status ' + r.status); return r.json(); };
  let rows, ref; try { ref = (await get(`tiingo/daily/spy/prices?startDate=${new Date(now - 10 * 864e5).toISOString().slice(0, 10)}`)).pop(); rows = await get('iex/'); } catch (e) { console.log('prices not available', /^status \d+$/.test(e.message) ? e.message : ''); process.exitCode = 1; return; }
  const px = closes(Array.isArray(rows) ? rows : [], want, now, ref), R = compute(D, withFresh(S, px, D), SH, readCos(J));
  console.log('fresh prices', Object.keys(px).length, 'scored', R.all.length, 'pass', R.ok.length);
  if (Object.keys(px).length < 600 || R.all.length < 350 || R.ok.length < 50) { console.log('too few companies, old list kept'); process.exitCode = 1; return; }
  const top = topRows(R.ok); let H = null; const old = J(F);
  if (old) { try { H = unseal(old, KEY).history; } catch { console.log('old record cannot be opened with this key, kept aside'); fs.writeFileSync(`data/top/fresh-until-${old.date}.json`, JSON.stringify(old)); } }
  H = H || { formula: 'v1', prices: 'last close', start: D, days: [] };
  addDay(H, D, R.pd, top.map(x => x.t)); track(H, S, SH);
  const out = { list: { formula: 'v1', date: D, prices: R.pd, scored: R.all.length, pass: R.ok.length, top }, history: H };
  fs.writeFileSync(F, JSON.stringify(seal(out, KEY, D)));
  console.log('locked list written');
  // לבדיקה חד־פעמית בלבד: עותק שנפתח רק במפתח הפרטי של מי שביקש את הבדיקה
  if (process.env.TOP_CHECK_PUB) { const k = crypto.randomBytes(32), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv), t = JSON.stringify({ out, all: R.all.slice(0, 700).map(({ rules: q, ...x }) => ({ ...x, f: q && q.fails })), left: R.out });
    fs.writeFileSync('data/top/check.json', JSON.stringify({ k: crypto.publicEncrypt({ key: Buffer.from(process.env.TOP_CHECK_PUB, 'base64').toString(), oaepHash: 'sha256' }, k).toString('base64'), iv: iv.toString('base64'), ct: Buffer.concat([c.update(t), c.final(), c.getAuthTag()]).toString('base64') })); }
}
if (!process.env.TOP_NO_RUN) await main();
