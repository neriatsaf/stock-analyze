// מסכם את החוב מטבלאות המאזן שנקראו (data/inspect/bs) לקובץ אחד, data/edgar-bs.json, לפי מניה ותאריך.
// החוב: כל השורות בצד ההתחייבויות שהשם שלהן הוא חוב (חוב, הלוואות, שטרות, אגרות חוב, מסגרות אשראי, נייר ערך מסחרי),
// בלי חכירות, ריבית לשלם וחוב של קרנות מאוחדות שאין לחברה חבות עליו. שורת ״סך החוב״ מחליפה את החלקים שלה.
// אפס: המאזן נקרא, יש בו שורות התחייבויות, ואין בו אף שורת חוב. לבדיקה ולתיקון חוב חסר באתר.
import fs from 'node:fs';
const DIR = 'data/inspect/bs', OUT = 'data/edgar-bs.json';
const DEBT = /\b(debt|borrowings?|notes?(?! receivable)|bonds?|debentures?|loans?|credit (facility|facilities|agreement)|line of credit|revolv\w*|commercial paper|term loan|securiti[sz]ation|mortgages?|convertible|senior (unsecured|secured)|obligations? under|current (maturities|portion) of long-term obligations)\b|^(long|short)-term obligations\b/i;
const NOT = /\bCLO\b|fund borrowings|letters? of credit|interest (payable|accrued)|accrued interest|receivable|deferred|tax|derivative|warrant|deposits?|customer|policyholder|(of|issued by) consolidated (funds|vies?|entities|variable|investment|sponsored)|consolidated (funds|vies?|investment products)|\bCIP\b|floor ?plan|non-?recourse|due to (affiliat|related)|payable to|dividend|guarantee|asset retirement|pension|benefit|contingent|earn-?out|unearned|obligations? (to|for) (return|purchase)|repurchase agreements|securities sold|financial instruments|collateral/i;
// תאריך מכותרת העמודה, גם כשאחריו כתובה היחידה (למשל ״Mar. 31, 2026 USD ($)״)
const pd = s => { const m = String(s).replace(/\./g, '').match(/[A-Za-z]{3,9} \d{1,2}, \d{4}/); const t = m ? Date.parse(m[0] + ' UTC') : NaN; return isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null; };
// יחידת הסכומים בדוח: כשסך הנכסים בטבלה רחוק פי אלף או פי מיליון מסך הנכסים במאגר באותו תאריך, היחידה נקראה לא נכון
function rescale(f) {
  const ta = (f.rows || []).find(r => /^total assets$/i.test(r.label.trim())); if (!ta) return f;
  const ks = [];
  (f.dates || []).forEach((ds, i) => { const d = pd(ds), y = d && (ED[f._t] || []).find(y => Math.abs(Date.parse(y.end) - Date.parse(d)) <= 10 * 864e5);
    if (y && y.assets > 0 && typeof ta.vals[i] === 'number' && ta.vals[i] > 0) ks.push(Math.log10(ta.vals[i] / y.assets)); });
  if (!ks.length) return f;
  const p = Math.round(ks[0] / 3) * 3;
  if (!p || ks.some(k => Math.abs(k - p) > 0.05)) return f;
  return { ...f, _rescaled: p, rows: f.rows.map(r => ({ ...r, vals: r.vals.map(v => typeof v === 'number' ? Math.round(v / Math.pow(10, p) * 10) / 10 : v) })) };
}
function classify(f) {
  f = rescale(f);
  // שורה היא התחייבות לפי הכותרת שמעליה (״התחייבויות״, ״התחייבויות שוטפות״), כי סדר השורות בקובץ לא תמיד נשמר
  const EQ = /\b(stock|capital|retained|earnings|deficit|comprehensive|treasury|non-?controlling|noncontrolling|equity|partners|members|redeemable|mezzanine)\b/i;
  const seen = new Set(), liab = [];
  // מאזן מכמה חלקים (החברה המאוחדת ועוד חברות בנות או מגזרים, כל אחד עם ״סך הנכסים״ משלו): שורה שחוזרת באותו שם ובאותו חלק
  // נלקחת פעם אחת, עם הערך הגדול (של החברה המאוחדת), כדי שהחוב לא ייספר כמה פעמים
  const all = f.rows || [], isTA = r => /^total assets$/i.test(r.label.trim());
  const multi = all.filter(isTA).length > 1;
  let rowsIn = all;
  if (multi) {
    // כל חלק מתחיל אחרי ״סך הנכסים״ של החלק הקודם. החלק עם סך הנכסים הגדול הוא בדרך כלל המאוחד: כשיש בו שורות חוב לוקחים רק אותו.
    // כשאין בו (למשל ברקשייר, שמציגה את החוב רק לפי מגזרים) והמגזרים מסתכמים אליו, מחברים את המגזרים
    const parts = []; let cur = [];
    for (const r of all) { if (isTA(r) && cur.some(isTA)) { parts.push(cur); cur = []; } cur.push(r); }
    parts.push(cur);
    const ta = p => { const r = p.find(isTA); return r && typeof r.vals[0] === 'number' ? r.vals[0] : -Infinity; };
    const hasDebtRow = p => p.some(r => DEBT.test(r.label.replace(/\((see )?notes? [\d, and]+\)/ig, '')) && !NOT.test(r.label));
    parts.sort((a, b) => ta(b) - ta(a));
    const big = parts[0], rest = parts.slice(1), sumRest = rest.reduce((t, p) => t + Math.max(ta(p), 0), 0);
    if (!hasDebtRow(big) && Math.abs(sumRest - ta(big)) <= 0.01 * ta(big)) { rowsIn = [].concat(...rest); f._seg = true; }
    else {
      // אחרת: שורה שחוזרת באותו שם ובאותו חלק נלקחת פעם אחת, עם הערך הגדול (של החברה המאוחדת). השורות לא תמיד מסודרות לפי החלקים
      const by = new Map(); for (const r of all) { const k = (r.sec || '') + '|' + r.label; const o = by.get(k); if (!o || (r.vals[0] ?? -Infinity) > (o.vals[0] ?? -Infinity)) by.set(k, r); } rowsIn = [...by.values()];
    }
  }
  for (const r of rowsIn) {
    const key = r.label + '|' + JSON.stringify(r.vals); if (seen.has(key)) continue; seen.add(key);
    if (/liabilit|\bdebt\b|borrowings|long-term obligations/i.test(r.sec || '') && !EQ.test(r.label) && !/^total liabilities\b/i.test(r.label)) liab.push(r);
  }
  if (liab.length < 2) return null;
  const clean = l => l.replace(/\((see )?notes? [\d, and]+\)/ig, '');
  const leaseOnly = l => /lease/i.test(l) && !/\b(debt|borrowings?|notes|bonds|loans?)\b/i.test(l);
  // הלוואות שמובטחות בחייבים הן חוב (״borrowings ... receivables״), למרות המילה חייבים
  // חכירה לבד (״obligations under finance leases״) היא לא חוב באתר, כמו אצל הספק. שורה שמחברת חוב וחכירה נשארת, כי אי אפשר להפריד
  const lease = l => /\bleases?\b/i.test(l) && !/\b(debt|borrowings?|notes?|loans?|bonds?|debentures?)\b/i.test(l);
  // מה שבסוגריים (״includes debt issued by consolidated VIEs״) לא הופך שורת חוב רגילה לשורה שלא נספרת
  // ״net of deferred financing costs״ ו״net of unamortized discount״ לא הופכים שורת חוב לשורה שלא נספרת
  const notOk = l0 => { const l = l0.replace(/\([^)]*\)/g, ' ').replace(/,?\s*net of\b.*$/i, ''); return !lease(l) && (!NOT.test(l) || /\bpromissory notes?\b/i.test(l) || (/\bborrowings?\b/i.test(l) && !NOT.test(l.replace(/receivables?|collateral\w*/ig, '')))); };
  const debt = liab.filter(r => DEBT.test(clean(r.label)) && notOk(r.label) && !leaseOnly(r.label) && !/^total (current|non-?current|long-term)? ?liabilit/i.test(r.label));
  // ״סך החוב״ מחליף רק את השורות שבאותו חלק של המאזן (למשל סך החוב לטווח ארוך), לא את החוב השוטף
  const secs = [...new Set(debt.map(r => r.sec))], use = [];
  for (const sc of secs) {
    const ds = debt.filter(r => r.sec === sc), tt = ds.filter(r => /^total\b/i.test(r.label));
    if (tt.length) { use.push(tt[0]); continue; }
    // שורה שהיא סכום של השורות שלפניה (למשל ״חוב״ אחרי ״חלק שוטף״ ו״חוב לטווח ארוך״) מחליפה אותן, כדי לא לספור פעמיים
    const keep = [];
    for (const r of ds) {
      const v = r.vals[0]; let s = 0, k = 0;
      for (let i = keep.length - 1; i >= 0; i--) { s += keep[i].vals[0] || 0; k++; if (k >= 2 && typeof v === 'number' && v > 0 && Math.abs(s - v) <= 0.005 * v + 0.5) { keep.splice(i, k); break; } }
      keep.push(r);
    }
    use.push(...keep);
  }
  const n = (f.dates || []).length || 1, out = [];
  for (let i = 0; i < n; i++) {
    const d = pd(f.dates[i]); if (!d) continue;
    // המאזן נקרא שלם: סכום שורות ההתחייבויות (בלי שורות סיכום) שווה לסך ההתחייבויות שבמאזן, או לנכסים פחות ההון במאגר
    const complete = (tolT, tolA) => {
      const tot = (f.rows || []).find(r => /^total liabilities$/i.test(r.label.trim()) && typeof r.vals[i] === 'number');
      const sum = liab.filter(r => !/^total\b|\bbefore\b|subtotal/i.test(r.label)).reduce((a, r) => a + (typeof r.vals[i] === 'number' ? r.vals[i] : 0), 0);
      const y = (ED[f._t] || []).find(y => Math.abs(Date.parse(y.end) - Date.parse(d)) <= 10 * 864e5);
      const alt = y && y.assets > 0 && typeof y.eq === 'number' ? y.assets - y.eq : null;
      return (tot && tot.vals[i] > 0 && Math.abs(sum - tot.vals[i]) <= tolT * tot.vals[i]) || (!tot && alt > 0 && Math.abs(sum - alt) <= tolA * alt);
    };
    // שורת חוב בלי ערך לתאריך הזה: אפס רק כשסכום ההתחייבויות שווה לסך שלהן (עד חצי אחוז), כלומר שום דבר לא חסר. אחרת אין מסקנה
    if (use.length && use.every(r => typeof r.vals[i] !== 'number')) { if (!multi && complete(0.005, 0.005)) out.push({ end: d, debt: 0, rows: use.map(r => r.label).slice(0, 6), blank: true, acc: f.acc, ok: true }); continue; }
    const v = use.reduce((a, r) => a + (typeof r.vals[i] === 'number' ? r.vals[i] : 0), 0);
    // בלי שורת חוב: אפס רק כשהמאזן נקרא שלם (עד 3% מסך ההתחייבויות, או 5% מהנכסים פחות ההון, בגלל זכויות מיעוט)
    if (!use.length && (multi || !complete(0.03, 0.05))) continue;
    out.push({ end: d, debt: Math.round(v * 10) / 10, rows: use.map(r => r.label).slice(0, 6), acc: f.acc, ok: !f._seg && complete(0.03, 0.05), ...(use.some(r => /current|short-term|due within one year|commercial paper|loans and notes payable/i.test(r.label)) ? { cur: true } : {}), ...(use.some(r => /\bleases?\b/i.test(r.label)) ? { lease: true } : {}) });
  }
  return out;
}
const res = {}, ED = {};
for (const fn of fs.existsSync(DIR) ? fs.readdirSync(DIR) : []) {
  const j = JSON.parse(fs.readFileSync(`${DIR}/${fn}`, 'utf8')); const by = {};
  try { ED[j.t] = JSON.parse(fs.readFileSync(`data/edgar/${j.t}.json`, 'utf8')).years || []; } catch (e) { ED[j.t] = []; }
  for (const f of j.filings || []) f._t = j.t;
  // מהדוח החדש לישן: ערך מדוח חדש יותר (מוצג מחדש) גובר
  for (const f of j.filings || []) { if (f.err) continue; for (const x of classify(f) || []) if (!(x.end in by)) by[x.end] = x; }
  if (Object.keys(by).length) res[j.t] = by;
}
fs.writeFileSync(OUT, JSON.stringify({ upd: new Date().toISOString().slice(0, 10), unit: 'USD millions', note: 'debt from the balance sheet table of the 10-K, for companies checked in data/inspect/bs', t: res }));
console.log(Object.keys(res).length, 'companies');
// APPLY=1: מוסיף את החוב מהמאזן גם לקבצים הקיימים ב־data/edgar, בלי למשוך את הדוחות מחדש
if (process.env.APPLY) {
  let n = 0;
  // כל הקבצים, גם של חברה שכבר אין לה ערך מהמאזן: ערך ישן שכבר לא נמצא בטבלה נמחק (למשל ערך שזז לשנה הלא נכונה)
  for (const f of fs.readdirSync('data/edgar').filter(f => f.endsWith('.json'))) {
    const t = f.slice(0, -5), bs = res[t] || {}, p = `data/edgar/${f}`;
    const c = JSON.parse(fs.readFileSync(p, 'utf8')); let ch = false;
    for (const y of c.years || []) { const k = Object.keys(bs).find(e => Math.abs(Date.parse(e) - Date.parse(y.end)) <= 10 * 864e5); if (k && (y.bsDebt !== bs[k].debt || !!y.bsOk !== !!bs[k].ok || !!y.bsCur !== !!bs[k].cur || !!y.bsLease !== !!bs[k].lease)) { y.bsDebt = bs[k].debt; if (bs[k].ok) y.bsOk = true; else delete y.bsOk; if (bs[k].cur) y.bsCur = true; else delete y.bsCur; if (bs[k].lease) y.bsLease = true; else delete y.bsLease; ch = true; } else if (!k && ('bsDebt' in y || 'bsOk' in y || 'bsCur' in y || 'bsLease' in y)) { delete y.bsDebt; delete y.bsOk; delete y.bsCur; delete y.bsLease; ch = true; } }
    if (ch) { fs.writeFileSync(p, JSON.stringify(c)); n++; }
  }
  console.log('applied to', n, 'files');
}
