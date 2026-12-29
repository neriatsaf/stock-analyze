// בדיקה של השמות שאין להם קובץ במאגר הדוחות: לכל שם בין 1,000 הגדולים (ובקובץ התוספות) שאין לו data/edgar/<T>.json,
// איזה טפסים הוא מגיש (10-K, 20-F, 40-F), באיזה תקן (us-gaap או ifrs), ואם יש לו הכנסות ורווח שנתיים בדוח 10-K, ובאיזה מושג.
// לבדיקה בלבד, בענף עבודה. כותב ל־data/inspect/missing-diag.json. שימוש: SEC_UA=... node scripts/factsdiag.mjs [TICKERS...]
import fs from 'node:fs'; import path from 'node:path';
const UA = process.env.SEC_UA || '', TOP = Number(process.env.TOP || 1000);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let last = 0;
async function get(url) { const w = last + 250 - Date.now(); if (w > 0) await sleep(w); last = Date.now();
  for (let i = 0; i < 3; i++) { const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } }); if (r.ok) return r.json(); if (r.status === 404) return null; await sleep(2000 * (i + 1)); } return 'error'; }
const map = await get('https://www.sec.gov/files/company_tickers.json');
const list = Object.values(map).map(x => ({ t: String(x.ticker).toUpperCase().replace(/-/g, '.'), cik: String(x.cik_str).padStart(10, '0'), name: x.title }));
const byT = Object.fromEntries(list.map(x => [x.t, x]));
const extra = fs.existsSync('data/edgar-extra.txt') ? fs.readFileSync('data/edgar-extra.txt', 'utf8').split(/\s+/).map(s => s.trim().toUpperCase()).filter(Boolean) : [];
let want = process.argv.slice(2).map(s => s.toUpperCase());
if (!want.length) { const seen = new Set(); for (const x of [...extra.map(t => byT[t]).filter(Boolean), ...list.slice(0, TOP)]) if (!seen.has(x.t)) { seen.add(x.t); if (!fs.existsSync(path.join('data/edgar', x.t + '.json'))) want.push(x.t); } }
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
const out = [];
const RAW = { NTNX: ['NetIncomeLoss', 'ProfitLoss', 'WeightedAverageNumberOfDilutedSharesOutstanding'], ASTS: ['ShortTermInvestments', 'MarketableSecuritiesCurrent', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent', 'CashAndCashEquivalentsAtCarryingValue'], TGT: ['ShortTermInvestments', 'MarketableSecuritiesCurrent', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent'], LYB: ['ShortTermInvestments', 'MarketableSecuritiesCurrent', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent'], BG: ['ShortTermInvestments', 'MarketableSecuritiesCurrent', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent'], SBAC: ['ShortTermInvestments', 'MarketableSecuritiesCurrent', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent'], MCD: ['WeightedAverageNumberOfDilutedSharesOutstanding'], TEM: ['WeightedAverageNumberOfDilutedSharesOutstanding', 'NetIncomeLoss'] };
for (const t of want) {
  const x = byT[t]; if (!x) { out.push({ t, why: 'not in the SEC ticker list' }); continue; }
  const j = await get(`https://data.sec.gov/api/xbrl/companyfacts/CIK${x.cik}.json`);
  if (j === 'error') { out.push({ t, cik: x.cik, name: x.name, why: 'fetch failed' }); continue; }
  if (!j) { out.push({ t, cik: x.cik, name: x.name, why: 'no companyfacts (404)' }); continue; }
  const forms = {}, tax = {};
  for (const [tx, cs] of Object.entries(j.facts || {})) { tax[tx] = Object.keys(cs).length; for (const f of Object.values(cs)) for (const us of Object.values(f.units || {})) for (const u of us) if (u.form) forms[u.form.replace(/\/A$/, '')] = (forms[u.form.replace(/\/A$/, '')] || 0) + 1; }
  // מושגים של הכנסות ורווח עם ערכים שנתיים בדוח 10-K, בכל תקן חוץ מ־dei
  const rawf = {}; for (const n of RAW[t] || []) { const f = ((j.facts || {})['us-gaap'] || {})[n]; if (f) rawf[n] = Object.fromEntries(Object.entries(f.units).map(([u, a]) => [u, a.filter(x => x.end >= '2022-06-01' && /^10-K/.test(x.form || '')).map(x => [x.start || '', x.end, x.val, x.form, x.fp, x.filed, x.accn].join('|'))])); }
  const ann = re => { const r = []; for (const [tx, cs] of Object.entries(j.facts || {})) { if (tx === 'dei') continue; for (const [n, f] of Object.entries(cs)) { if (!re.test(n)) continue; for (const [unit, us] of Object.entries(f.units || {})) { if (unit !== 'USD') continue;
    const ys = new Set(us.filter(u => /^10-K/.test(u.form || '') && u.fp === 'FY' && u.start && days(u.start, u.end) >= 330 && days(u.start, u.end) <= 400).map(u => u.end.slice(0, 4)));
    if (ys.size) r.push({ tax: tx, name: n, years: [...ys].sort().slice(-4).join(' '), n: ys.size }); } } } return r.sort((a, b) => b.n - a.n).slice(0, 8); };
  // גם עם הגבלה רק על סוג הטופס, בלי fp: אצל חלק מהחברות fp בדוח השנתי הוא לא FY
  const fpOther = (() => { const s = new Set(); for (const [tx, cs] of Object.entries(j.facts || {})) { if (tx === 'dei') continue; for (const n of ['Revenues', 'NetIncomeLoss']) { const f = cs[n]; if (!f) continue; for (const us of Object.values(f.units || {})) for (const u of us) if (/^10-K/.test(u.form || '') && u.fp && u.fp !== 'FY') s.add(u.fp); } } return [...s]; })();
  out.push({ t, cik: x.cik, name: j.entityName || x.name, forms, tax, rev: ann(/revenue|sales/i), raw: rawf, ni: ann(/^(NetIncomeLoss|ProfitLoss|NetIncomeLossAvailableToCommonStockholdersBasic|ProfitLossAttributableToOwnersOfParent)$/), fpOther });
  // הדוחות האחרונים שהוגשו (מהרשימה של הרשות), עם תאריך הדוח ואם יש בהם נתונים מתויגים, כדי לראות דוח שהוגש ולא נכנס לנתונים
  if (process.argv.length > 2) { const sub = await get(`https://data.sec.gov/submissions/CIK${x.cik}.json`); const r = sub && sub.filings && sub.filings.recent;
    // השורות של הרווח הנקי מ־2026 והלאה, כפי שהן בנתונים המתויגים, כדי לראות אם הדוח השנתי האחרון נכנס אליהם
    const nl = (((j.facts || {})['us-gaap'] || {}).NetIncomeLoss || { units: {} }).units.USD || [];
    out[out.length - 1].ni26 = nl.filter(u => u.end >= '2026-01-01').map(u => ({ form: u.form, fp: u.fp, fy: u.fy, start: u.start, end: u.end, filed: u.filed, accn: u.accn })).slice(-12);
    if (r) out[out.length - 1].recent = r.form.map((f, i) => ({ f, filed: r.filingDate[i], rep: r.reportDate[i], xbrl: r.isXBRL[i], ixbrl: r.isInlineXBRL[i], acc: r.accessionNumber[i] })).filter(x => /^10-[KQ]/.test(x.f)).slice(0, 6); }
  console.log(t, JSON.stringify(forms).slice(0, 80));
}
fs.mkdirSync('data/inspect', { recursive: true });
fs.writeFileSync('data/inspect/missing-diag.json', JSON.stringify({ upd: new Date().toISOString(), count: out.length, rows: out }));
console.log('diagnosed', out.length);
