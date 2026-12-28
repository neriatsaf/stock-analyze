// מחירי סגירה רשמיים לכל חברות המאגר, מהקבצים הציבוריים של רשות ניירות הערך (fails-to-deliver, פעמיים בחודש).
// המידע ב־sec.gov ציבורי ומותר להעתקה ולפרסום. נשמר מחיר אחד לכל חברה בכל חצי חודש (האחרון שיש), ופיצולי מניות.
// data/top/px.json: { files, px: { T: { 'YYYYMMa': [מחיר, יום] } }, jumps: { T: [[יום, יחס, המחיר לפני]] }, cus: { T: [[יום, מזהה נייר הערך]] } }
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { evidence, secGet } from './top-splits.mjs';
import { classes } from './top-classes.mjs';
const UA = process.env.SEC_UA, F = process.env.TOP_PX || 'data/top/px.json', KEEP = 44; // 22 חודשים, כדי שיהיה מחיר גם לתאריך השווי הציבורי שבדוח השנתי
const now = process.env.TOP_NOW ? new Date(process.env.TOP_NOW) : new Date();
export const symKey = t => t.replace(/[^A-Z0-9]/g, '');
// הקובץ כתוב כשורות מופרדות ב־|. המחיר הוא הסגירה של היום שלפני תאריך הסליקה
// byC: מזהה נייר הערך של היום לכל חברה. בקובץ שאין בו שורות של החברה תחת הסימול שלה (אותו מנפיק, שש הספרות הראשונות של המזהה),
// היא נמצאת לפי המזהה תחת הסימול הישן, וחברה אחרת שהשתמשה בסימול נמחקת. סימול זמני ליד הסימול הרגיל (האניוול, יוני 2026) לא נקרא
export function parse(txt, want, byC = {}) {
  const out = {}, alt = {}, cur = {}; for (const c in byC) cur[byC[c]] = c;
  for (const l of txt.split('\n')) { const x = l.split('|'), p = Number(x[5]); if (x.length < 6 || !(p > 0.01) || !/^\d{8}$/.test(x[0])) continue; const t = want[symKey(x[2])], u = byC[x[1]]; if (t) (out[t] = out[t] || []).push([x[0], p, x[1]]); else if (u) (alt[u] = alt[u] || []).push([x[0], p, x[1]]); }
  for (const t in alt) if (!(out[t] || []).some(r => r[2].slice(0, 6) === cur[t].slice(0, 6))) out[t] = alt[t];
  for (const t in out) out[t].sort((a, b) => a[0] < b[0] ? -1 : 1);
  return out;
}
export const halves = (d, n) => { const o = []; let y = d.getUTCFullYear(), m = d.getUTCMonth() + 1; while (o.length < n) { for (const h of ['b', 'a']) o.push(`${y}${String(m).padStart(2, '0')}${h}`); if (--m === 0) { m = 12; y--; } } return o.slice(0, n); };
// מוסיף חצי חודש: המחיר האחרון, וקפיצות חריגות בין שני מחירים סמוכים (לזיהוי פיצול)
export function fold(S, k, rows) {
  for (const [t, a] of Object.entries(rows)) {
    const P = S.px[t] = S.px[t] || {}, prevK = Object.keys(P).filter(x => x < k).sort().pop(), seq = [...(prevK ? [[P[prevK][1], P[prevK][0]]] : []), ...a];
    const J = (S.jumps[t] || []).filter(j => j[0] < a[0][0] || j[0] > a[a.length - 1][0]);
    for (let i = 1; i < seq.length; i++) { const r = seq[i][1] / seq[i - 1][1]; if (r > 1.35 || r < 0.72) J.push([seq[i][0], Math.round(r * 1e4) / 1e4, seq[i - 1][1]]); }
    if (J.length) S.jumps[t] = J.sort((x, y) => x[0] < y[0] ? -1 : 1); else delete S.jumps[t];
    for (const x of a) { const C = S.cus[t] = S.cus[t] || [], l = C[C.length - 1]; if (!l || (l[1] !== x[2] && x[0] > l[0])) C.push([x[0], x[2]]); }
    P[k] = [a[a.length - 1][1], a[a.length - 1][0]];
  }
}
async function main() {
  const S = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : { src: 'SEC fails-to-deliver files, closing prices', files: {}, px: {}, jumps: {}, cus: {} };
  const want = { SPY: 'SPY' }; for (const f of fs.readdirSync('data/edgar')) if (/^[A-Z.]+\.json$/.test(f)) want[symKey(f.slice(0, -5))] = f.slice(0, -5);
  const list = halves(now, KEEP).reverse(); let add = 0;
  // קובץ ישן שחסר (למשל כי הרשות פרסמה אותו באיחור) נקרא רק אם אין אחריו קבצים, אחרת בונים הכל מחדש פעם אחת
  const known = Object.keys(S.files).sort(); // גם כשחברה החליפה סימול: בונים מחדש פעם אחת, כדי למצוא את המחירים שלה תחת הסימול הישן
  const byC = {}; for (const [t, C] of Object.entries(S.cus)) if (want[symKey(t)] === t && C.length) byC[C[C.length - 1][1]] = t;
  const late = Object.entries(S.cus).filter(([t, C]) => C.length && known.length && C[C.length - 1][0].slice(0, 6) > known[3].slice(0, 6) && !(S.asked || []).includes(C[C.length - 1][1])).map(([, C]) => C[C.length - 1][1]);
  if (late.length) { S.asked = [...(S.asked || []), ...late]; console.log('looking for old tickers', late.length); }
  if (process.env.TOP_REBUILD || late.length || (known.length && known[0] > list[4])) { S.files = {}; S.px = {}; S.jumps = {}; S.cus = {}; }
  for (const k of list) {
    if (S.files[k] || Object.keys(S.files).some(x => x > k)) continue;
    const r = await fetch(`https://www.sec.gov/files/data/fails-deliver-data/cnsfails${k}.zip`, { headers: { 'User-Agent': UA } });
    await new Promise(z => setTimeout(z, 300));
    if (!r.ok) { console.log(k, r.status); continue; }
    const z = path.join(os.tmpdir(), k + '.zip'); fs.writeFileSync(z, Buffer.from(await r.arrayBuffer()));
    const rows = parse(execFileSync('unzip', ['-p', z], { maxBuffer: 1 << 28 }).toString('latin1'), want, byC), n = Object.keys(rows).length;
    if (n < 300 || !rows.SPY) { console.log(k, 'too few prices', n); continue; }
    fold(S, k, rows); S.files[k] = r.headers.get('last-modified') || 'ok'; add++; console.log(k, n);
  }
  const keep = new Set(list); for (const k of Object.keys(S.files)) if (!keep.has(k)) { delete S.files[k]; for (const t in S.px) delete S.px[t][k]; }
  for (const t in S.jumps) { S.jumps[t] = S.jumps[t].filter(j => j[0] >= list[0].slice(0, 6)); if (!S.jumps[t].length) delete S.jumps[t]; }
  if (add) { fs.mkdirSync(path.dirname(F), { recursive: true }); fs.writeFileSync(F, JSON.stringify(S)); }
  console.log('added', add, 'latest', Object.keys(S.files).sort().pop());
  return add;
}
// מספר המניות מעמוד השער של הדוחות (לפי רבעון) ומספר המניות המדולל, בקשה אחת לכל רבעון לכל החברות. לשווי השוק ולאישור פיצולים
async function shares(add) {
  const G = path.join(path.dirname(F), 'shares.json'), old = fs.existsSync(G) ? JSON.parse(fs.readFileSync(G, 'utf8'))._upd : null;
  if (!add && !process.env.TOP_SHARES && old && now - Date.parse(old) < 6 * 864e5) return; // פעם בשבוע מספיק
  const cik = {}; for (const f of fs.readdirSync('data/edgar')) if (/^[A-Z.]+\.json$/.test(f)) { const c = JSON.parse(fs.readFileSync('data/edgar/' + f, 'utf8')); if (c.cik) (cik[Number(c.cik)] = cik[Number(c.cik)] || []).push(f.slice(0, -5)); }
  const out = {}; let y = now.getUTCFullYear(), q = Math.floor(now.getUTCMonth() / 3) + 1, ok = 0; const Q = []; for (let i = 0; i < 10; i++) { Q.push([y, q]); if (--q === 0) { q = 4; y--; } }
  const get = async (path, k) => {
    const r = await fetch(`https://data.sec.gov/api/xbrl/frames/${path}.json`, { headers: { 'User-Agent': UA } }); await new Promise(z => setTimeout(z, 300));
    if (!r.ok) { console.log(path, r.status); return; } ok++;
    for (const x of (await r.json()).data || []) for (const t of cik[x.cik] || []) if (x.val > 0) { const o = out[t] = out[t] || { e: [], w: [] }; (o[k] = o[k] || []).push([x.end, x.val]); }
  };
  for (const [Y, K] of Q) await get(`dei/EntityCommonStockSharesOutstanding/shares/CY${Y}Q${K}I`, 'e');
  for (const [Y, K] of Q.slice(0, 4)) await get(`us-gaap/WeightedAverageNumberOfDilutedSharesOutstanding/shares/CY${Y}Q${K}`, 'w');
  // יחסי פיצול שהחברות דיווחו בדוחות עצמם. לא כל חברה מדווחת, ולכן זה רק מגלה פיצול שלא נראה במחיר, ולא שולל פיצול
  for (const [Y, K] of Q.slice(0, 8)) for (const z of ['', 'I']) await get(`us-gaap/StockholdersEquityNoteStockSplitConversionRatio1/pure/CY${Y}Q${K}${z}`, 's');
  for (const o of Object.values(out)) for (const k of ['e', 'w', 's']) if (!o[k]) continue; else o[k].sort((a, b) => a[0] < b[0] ? -1 : 1);
  if (ok >= 6) fs.writeFileSync(G, JSON.stringify({ _upd: now.toISOString().slice(0, 10), ...out })); console.log('shares', Object.keys(out).length, 'requests ok', ok);
}
// קפיצות מחיר שמספר המניות לא מכריע: נבדקות בהודעות של החברה. תשובה שנשמרה לא נבדקת שוב
async function splits() {
  const G = path.join(path.dirname(F), 'splits.json'), J = f => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}, DB = J(G), cik = {};
  for (const f of fs.readdirSync('data/edgar')) if (/^[A-Z.]+\.json$/.test(f)) { const c = J('data/edgar/' + f); if (c.cik) cik[c.t] = c.cik; }
  const { unsure } = await import('./top-daily.mjs'), S = J(F), need = unsure(S, J(path.join(path.dirname(F), 'shares.json')), cik), open = {}, n = await evidence(need, secGet(UA), DB, open);
  for (const t in DB) { for (const d in DB[t]) if (!(S.jumps[t] || []).some(j => j[0] === d)) delete DB[t][d]; if (!Object.keys(DB[t]).length) delete DB[t]; }
  fs.writeFileSync(G, JSON.stringify(DB, null, 1)); console.log('unclear price jumps', need.length, 'newly settled', n, 'still open', JSON.stringify(open));
}
// חברות שאין להן שווי שוק מהנתונים המרוכזים: מספר המניות מתוך הדוח האחרון שלהן
async function byClass() {
  const D = path.dirname(F), J = f => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null, { compute, readCos } = await import('./top-daily.mjs'), day = now.toISOString().slice(0, 10), G = path.join(D, 'classes.json');
  const need = compute(day, { ...J(F), ev: J(path.join(D, 'splits.json')) || {} }, J(path.join(D, 'shares.json')), readCos(J)).miss, old = J(G) || {}, DB = await classes(need, secGet(UA), Object.fromEntries(Object.entries(old).filter(([t]) => need.some(x => x[0] === t))), day);
  fs.writeFileSync(G, '{\n' + Object.entries(DB).map(([t, x]) => ` ${JSON.stringify(t)}: ${JSON.stringify(x)}`).join(',\n') + '\n}\n'); console.log('share classes', need.length, 'settled', Object.values(DB).filter(x => x.n && !x.why).length);
}
if (!process.env.TOP_NO_RUN) { await shares(await main()); await splits(); await byClass(); }
