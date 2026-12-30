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
const far = v => v.filter(has).reduce((a, x) => Math.abs(x) > Math.abs(a) ? x : a, 0);
// סעיפי מכירה שסותרים זה את זה בסימן: לא ידוע אם היה רווח או הפסד (מרתון פטרוליום 2025 תייגה רווח במינוס), ולכן הסכום לא נספר.
// סכום הפוך של פחות מעשירית הוא אירוע אחר, קטן, ולא סתירה (האניוול 2026: רווח של 6,629 לצד הפסד של 140)
const oneSide = v => { const x = v.filter(a => has(a) && a !== 0), m = far(x); return x.some(a => a * m < 0 && Math.abs(a) >= LARGE * Math.abs(m)) ? [] : x.filter(a => a * m > 0); };
// תקופה שסווגה מחדש אחרי הדוח השנתי, למשל אחרי שחלק מהחברה הופרד. לפי איזה סיווג השנה המלאה (y): 'old' כמו שהתקופה דווחה עד הדוח השנתי (b0), או 'new' כמו שדווחה אחריו (b).
// הסיווג הנכון הוא זה שהרבעון האחרון של השנה יוצא לפיו קרוב לקצב של שאר השנה. null: אין פער של יותר מ־10%. part: החלק של התקופה בשנה
export function yearBasis(y, b0, b, part) {
  if (!has(y) || !has(b0) || !has(b) || b0 === 0 || Math.abs(b - b0) <= 0.1 * Math.abs(b0)) return null;
  const off = p => { const x = (y - p) / (1 - part) / (p / part); return x > 0 && isFinite(x) ? Math.abs(Math.log(x)) : 99; };
  return off(b0) < off(b) ? 'old' : 'new';
}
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
// סכום שהדוח מתאר במילים ואין לו סעיף מתויג, או שהמס עליו ידוע, אחרי שנקרא בדוח עצמו: [סוף השנה, סוג, סכום, תיקון לרווח]. מחליף את אותו סוג אם נמצא
const READ = {
  // דוח 2025: רווח של כ־0.8 מיליארד מסיום ההסכם עם רזידאו, 1.22 דולר למניה אחרי מס
  HON: ['2025-12-31', 'end', -800, -781],
  // דוח 2025, ביאור 29: ההיפרדות מאטמוס ב־2024 הייתה פטורה ממס, ולכן כל הרווח יורד
  CMI: ['2024-12-31', 'sale', -1333, -1333]
};
// c: הקובץ של החברה אחרי compact. מוסיף oo לכל שנה (השנים הקודמות: לשיא הרווח בבדיקה ״העסק לא נשחק״) ולארבעת הרבעונים
export function addOneOff(c, facts) {
  const g = facts['us-gaap'] || {}, L = c.years[c.years.length - 1]; if (!L) return c;
  const rows = n => ((g[n] || { units: {} }).units.USD || []).filter(u => u.start && /^10-[KQ]/.test(u.form || '')), late = a => a.length ? a.reduce((x, y) => y.filed > x.filed ? y : x) : null, last = a => a.length ? late(a).val / 1e6 : null;
  const fulls = (n, e) => rows(n).filter(u => Math.abs(days(u.end, e)) <= 10 && days(u.start, u.end) >= 330 && days(u.start, u.end) <= 400), full = (n, e) => last(fulls(n, e));
  // אותו סכום מכירה בשתי שנים סמוכות הוא סכום של העסקה ולא של השנה (פידליטי נשיונל: 1,900 ב־2023 וב־2024)
  const one = (n, i) => { const v = full(n, c.years[i].end); return v && G.sale.includes(n) && [i - 1, i + 1].some(j => c.years[j] && full(n, c.years[j].end) === v) ? null : v; };
  const K = c.years.map((y, i) => kinds(n => one(n, i))), base = K.slice(-4, -1), own = y => has(y.niA) ? y.niA : y.ni, grp = y => has(y.niF) ? y.niF : y.ni;
  const set = (o, r) => { if (r) o.oo = r; else delete o.oo; };
  c.years.forEach((y, i) => set(y, pick(K[i], K.slice(Math.max(0, i - 3), i), { ni: own(y), all: grp(y), assets: y.assets })));
  { const x = READ[c.t], y = x && c.years.find(y => y.end === x[0]); if (y) y.oo = [...(y.oo || []).filter(z => z[0] !== x[1]), x.slice(1)]; }
  const q = c.q; if (!q || !has(q.ni)) return c;
  const len = days(L.end, q.end), cums = (n, e) => rows(n).filter(u => Math.abs(days(u.end, e)) <= 12 && Math.abs(days(u.start, u.end) - len) <= 12), prev = new Date(Date.parse(q.end) - 365 * D).toISOString().slice(0, 10);
  // חלק שלא דווח לא מנוחש: בלי התקופה המקבילה אשתקד השנה המלאה לא נכנסת, כי לא ידוע אם הסכום היה בחלק שיצא מהחישוב
  // התקופה המקבילה אשתקד יורדת מהשנה המלאה, ולכן שתיהן לפי אותו סיווג: כפי שדווחה עד הדוח השנתי, אלא אם ההכנסות מראות שהשנה כבר לפי הסיווג החדש (דופונט, אוקסידנטל).
  // בפעילות שהופסקה, כשיש רק מספר מאוחר יותר והוא לא יכול להיות חלק מהשנה, עוד חלק סווג מחדש אחרי הדוח השנתי (האניוול 2026: 3,238 בתשעה חודשים מול 268 בשנה כולה),
  // והרבעון שלפני תחילת השנה לא נספר
  const parts = n => { const F = late(fulls(n, L.end)), P = cums(n, prev), S = F ? P.filter(u => u.filed <= F.filed) : []; return { F, f: F ? F.val / 1e6 : null, old: last(S), now: last(P) }; };
  const isNew = ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'OperatingIncomeLoss'].map(n => { const x = parts(n); return yearBasis(x.f, x.old, x.now, len / 365); }).find(Boolean) === 'new';
  const ttm = n => {
    const y = last(cums(n, q.end)), { f, old, now } = parts(n); let p = old != null && !isNew ? old : now;
    if (G.disc.includes(n) && f != null && p != null && old == null && p !== 0 && (p * f <= 0 || Math.abs(p) > 1.1 * Math.abs(f))) p = f;
    if (y == null && (f == null || p == null)) return null; return (y || 0) + (f != null && p != null ? f - p : 0);
  };
  set(q, pick(kinds(ttm), base, { ni: own(q), all: grp(q), assets: q.assets || L.assets }));
  return c;
}
