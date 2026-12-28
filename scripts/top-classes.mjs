// מספר המניות של חברות שהנתונים המרוכזים של הרשות לא מספיקים להן: כמה סוגי מניות (ויזה, ברקשייר), בעל שליטה שמחזיק כמעט הכול
// (סאות׳רן קופר), תעודה שמייצגת כמה מניות, או טעות בשווי הציבורי שהחברה דיווחה. קוראים את הדוח האחרון של החברה עצמה.
// שתי ראיות נפרדות צריכות להסכים עד 20%:
//   1. מספרי המניות מעמוד השער, לפי סוג. כל סוג נספר במונחי המניה הנסחרת, לפי היחס בין הרווח למניה של שניהם (מניית ברקשייר A שווה 1,500 B)
//   2. הרווח של בעלי המניות הרגילות חלקי הרווח למניה, או הממוצע המשוקלל של מספר המניות כשאין רווח למניה
// סוג בלי זכות לרווח (כמו מניות הצבעה בלבד) לא נספר, כי גם הרווח שבדוח לא כולל את החלק שלו.
// data/top/classes.json: { T: { n: מיליוני מניות במונחי המניה הנסחרת, n2, d: יום הספירה, f: [יום, שווי ציבורי במיליונים], form, at, acc, upd } או { why, upd } }
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const near = (a, b, e) => a > 0 && b > 0 && Math.abs(Math.log(a / b)) < e, days = f => f.s ? (Date.parse(f.e) - Date.parse(f.s)) / 864e5 : 0;
// הנתונים המתויגים שבדוח: { k: שם, m: סוג המניה או '', s, e, v }. עובדות עם חלוקה אחרת (מגזר, שותף, רכישה) לא נקראות
export function facts(x) {
  const C = {}, o = [];
  for (const m of x.matchAll(/<(?:xbrli:)?context[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:xbrli:)?context>/g)) { const b = m[2], d = [...b.matchAll(/dimension="([^"]+)"[^>]*>\s*(?:<[^>]+>\s*)?([^<\s]+)/g)]; C[m[1]] = { ok: d.length === 0 || (d.length === 1 && /StatementClassOfStockAxis$/.test(d[0][1])), m: d.length ? d[0][2].replace(/^.*:/, '') : '', s: (b.match(/startDate>\s*([\d-]+)/) || [])[1] || '', e: (b.match(/(?:endDate|instant)>\s*([\d-]+)/) || [])[1] || '' }; }
  for (const m of x.matchAll(/<(?:dei|us-gaap):(EntityCommonStockSharesOutstanding|EntityPublicFloat|TradingSymbol|Security12bTitle|EarningsPerShareBasic|EarningsPerShareBasicAndDiluted|NetIncomeLossPerOutstandingLimitedPartnershipUnitBasicNetOfTax|NetIncomeLossNetOfTaxPerOutstandingLimitedPartnershipUnitBasic|NetIncomeLoss|NetIncomeLossAvailableToCommonStockholdersBasic|WeightedAverageNumberOfSharesOutstandingBasic|WeightedAverageNumberOfShareOutstandingBasicAndDiluted)\s[^>]*?contextRef="([^"]+)"[^>]*>([^<]*)</g)) { const c = C[m[2]]; if (c && c.ok && m[3].trim()) o.push({ k: m[1], m: c.m, s: c.s, e: c.e, v: /Symbol|Title/.test(m[1]) ? m[3].trim() : Number(m[3]) }); }
  return o;
}
// CommonClassAMember ו־EquivalentClassAMember הם אותו סוג
export const cls = m => (m.match(/Class([A-Z]\d?)(?![a-z])/) || [, m])[1];
const NIC = 'NetIncomeLossAvailableToCommonStockholdersBasic', isEps = k => /PerShare|PerOutstanding/.test(k), isW = k => /^WeightedAverage/.test(k);
// docs: [הדוח האחרון, הדוח השנתי האחרון], כל אחד רשימת עובדות
export function countShares(t, docs) {
  const F = docs[0], cov = F.filter(f => f.k === 'EntityCommonStockSharesOutstanding' && f.v > 0 && !/Preferred/.test(f.m)); if (!cov.length) return { why: 'no share count on the cover page' };
  const d = cov.map(f => f.e).sort().pop(), P = {}; for (const f of cov) if (f.e === d) P[cls(f.m)] = f.v;
  const T = s => s.toUpperCase().replace(/[^A-Z0-9]/g, ''), sym = F.find(f => f.k === 'TradingSymbol' && T(f.v) === T(t)), ks = Object.keys(P);
  const tr = sym && P[cls(sym.m)] ? cls(sym.m) : P.A ? 'A' : ks.find(k => !/^[B-Z]\d?$/.test(k)) ?? ks[0];
  // תעודת פיקדון אמריקאית: המחיר הוא של תעודה, והספירה היא של מניות
  const ti = F.filter(f => f.k === 'Security12bTitle' && /depositary/i.test(f.v) && /ordinary|common/i.test(f.v)).map(f => f.v)[0]; let q = 1;
  if (ti) { const m = ti.match(/represent\w*\s+(?:the right to receive\s+)?(\d+|[a-z]+)\s*(?:\(\d+\)\s*)?(?:class [a-z]\s+)?(?:ordinary|common)/i); q = m ? Number(m[1]) || ONES.indexOf(m[1].toLowerCase()) : 0; if (!(q >= 1)) return { why: 'depositary share with an unknown ratio' }; }
  for (const D of docs) {
    // התקופה הארוכה ביותר שנגמרת בסוף הדוח
    const E = D.filter(f => isEps(f.k) || isW(f.k)), end = E.map(f => f.e).sort().pop(), L = Math.max(0, ...E.filter(f => f.e === end).map(days)), now = D.filter(f => f.e === end && Math.abs(days(f) - L) < 6), get = (k, m) => (now.find(f => (typeof k === 'string' ? f.k === k : k(f.k)) && cls(f.m) === m && f.v !== 0) || {}).v;
    const eT = get(isEps, tr) ?? get(isEps, ''), ni = get(NIC, '') ?? get('NetIncomeLoss', ''), wAll = get(isW, ''), wSum = now.filter(f => isW(f.k) && f.m).reduce((a, f) => a + f.v, 0);
    const n2 = eT && Math.abs(eT) >= 0.1 && ni && ni / eT > 0 ? ni / eT : !eT ? wAll || wSum : 0; if (!(n2 > 0)) continue;
    const byE = ks.filter(k => get(isEps, k) != null), byW = ks.filter(k => get(isW, k) != null), sum = (a, w) => a.reduce((x, k) => x + P[k] * w(k), 0);
    // לפי הסדר: סוגים שיש להם רווח למניה, סוגים שנספרים בממוצע המשוקלל, ואם הדוח לא מפרט: הסוג הנסחר לבדו או כל הסוגים, מי שקרוב יותר
    const opt = ks.length === 1 ? [P[tr]] : byE.includes(tr) ? [sum(byE, k => k === tr ? 1 : Math.max(0, get(isEps, k) / get(isEps, tr)))] : byW.length > 1 && byW.includes(tr) ? [sum(byW, () => 1)] : [P[tr], sum(ks, () => 1)];
    const n = opt.sort((a, b) => Math.abs(Math.log(a / n2)) - Math.abs(Math.log(b / n2)))[0];
    // שותפות שהשותף הכללי מקבל חלק מהרווח (צ׳נייר פרטנרס): הרווח כולו חלקי הרווח ליחידה. שווי השוק שיוצא מתאר את כל הרווח, ולכן המחיר והרווח מדברים על אותו דבר
    if (ks.length === 1 && n2 > n && n2 < 1.5 * n && now.some(f => /LimitedPartnershipUnit/.test(f.k))) return { n: Math.round(n2 / 1e4) / 100, n2: Math.round(n2 / 1e4) / 100, units: Math.round(n / 1e4) / 100, d, gp: 1 };
    return near(n, n2, Math.log(1.2)) ? { n: Math.round(n / q / 1e4) / 100, n2: Math.round(n2 / q / 1e4) / 100, d, ...(q > 1 ? { ads: q } : {}) } : { why: 'share count and earnings per share do not agree', n: Math.round(n / 1e4) / 100, n2: Math.round(n2 / 1e4) / 100 };
  }
  return { why: 'no earnings per share to compare with' };
}
// need: [[טיקר, CIK]]. תשובה נבדקת שוב אחרי שישה ימים. בקשה שנכשלה: התשובה הקודמת נשארת
export async function classes(need, get, DB = {}, today) {
  for (const [t, cik] of need) {
    if (DB[t] && DB[t].upd && Date.parse(today) - Date.parse(DB[t].upd) < 6 * 864e5) continue;
    const s = await get(`https://data.sec.gov/submissions/CIK${String(cik).padStart(10, '0')}.json`); if (!s) continue; const R = JSON.parse(s).filings.recent, iQ = R.form.findIndex(f => /^10-Q$/.test(f)), iK = R.form.findIndex(f => /^10-K$/.test(f)), ids = [...new Set([iQ, iK].filter(i => i >= 0).sort((a, b) => a - b))], docs = []; let ok = ids.length > 0;
    for (const i of ids) { const base = `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${R.accessionNumber[i].replace(/-/g, '')}/`, ix = await get(base + 'index.json'), nm = ix && JSON.parse(ix).directory.item.map(x => x.name).find(x => /_htm\.xml$/i.test(x)), x = nm && await get(base + nm); if (!x) { ok = false; break; } docs.push(facts(x)); }
    if (!ok) { if (!ids.length) DB[t] = { why: 'no annual or quarterly report', upd: today }; continue; }
    const v = countShares(t, docs), fl = docs.flat().filter(f => f.k === 'EntityPublicFloat' && f.v > 0).sort((a, b) => a.e < b.e ? 1 : -1)[0];
    DB[t] = { ...v, ...(v.n && fl ? { f: [fl.e, fl.v / 1e6] } : {}), form: R.form[ids[0]], at: R.filingDate[ids[0]], acc: R.accessionNumber[ids[0]], upd: today };
  }
  return DB;
}
