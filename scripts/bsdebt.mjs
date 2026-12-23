// מסכם את החוב מטבלאות המאזן שנקראו (data/inspect/bs) לקובץ אחד, data/edgar-bs.json, לפי מניה ותאריך.
// החוב: כל השורות בצד ההתחייבויות שהשם שלהן הוא חוב (חוב, הלוואות, שטרות, אגרות חוב, מסגרות אשראי, נייר ערך מסחרי),
// בלי חכירות, ריבית לשלם וחוב של קרנות מאוחדות שאין לחברה חבות עליו. שורת ״סך החוב״ מחליפה את החלקים שלה.
// אפס: המאזן נקרא, יש בו שורות התחייבויות, ואין בו אף שורת חוב. לבדיקה ולתיקון חוב חסר באתר.
import fs from 'node:fs';
const DIR = 'data/inspect/bs', OUT = 'data/edgar-bs.json';
const DEBT = /\b(debt|borrowings?|notes?(?! receivable)|bonds?|debentures?|loans?|credit (facility|facilities|agreement)|line of credit|revolv\w*|commercial paper|term loan|securiti[sz]ation|mortgages?|convertible|senior (unsecured|secured)|obligations? under)\b/i;
const NOT = /\bCLO\b|fund borrowings|letters? of credit|interest (payable|accrued)|accrued interest|receivable|deferred|tax|derivative|warrant|deposits?|customer|policyholder|of consolidated (funds|vies?|entities|variable)|consolidated (funds|vies?)|non-?recourse|due to (affiliat|related)|payable to|dividend|guarantee|asset retirement|pension|benefit|contingent|earn-?out|unearned|obligations? (to|for) (return|purchase)|repurchase agreements|securities sold|financial instruments|collateral/i;
const pd = s => { const t = Date.parse(String(s).replace(/\./g, '')); return isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null; };
function classify(f) {
  // שורה היא התחייבות לפי הכותרת שמעליה (״התחייבויות״, ״התחייבויות שוטפות״), כי סדר השורות בקובץ לא תמיד נשמר
  const EQ = /\b(stock|capital|retained|earnings|deficit|comprehensive|treasury|non-?controlling|noncontrolling|equity|partners|members|redeemable|mezzanine)\b/i;
  const seen = new Set(), liab = [];
  for (const r of f.rows || []) {
    const key = r.label + '|' + JSON.stringify(r.vals); if (seen.has(key)) continue; seen.add(key);
    if (/liabilit|\bdebt\b|borrowings|long-term obligations/i.test(r.sec || '') && !EQ.test(r.label) && !/^total liabilities\b/i.test(r.label)) liab.push(r);
  }
  if (liab.length < 2) return null;
  const clean = l => l.replace(/\((see )?notes? [\d, and]+\)/ig, '');
  const leaseOnly = l => /lease/i.test(l) && !/\b(debt|borrowings?|notes|bonds|loans?)\b/i.test(l);
  const debt = liab.filter(r => DEBT.test(clean(r.label)) && (!NOT.test(r.label) || /\bpromissory notes?\b/i.test(r.label)) && !leaseOnly(r.label) && !/^total (current|non-?current|long-term)? ?liabilit/i.test(r.label));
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
    // שורת חוב בלי ערך לתאריך הזה: אין מסקנה לתאריך (לא אפס)
    if (use.length && use.every(r => typeof r.vals[i] !== 'number')) continue;
    const v = use.reduce((a, r) => a + (typeof r.vals[i] === 'number' ? r.vals[i] : 0), 0);
    // אפס רק כשהמאזן נקרא שלם: סכום שורות ההתחייבויות שווה (עד 3%) לסך ההתחייבויות שבמאזן. אחרת אין מסקנה
    if (!use.length) {
      const tot = (f.rows || []).find(r => /^total liabilities$/i.test(r.label.trim()) && typeof r.vals[i] === 'number');
      const sum = liab.filter(r => !/^total\b/i.test(r.label)).reduce((a, r) => a + (typeof r.vals[i] === 'number' ? r.vals[i] : 0), 0);
      // בלי שורת ״סך ההתחייבויות״: משווים לנכסים פחות ההון באותו תאריך, מהדוחות במאגר (עד 5%, בגלל זכויות מיעוט)
      const y = (ED[f._t] || []).find(y => Math.abs(Date.parse(y.end) - Date.parse(d)) <= 10 * 864e5);
      const alt = y && y.assets > 0 && typeof y.eq === 'number' ? y.assets - y.eq : null;
      const okTot = tot && tot.vals[i] > 0 && Math.abs(sum - tot.vals[i]) <= 0.03 * tot.vals[i];
      const okAlt = !tot && alt > 0 && Math.abs(sum - alt) <= 0.05 * alt;
      if (!okTot && !okAlt) continue;
    }
    out.push({ end: d, debt: Math.round(v * 10) / 10, rows: use.map(r => r.label).slice(0, 6), acc: f.acc });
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
    for (const y of c.years || []) { const k = Object.keys(bs).find(e => Math.abs(Date.parse(e) - Date.parse(y.end)) <= 10 * 864e5); if (k && y.bsDebt !== bs[k].debt) { y.bsDebt = bs[k].debt; ch = true; } else if (!k && 'bsDebt' in y) { delete y.bsDebt; ch = true; } }
    if (ch) { fs.writeFileSync(p, JSON.stringify(c)); n++; }
  }
  console.log('applied to', n, 'files');
}
