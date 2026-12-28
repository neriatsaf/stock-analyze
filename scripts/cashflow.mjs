// הוצאות השקעה מדוח תזרים המזומנים עצמו, לחברות שמדווחות עליהן בסעיף משלהן ולא בתג רגיל (קונוקו־פיליפס, נקסטארה, ולרו).
// השורות של כל חברה נבחרו אחרי קריאת הדוח, ורשומות ב־data/capex-lines.json. שורה שלא נמצאה בדוח חדש: הנתון שוב חסר, ולא מוערך.
// כותב data/edgar-cf.json: { T: { acc, form, at, y: { סוף שנה: מיליונים } } }, ומעדכן את data/edgar. שימוש: SEC_UA=... node scripts/cashflow.mjs [טיקרים]
import fs from 'node:fs';
import { txt, parseR } from './rfile.mjs';
const L = 'data/capex-lines.json', G = 'data/edgar-cf.json', J = f => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
const norm = s => s.toLowerCase().replace(/[—–]/g, '-').replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
const day = s => { const t = Date.parse(String(s).replace(/\./g, '') + ' UTC'); return isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null; };
// סכום השורות הרשומות, לכל עמודה. שורה ראשונה שחסרה, או ערך חיובי (כניסה): אין נתון. תא ריק הוא אפס
export function capexLines(rule, p) {
  const names = (rule.first || rule.all || []).map(norm), rows = names.map(n => { const r = p.rows.filter(x => (n.endsWith('*') ? norm(x.label).startsWith(n.slice(0, -1)) : norm(x.label) === n) && !/non-?cash|supplement/i.test(x.sec)); return rule.all ? r : r.slice(0, 1); });
  if (!names.length || rows.some(r => !r.length)) return null; const out = {};
  p.dates.forEach((d, i) => { const e = day(d), v = rows.flat().map(r => r.vals[i]); if (!e || v.some(x => x > 0) || v.every(x => x == null)) return; out[e] = Math.round(-v.reduce((a, x) => a + (x || 0), 0) * 10) / 10; });
  return Object.keys(out).length ? out : null;
}
// הנתון מהדוח קובע גם כשיש תג, כי אצל החברות האלה התג הוא של רכישות אחרות (אנטרו מידסטרים)
export function applyCf(c, x) {
  let n = 0; for (const y of c.years || []) { const k = x && Object.keys(x.y || {}).find(e => Math.abs(Date.parse(e) - Date.parse(y.end)) <= 10 * 864e5); if (k && y.capex !== x.y[k]) { y.capex = x.y[k]; n++; } }
  return n;
}
async function main() {
  const UA = process.env.SEC_UA || '', R = J(L), DB = J(G) || {}, want = process.argv.slice(2);
  const get = async u => { for (let i = 0; i < 3; i++) { await new Promise(r => setTimeout(r, 180)); const r = await fetch(u, { headers: { 'User-Agent': UA } }); if (r.ok) return r.text(); if (r.status === 404) return null; await new Promise(z => setTimeout(z, 1500 * (i + 1))); } return null; };
  for (const [t, rule] of Object.entries(R)) {
    if (!rule || typeof rule !== 'object' || rule.none || (want.length && !want.includes(t))) continue; const f = `data/edgar/${t}.json`, c = J(f); if (!c) continue;
    const s = await get(`https://data.sec.gov/submissions/CIK${String(Number(c.cik)).padStart(10, '0')}.json`); if (!s) { console.log(t, 'not read'); continue; }
    const r = JSON.parse(s).filings.recent, i = r.form.findIndex(x => x === '10-K'); if (i < 0) continue; const acc = r.accessionNumber[i];
    if (!DB[t] || DB[t].acc !== acc || want.length) {
      const dir = `https://www.sec.gov/Archives/edgar/data/${Number(c.cik)}/${acc.replace(/-/g, '')}`, fs0 = await get(dir + '/FilingSummary.xml'), g = (m, k) => txt((m.match(new RegExp(`<${k}>([\\s\\S]*?)</${k}>`, 'i')) || [])[1]);
      const rep = fs0 && [...fs0.matchAll(/<Report[^>]*>([\s\S]*?)<\/Report>/gi)].map(m => ({ s: g(m[1], 'ShortName'), f: g(m[1], 'HtmlFileName') })).find(x => /cash flow/i.test(x.s) && !/parenthetical|detail|polic|table/i.test(x.s));
      const html = rep && await get(dir + '/' + rep.f); if (!html) { console.log(t, 'statement not read'); continue; }
      const y = capexLines(rule, parseR(html)); console.log(t, r.reportDate[i], y ? JSON.stringify(y) : 'LINES NOT FOUND');
      // שנים שכבר נקראו מדוחות קודמים נשארות
      DB[t] = { acc, at: r.filingDate[i], y: { ...((DB[t] || {}).y || {}), ...(y || {}) }, ...(y ? {} : { miss: 1 }) };
    }
    if (applyCf(c, DB[t])) fs.writeFileSync(f, JSON.stringify(c));
  }
  fs.writeFileSync(G, JSON.stringify(DB, null, 1) + '\n');
}
if (process.argv[1] && process.argv[1].endsWith('cashflow.mjs')) await main();
