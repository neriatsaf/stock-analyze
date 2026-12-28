// מחירי סגירה רשמיים לכל חברות המאגר, מהקבצים הציבוריים של רשות ניירות הערך (fails-to-deliver, פעמיים בחודש).
// המידע ב־sec.gov ציבורי ומותר להעתקה ולפרסום. נשמר מחיר אחד לכל חברה בכל חצי חודש (האחרון שיש), ופיצולי מניות.
// data/top/px.json: { files: { 'YYYYMMa': last-modified }, px: { T: { 'YYYYMMa': [מחיר, יום] } }, jumps: { T: [[יום, יחס]] } }
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const UA = process.env.SEC_UA, F = process.env.TOP_PX || 'data/top/px.json', KEEP = 28; // 14 חודשים
const now = process.env.TOP_NOW ? new Date(process.env.TOP_NOW) : new Date();
export const symKey = t => t.replace(/[^A-Z0-9]/g, '');
// הקובץ כתוב כשורות מופרדות ב־|. המחיר הוא הסגירה של היום שלפני תאריך הסליקה
export function parse(txt, want) {
  const out = {};
  for (const l of txt.split('\n')) { const x = l.split('|'), t = x.length >= 6 && want[symKey(x[2])], p = Number(x[5]); if (!t || !(p > 0.01) || !/^\d{8}$/.test(x[0])) continue; (out[t] = out[t] || []).push([x[0], p]); }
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
    P[k] = [a[a.length - 1][1], a[a.length - 1][0]];
  }
}
async function main() {
  const S = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : { src: 'SEC fails-to-deliver files, closing prices', files: {}, px: {}, jumps: {} };
  const want = { SPY: 'SPY' }; for (const f of fs.readdirSync('data/edgar')) if (/^[A-Z.]+\.json$/.test(f)) want[symKey(f.slice(0, -5))] = f.slice(0, -5);
  const list = halves(now, KEEP).reverse(); let add = 0;
  for (const k of list) {
    if (S.files[k]) continue;
    const r = await fetch(`https://www.sec.gov/files/data/fails-deliver-data/cnsfails${k}.zip`, { headers: { 'User-Agent': UA } });
    await new Promise(z => setTimeout(z, 300));
    if (!r.ok) { console.log(k, r.status); continue; }
    const z = path.join(os.tmpdir(), k + '.zip'); fs.writeFileSync(z, Buffer.from(await r.arrayBuffer()));
    const rows = parse(execFileSync('unzip', ['-p', z], { maxBuffer: 1 << 28 }).toString('latin1'), want), n = Object.keys(rows).length;
    if (n < 300 || !rows.SPY) { console.log(k, 'too few prices', n); continue; }
    fold(S, k, rows); S.files[k] = r.headers.get('last-modified') || 'ok'; add++; console.log(k, n);
  }
  const keep = new Set(list); for (const k of Object.keys(S.files)) if (!keep.has(k)) { delete S.files[k]; for (const t in S.px) delete S.px[t][k]; }
  for (const t in S.jumps) { S.jumps[t] = S.jumps[t].filter(j => j[0] >= list[0].slice(0, 6)); if (!S.jumps[t].length) delete S.jumps[t]; }
  if (add) { fs.mkdirSync(path.dirname(F), { recursive: true }); fs.writeFileSync(F, JSON.stringify(S)); }
  console.log('added', add, 'latest', Object.keys(S.files).sort().pop());
}
if (!process.env.TOP_NO_RUN) await main();
