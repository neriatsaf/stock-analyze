// הרשימה הנעולה: אותו דירוג, אבל שווי השוק לפי הסגירה האחרונה מטיינגו (המפתח של נריה בלבד, TIINGO_KEY). שתי בקשות ביום, לכל החברות יחד.
// תנאי השימוש של טיינגו לא מתירים בבירור לפרסם דירוג שמבוסס על המחירים שלהם. לכן התוצאה והמעקב נשמרים מוצפנים,
// ונפתחים רק עם אותו מפתח, בדפדפן של מי שמחזיק בו. לא מודפסים לכאן מחירים, שמות חברות או המפתח: היומן של הריצה ציבורי.
// data/top/fresh.json: { v, date, it, salt, iv, ct }. PBKDF2 (SHA-256) ו־AES-GCM, כמו ב־src/app.js
import fs from 'node:fs';
import crypto from 'node:crypto';
import { evidence, secGet } from './top-splits.mjs';
import { bySector, unsure, withFresh, compute, topRows, readCos, addDay, track, record, FORMULA, RULES } from './top-daily.mjs';
const F = 'data/top/fresh.json', IT = 310000, PAD = 4096;
const derive = (key, salt, it) => crypto.pbkdf2Sync(key.trim().toLowerCase(), salt, it, 32, 'sha256');
export function seal(o, key, date, f = RULES) {
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', derive(key, salt, IT), iv);
  // ריפוד לגודל קבוע, כדי שגודל הקובץ לא יגלה כלום
  let t = Buffer.from(JSON.stringify(o)); t = Buffer.concat([t, Buffer.alloc((PAD - t.length % PAD) % PAD, 32)]);
  return { v: 1, f, date, it: IT, salt: salt.toString('base64'), iv: iv.toString('base64'), ct: Buffer.concat([c.update(t), c.final(), c.getAuthTag()]).toString('base64') };
}
export function unseal(b, key) {
  const d = Buffer.from(b.ct, 'base64'), c = crypto.createDecipheriv('aes-256-gcm', derive(key, Buffer.from(b.salt, 'base64'), b.it), Buffer.from(b.iv, 'base64'));
  c.setAuthTag(d.subarray(-16)); return JSON.parse(Buffer.concat([c.update(d.subarray(0, -16)), c.final()]).toString());
}
// הסגירה הרשמית של יום המסחר שלפני היום שמופיע אצל טיינגו. prevClose הוא תמיד הסגירה שלפני אותו יום, ולכן היום נקבע לפי תאריכים ולא לפי השוואת מחירים,
// ולא נלקח אף מחיר מאמצע היום או מאחרי הסגירה. days: סגירות סוף היום האחרונות של SPY, מהישנה לחדשה. חברה שהתאריך שלה שונה מזה של SPY
// (לא נסחרה היום) לא מקבלת מחיר, כי הסגירה הקודמת שלה שייכת ליום אחר
const nyDay = ts => { const d = new Date(ts); return isNaN(d) ? null : d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }); };
export function closes(rows, want, days) {
  const T = x => String(x.ticker || '').toUpperCase().replace(/-/g, '.'), spy = rows.find(x => T(x) === 'SPY'), out = {}, d0 = spy && nyDay(spy.timestamp);
  const ref = d0 && (days || []).filter(r => r && r.close > 0 && String(r.date).slice(0, 10) < d0).pop();
  // בקרה: הסגירה הקודמת של SPY קרובה לסגירת סוף היום של אותו יום (עד 0.6%, בגלל התאמה לדיבידנד). אחרת לא נלקח כלום
  if (!ref || !(Math.abs(Number(spy.prevClose) / ref.close - 1) < 0.006)) return out;
  const day = String(ref.date).slice(0, 10).replace(/-/g, '');
  for (const x of rows) { const t = T(x), p = Number(x.prevClose); if (want.has(t) && nyDay(x.timestamp) === d0 && p > 0) out[t] = [p, day]; }
  return out;
}
async function main() {
  const KEY = process.env.TIINGO_KEY; if (!KEY) { console.log('TIINGO_KEY is missing, locked list skipped'); return; }
  const J = f => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null, now = new Date(), D = nyDay(now); // היום בניו יורק, כדי שריצה אחרי חצות לא תיספר כעדכון של יום המסחר הבא
  const S = { ...J('data/top/px.json'), ev: J('data/top/splits.json') || {}, cl: J('data/top/classes.json') || {} }, SH = J('data/top/shares.json'), want = new Set(Object.keys(S.px));
  // שתי בקשות ביום. במגבלה (429) אין ניסיון חוזר: הרשימה של אתמול נשארת
  const get = async u => { const r = await fetch('https://api.tiingo.com/' + u, { headers: { Authorization: `Token ${KEY}`, 'Content-Type': 'application/json' } }); if (!r.ok) throw new Error('status ' + r.status); return r.json(); };
  let rows, ref; try { ref = await get(`tiingo/daily/spy/prices?startDate=${new Date(now - 10 * 864e5).toISOString().slice(0, 10)}`); rows = await get('iex/'); } catch (e) { console.log('prices not available', /^status \d+$/.test(e.message) ? e.message : ''); process.exitCode = 1; return; }
  const px = closes(Array.isArray(rows) ? rows : [], want, Array.isArray(ref) ? ref : []), SF = withFresh(S, px, D), read = readCos(J);
  // קפיצה שנראית רק במחיר הטרי נבדקת בהודעות של החברה, בזיכרון בלבד: מה שנלמד מהמחירים האלה לא נשמר ולא מודפס
  if (process.env.SEC_UA) { const cik = {}; for (const c of read()) if (c.cik) cik[c.t] = c.cik; const have = new Set(Object.keys(S.ev)); SF.ev = structuredClone(S.ev); await evidence(unsure(SF, SH, cik).filter(x => !(have.has(x[0]) && S.ev[x[0]][x[2]])), secGet(process.env.SEC_UA), SF.ev); }
  const R = compute(D, SF, SH, read);
  console.log('fresh prices', Object.keys(px).length, 'scored', R.all.length, 'pass', R.ok.length);
  if (Object.keys(px).length < 600 || R.all.length < 350 || R.ok.length < 50) { console.log('too few companies, old list kept'); process.exitCode = 1; return; }
  const top = topRows(R.ok); let H = null, was = null; const old = J(F);
  if (old) { try { const o = unseal(old, KEY); H = o.history; was = o.list; } catch { console.log('old record cannot be opened with this key, kept aside'); fs.writeFileSync(`data/top/fresh-until-${old.date}.json`, JSON.stringify(old)); } }
  // מחירים שאינם חדשים מאלה שכבר ברשימה מיום קודם (למשל ביום חג) לא מחליפים אותה. באותו יום מותר לחשב שוב, למשל אחרי תיקון
  // נוסחה חדשה: מחושבת מיד, גם באותם מחירים. day: היום של המחירים, כדי שהעדכון הרגיל של היום עוד ירוץ
  const day = was && was.prices === R.pd && was.rules !== RULES ? old.date : D;
  if (was && (was.prices > R.pd || (was.prices === R.pd && was.date < D && was.rules === RULES))) { console.log('older prices, old list kept'); return; }
  H = record(H, D, { prices: 'last close' });
  addDay(H, D, R.pd, top.map(x => x.t)); track(H, S, SH); for (const p of H.prev || []) track(p, S, SH);
  const out = { list: { formula: FORMULA, rules: RULES, date: D, prices: R.pd, scored: R.all.length, pass: R.ok.length, top, sectors: bySector(R.all, R.ok) }, history: H };
  fs.writeFileSync(F, JSON.stringify(seal(out, KEY, day)));
  console.log('locked list written');
}
if (!process.env.TOP_NO_RUN) await main();
