// הרשימה הנעולה: אותו דירוג, אבל שווי השוק לפי הסגירה האחרונה מטיינגו (המפתח של נריה בלבד, TIINGO_KEY). בקשה אחת לכל החברות.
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
// הסגירה האחרונה: כשהמסחר סגור זה המחיר האחרון, ובשעות המסחר הסגירה של אתמול. מחיר ישן מ־6 ימים לא נכנס
export function closes(rows, want, now) {
  const ny = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const parts = d => { const p = Object.fromEntries(ny.formatToParts(d).map(x => [x.type, x.value])); return { day: p.year + p.month + p.day, min: Number(p.hour) * 60 + Number(p.minute) }; };
  const n = parts(now), out = {};
  for (const x of rows) {
    const t = String(x.ticker || '').toUpperCase().replace(/-/g, '.'); if (!want.has(t) || !x.timestamp) continue;
    const ts = new Date(x.timestamp), q = parts(ts), open = q.day === n.day && n.min >= 9 * 60 + 30 && n.min < 16 * 60 + 15;
    if (isNaN(ts) || now - ts > 6 * 864e5) continue;
    // בשעות המסחר יום הסגירה הוא היום שלפני. התאריך משמש רק לתצוגה ולסדר, ולכן מספיק יום העסקים הקודם
    const prev = new Date(now); do prev.setUTCDate(prev.getUTCDate() - 1); while ([0, 6].includes(prev.getUTCDay()));
    const p = Number(open ? x.prevClose : x.tngoLast ?? x.last), day = open ? prev.toISOString().slice(0, 10).replace(/-/g, '') : q.day;
    if (p > 0) out[t] = [p, day];
  }
  return out;
}
async function main() {
  const KEY = process.env.TIINGO_KEY; if (!KEY) { console.log('TIINGO_KEY is missing, locked list skipped'); return; }
  const J = f => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null, now = new Date(), D = now.toISOString().slice(0, 10);
  const S = J('data/top/px.json'), SH = J('data/top/shares.json'), want = new Set(Object.keys(S.px));
  // בקשה אחת. במגבלה (429) אין ניסיון חוזר: הרשימה של אתמול נשארת
  let rows; try { const r = await fetch('https://api.tiingo.com/iex/', { headers: { Authorization: `Token ${KEY}`, 'Content-Type': 'application/json' } }); if (!r.ok) { console.log('prices not available, status', r.status); process.exitCode = 1; return; } rows = await r.json(); } catch { console.log('prices not available'); process.exitCode = 1; return; }
  const px = closes(Array.isArray(rows) ? rows : [], want, now), R = compute(D, withFresh(S, px, D), SH, readCos(J));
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
