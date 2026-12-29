// סכומים חד־פעמיים גדולים שהדוח עצמו נותן להם שם, לבדיקת החוב. הכלל נכתב מראש: data/rule-one-off-v1.md
// מחזיר לתקופה אחת רשימה של [סוג, הסכום מעל הרגיל (לפני מס, חיובי: הוריד את הרווח), התיקון לרווח של בעלי המניות הרגילות], במיליונים
export const LARGE = 0.1, TAX = 0.21;
const G = {
  rd: ['ResearchAndDevelopmentAssetAcquiredOtherThanThroughBusinessCombinationWrittenOff', 'ResearchAndDevelopmentInProcess'],
  gw: ['GoodwillImpairmentLoss'],
  part: ['ImpairmentOfIntangibleAssetsExcludingGoodwill', 'ImpairmentOfIntangibleAssetsIndefinitelivedExcludingGoodwill', 'ImpairmentOfIntangibleAssetsFinitelived', 'ImpairmentOfLongLivedAssetsHeldForUse', 'ImpairmentOfLongLivedAssetsToBeDisposedOf', 'ImpairmentOfOilAndGasProperties', 'ImpairmentOfRealEstate', 'TangibleAssetImpairmentCharges'],
  all: ['AssetImpairmentCharges', 'GoodwillAndIntangibleAssetImpairment'], // כולל לפעמים את המוניטין, ולכן הוא יורד מהם
  sale: ['GainLossOnSaleOfBusiness', 'DeconsolidationGainOrLossAmount', 'DisposalGroupNotDiscontinuedOperationGainLossOnDisposal', 'EquityMethodInvestmentRealizedGainLossOnDisposal',
    'GainLossOnDispositionOfAssets1', 'GainLossOnDispositionOfAssets', 'GainLossOnSaleOfOtherAssets', 'GainLossOnSaleOfPropertyPlantEquipment', 'GainLossOnSaleOfProperties'], // רווח ממכירת נכסים: נוסף אחרי שפיליפס 66 דיווחה כך על מכירת עסק (ראו תיקון בקובץ הכלל)
  end: ['GainLossOnContractTermination'],
  disc: ['IncomeLossFromDiscontinuedOperationsNetOfTaxAttributableToReportingEntity', 'IncomeLossFromDiscontinuedOperationsNetOfTax']
};
const D = 864e5, days = (a, b) => (Date.parse(b) - Date.parse(a)) / D, has = x => typeof x === 'number' && isFinite(x);
// סעיפי מכירה שסותרים זה את זה בסימן: לא ידוע אם היה רווח או הפסד (מרתון פטרוליום 2025 תייגה רווח במינוס), ולכן הסכום לא נספר
const oneSide = v => { const x = v.filter(a => has(a) && a !== 0); return x.some(a => a > 0) && x.some(a => a < 0) ? [] : x; };
const far = v => v.filter(has).reduce((a, x) => Math.abs(x) > Math.abs(a) ? x : a, 0);
// val(tag): הערך של התקופה או null
function kinds(val) {
  const pos = n => { const v = val(n); return has(v) && v > 0 ? v : 0; }, mx = l => Math.max(0, ...l.map(pos)), gw = mx(G.gw);
  return { rd: mx(G.rd), gw, as: Math.max(mx(G.part), mx(G.all) - gw), sale: -far(oneSide(G.sale.map(val))), end: -far(G.end.map(val)), disc: -(G.disc.map(val).find(has) ?? 0) };
}
const med = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
// p: { ni: הרווח של הרגילות, all: הרווח של כל הקבוצה, assets }, base: הסוגים בשלוש השנים שלפני הדוח השנתי האחרון
export function pick(k, base, p) {
  if (!has(p.ni) || p.ni === 0) return null;
  const x = {}; for (const n of ['rd', 'gw', 'as', 'sale', 'end']) { const u = base.length ? med(base.map(b => b[n])) : 0, v = k[n] - (Math.sign(u) === Math.sign(k[n]) ? u : 0); x[n] = Math.sign(v) === Math.sign(k[n]) ? v : 0; } x.disc = k.disc;
  const part = has(p.all) && p.all > 0 && p.ni > 0 && p.ni < 0.9 * p.all ? p.ni / p.all : 1;
  const o = [['rd', x.rd, x.rd * (1 - TAX)], ['imp', x.gw + x.as, x.gw + x.as * (1 - TAX)], ['sale', x.sale, x.sale * (1 - TAX)], ['end', x.end, x.end * (1 - TAX)], ['disc', x.disc, x.disc]].map(([n, a, e]) => [n, a, n === 'disc' ? e : e * part]);
  // כשבעלי המיעוט הפסידו באותה תקופה, הם נשאו בחלק מההוצאה (רוקוול 2023: ירידת ערך בחברה בת משותפת), וההפסד שלהם יורד ממנה
  const lost = has(p.all) ? p.ni - p.all : 0, cost = o.slice(0, 4).reduce((s, z) => s + Math.max(0, z[2]), 0);
  if (lost > 0 && cost > 0) for (const z of o.slice(0, 4)) if (z[2] > 0) z[2] *= Math.max(0, 1 - lost / cost);
  const d = o[4]; for (const i of [1, 2]) if (d[2] && Math.sign(d[2]) === Math.sign(o[i][2])) { if (Math.abs(o[i][2]) > Math.abs(d[2])) d[1] = d[2] = 0; else o[i][1] = o[i][2] = 0; }
  const r = o.filter(([, a, e]) => Math.abs(e) >= LARGE * Math.abs(p.ni) && !(p.assets > 0 && Math.abs(a) > p.assets)).map(([n, a, e]) => [n, Math.round(a * 10) / 10, Math.round(e * 10) / 10]);
  return r.length ? r : null;
}
// סכום שהדוח מתאר במילים ואין לו סעיף מתויג, אחרי שנקרא בדוח עצמו: [סוף השנה, סוג, סכום, תיקון לרווח]
const READ = {
  // דוח 2025: רווח של כ־0.8 מיליארד מסיום ההסכם עם רזידאו, 1.22 דולר למניה אחרי מס
  HON: ['2025-12-31', 'end', -800, -781]
};
// c: הקובץ של החברה אחרי compact. מוסיף oo לכל שנה (השנים הקודמות: לשיא הרווח בבדיקה ״העסק לא נשחק״) ולארבעת הרבעונים
export function addOneOff(c, facts) {
  const g = facts['us-gaap'] || {}, L = c.years[c.years.length - 1]; if (!L) return c;
  const rows = n => ((g[n] || { units: {} }).units.USD || []).filter(u => u.start && /^10-[KQ]/.test(u.form || '')), last = a => a.length ? a.reduce((x, y) => y.filed > x.filed ? y : x).val / 1e6 : null;
  const full = (n, e) => last(rows(n).filter(u => Math.abs(days(u.end, e)) <= 10 && days(u.start, u.end) >= 330 && days(u.start, u.end) <= 400));
  const K = c.years.map(y => kinds(n => full(n, y.end))), base = K.slice(-4, -1), own = y => has(y.niA) ? y.niA : y.ni, grp = y => has(y.niF) ? y.niF : y.ni;
  const set = (o, r) => { if (r) o.oo = r; else delete o.oo; };
  c.years.forEach((y, i) => set(y, pick(K[i], K.slice(Math.max(0, i - 3), i), { ni: own(y), all: grp(y), assets: y.assets })));
  { const x = READ[c.t]; if (x && x[0] === L.end) L.oo = [...(L.oo || []), x.slice(1)]; }
  const q = c.q; if (!q || !has(q.ni)) return c;
  const len = days(L.end, q.end), cum = (n, e) => last(rows(n).filter(u => Math.abs(days(u.end, e)) <= 12 && Math.abs(days(u.start, u.end) - len) <= 12)), prev = new Date(Date.parse(q.end) - 365 * D).toISOString().slice(0, 10);
  // חלק שלא דווח לא מנוחש: בלי התקופה המקבילה אשתקד השנה המלאה לא נכנסת, כי לא ידוע אם הסכום היה בחלק שיצא מהחישוב
  const ttm = n => { const y = cum(n, q.end), p = cum(n, prev), f = full(n, L.end); if (y == null && (f == null || p == null)) return null; return (y || 0) + (f != null && p != null ? f - p : 0); };
  set(q, pick(kinds(ttm), base, { ni: own(q), all: grp(q), assets: q.assets || L.assets }));
  return c;
}
