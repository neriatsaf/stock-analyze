// בדיקה לאחור: מריצים גרסה פשוטה של כללי המנתח על נתונים שהיו ידועים בכל סוף שנה, ובודקים מה קרה למניות אחר כך.
// רץ ב־GitHub Actions. קורא את data/edgar ואת מחירי Tiingo מהמטמון הפרטי של הריצה (לא נשמרים במאגר), וכותב רק סיכומים ל־data/backtest.
import fs from 'node:fs';
import path from 'node:path';
import { splitAdjust } from './splits.mjs';

const OUT = process.env.BT_OUT || 'data/backtest';
// מכפיל רווח של מדד S&P 500 בסוף שנה (דמודרן, מדד חלקי רווח 12 החודשים)
const SP_PE = { 2012: 13.92, 2013: 17.2, 2014: 18.22, 2015: 19.22, 2016: 20.57, 2017: 21.4, 2018: 16.9, 2019: 19.9, 2020: 26.88, 2021: 23.09, 2022: 17.49, 2023: 21.55, 2024: 24.17, 2025: 25.21 };
// תשואת אג״ח ארה״ב ל־10 שנים בסוף שנה, בקירוב
const RF = { 2015: 2.27, 2016: 2.45, 2017: 2.4, 2018: 2.69, 2019: 1.92, 2020: 0.93, 2021: 1.52, 2022: 3.88, 2023: 3.88, 2024: 4.58 };
const YEARS = (process.env.BT_YEARS || '2015,2016,2017,2018,2019,2020,2021,2022,2023,2024').split(',').map(Number);
// פרמיה לבדיקה (בנקודות אחוז). הראשונה היא ברירת המחדל של האתר (5), ושאר הפרמיות לפי רמת הסיכון באתר
const ERP = (process.env.BT_ERP || '5,4,8').split(',').map(Number);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const has = x => typeof x === 'number' && isFinite(x), pos = x => has(x) && x > 0;
const median = a => { const s = a.filter(has).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// מחירים חודשיים: סגירה מותאמת בסוף כל חודש, מהמטמון ש־prices.mjs מילא
const PXDIR = process.env.BT_PRICES || '.cache/prices';
async function monthly(t) {
  const f = path.join(PXDIR, t.replace(/[^A-Z0-9.]/g, '') + '.json');
  if (!fs.existsSync(f)) return null;
  const m = JSON.parse(fs.readFileSync(f, 'utf8'));
  return Object.keys(m).length ? m : null;
}
// מחיר של חודש מסוים בלבד, בלי מחיר חלופי מחודש אחר. החודש האחרון המלא הוא נובמבר 2026 (דצמבר עוד לא הסתיים)
const LAST = process.env.BT_LAST || '2026-11';
const px = (m, ym) => m && pos(m[ym]) ? m[ym] : null;
const endYM = (y, n) => `${y + n}-12` > LAST ? (y + n === Number(LAST.slice(0, 4)) ? LAST : null) : `${y + n}-12`;
const ret = (m, y, n) => { const e = endYM(y, n); if (!e) return null; const a = px(m, `${y}-12`), b = px(m, e); return pos(a) && pos(b) ? b / a - 1 : null; };

// השורות שהיו ידועות בסוף שנה Y: רק דוחות שכבר הוגשו. בנתונים כפי שהוגשו לראשונה (data/edgar-pit) לפי תאריך ההגשה,
// ונתון שהוגש לראשונה אחרי תאריך הבדיקה (fd) מושמט. בנתונים הרגילים לפי סוף השנה ועוד 90 יום
function rowsAt(c, Y) {
  const D = `${Y}-12-31`, cut = new Date(Date.UTC(Y, 11, 31) - 90 * 864e5).toISOString().slice(0, 10);
  return c.years.filter(y => y.filed ? y.filed <= D && y.end <= D : y.end <= cut).sort((a, b) => a.end < b.end ? -1 : 1)
    .map(y => { if (!y.fd) return y; const o = { ...y }; for (const [k, f] of Object.entries(y.fd)) if (f > D) delete o[k]; delete o.fd; return o; });
}
// סוג החברה כמו באתר: בנק או חברת ביטוח (לפי ההון העצמי), קרן נדל״ן, או רגילה. לפי קוד הענף של הרשות כשיש,
// ואחרת לפי היעדר נכסים שוטפים ורווח תפעולי
function methodOf(c, L) {
  const sic = Number(c.sic);
  // מ־30.12.2026 גם בנקי השקעות וברוקרים (6211), בלי מנהלי נכסים שרשומים באותו קוד. ראו data/rule-brokers-v1.md
  if (sic === 6211 && !['BLK', 'SEIC'].includes(c.t)) return 'bank';
  if (sic) return (sic >= 6020 && sic <= 6099) || (sic >= 6311 && sic <= 6399) || sic === 6162 || sic === 6163 ? 'bank' : sic === 6798 ? 'reit' : 'pe';
  return !has(L.curA) && !has(L.opInc) ? 'bank' : 'pe';
}
// שווי הציבור שהיה ידוע בסוף השנה: מדוח שהוגש עד אז, בלי ערכים רחוקים פי 50 מהחציון של החברה (טעות יחידות)
function floatAt(c, D, cut) {
  const all = (c.float || []).filter(f => f.v > 0), vs = all.map(f => f.v).sort((a, b) => a - b), med = vs[Math.floor(vs.length / 2)];
  return all.filter(f => f.v < med * 50 && f.v > med / 50 && (f.f ? f.f <= D : f.d <= cut) && f.d <= D);
}
// תאריך בעשרת הימים הראשונים של חודש מותאם למחיר של סוף החודש הקודם
const monthOf = d => Number(d.slice(8, 10)) <= 10 ? new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7) : d.slice(0, 7);
// חוב: הסעיף הכולל, אבל לא פחות מסכום החלקים (לפעמים הסעיף הכולל הוא רק חלק), ובלי לספור חוב קצר פעמיים
// חוב מתויג נמוך בהרבה מטבלת הפירעון: לא בבנק, והטבלה לא גדולה מכל ההתחייבויות (נכסים פחות הון)
// בנק לעניין החוב: לפי קוד הענף של הרשות (בנקים 6000 עד 6099 תמיד, אשראי ומשכנתאות 6100 עד 6199 וקרן נדל״ן רק כשהם מדווחים הכנסות ריבית נטו: אפירם וקוינבייס לא). חברות ביטוח נשארות כמו כל חברה, כמו קודם,
// כמו שהדף מזהה בנקים. תג של הכנסות ריבית לבד לא הופך חברה לבנק (מדטרוניק, ווטסקו, קייסיז, שוואב). בלי קוד ענף: לפי התג, כמו קודם
const bankSic = s => s >= 6000 && s <= 6099;
const finY = y => typeof y._sic === 'number' ? (bankSic(y._sic) || (((y._sic >= 6100 && y._sic <= 6199) || y._sic === 6798) && pos(y.nii))) : pos(y.nii);
const matPart = (y, d) => !finY(y) && pos(y.debtMat) && !(pos(y.assets) && has(y.eq) && y.debtMat > (y.assets - y.eq) * 1.02) && y.debtMat - d > 30 && d < 0.85 * y.debtMat;
function debtRaw(y) {
  // בלי סעיף חוב מתויג: החוב מטבלת המאזן בדוח (bsDebt), כמו באתר
  if (!debtTag(y) && has(y.bsDebt)) return y.bsDebt;
  const parts = (y.ltdNc || 0) + (y.ltdCur || 0), std = y.std || 0;
  let lt = Math.max(has(y.ltd) ? y.ltd : 0, parts);
  // הסעיף הכולל כבר כולל את החוב הקצר
  if (has(y.ltd) && y.ltd >= parts && std > 0 && parts > 0 && Math.abs(y.ltd - parts - std) <= (pos(y.ltdCur) ? Math.min(0.03 * y.ltd, 0.1 * std) : 0.03 * y.ltd)) return pos(y.debtTot) ? Math.max(y.ltd, y.debtTot) : y.ltd;
  // החוב השוטף והחוב הקצר הם אותו מספר בשני מושגים
  const dup = std > 0 && (((y.ltdCur || 0) > 0 && (Math.abs(std - y.ltdCur) <= 0.005 * Math.max(std, y.ltdCur) || (std >= y.ltdCur && std - y.ltdCur <= 0.03 * std))) || (pos(y.ltd) && Math.abs(std - y.ltd) <= 0.005 * y.ltd)); // גם חוב קצר ששווה לכל החוב לטווח ארוך: אותן אגרות חוב שנפרעות השנה (ניו יורק טיימס 2018)
  let d = lt + (dup ? 0 : std);
  if (!has(y.ltd) && (y.ltdCur || 0) > 0 && std > 0 && Math.abs(y.ltdCur - std) <= 0.03 * Math.max(y.ltdCur, std)) d = lt;
  // סך החוב כשהחברה מדווחת אותו כסכום אחד שכולל גם חוב קצר: לא פחות ממנו, ובלי להוסיף לו את החוב הקצר שוב
  if (pos(y.debtTot)) d = Math.max(d, y.debtTot); if (pos(y.bsDebt) && !finY(y) && y.bsDebt > d * 1.5 && ((pos(y.intExp) && y.intExp > 0.15 * d && y.intExp <= 0.15 * y.bsDebt) || (pos(y.debtEvI) && y.debtEvI > 2 * d && y.bsDebt >= 0.5 * y.debtEvI))) d = y.bsDebt;
  // חוב מתויג נמוך בהרבה מטבלת הפירעון בביאורים (קרן בלבד): כנראה רק חלק מהחוב (למשל רק החוב המובטח). פער קטן לא נחשב, כי בטבלה יש לפעמים חכירות או ניכיון
  // אז לוקחים את החוב מטבלת המאזן כשהוא מתאים לטבלת הפירעון, ואחרת החוב לא ידוע (בכלל של החוב הלא ידוע)
  // טבלה גדולה מכל ההתחייבויות היא טעות בנתונים, ולא נכנסת להשוואה
  if (pos(y.bsDebt) && matPart(y, d) && y.bsDebt >= 0.85 * y.debtMat) d = y.bsDebt;
  // לא יותר מכל ההתחייבויות (נכסים פחות הון): סכום גדול מהן אומר שחלק נספר פעמיים. כמו באתר
  if (pos(y.assets) && has(y.eq) && y.assets - y.eq > 0) { const liab = (y.assets - y.eq) * 1.02; if (d > liab) {
    const big = Math.max(has(y.ltd) ? y.ltd : 0, y.ltdNc || 0, pos(y.debtTot) ? y.debtTot : 0);
    const c = [lt, big + std, big, parts].filter(v => v > 0).sort((p, q) => q - p); d = c.find(v => v <= liab) ?? (c.length ? c[c.length - 1] : d); } }
  return d;
}
const hasDebt = y => has(y.ltd) || has(y.ltdNc) || has(y.ltdCur) || has(y.std) || has(y.debtTot);
// חוב לא ידוע: אין אף מושג חוב, אבל יש הוצאות ריבית
// ואותו דבר כשנמצא רק החלק השוטף, או כשהריבית גבוהה מ־15% מהחוב שנמצא (כנראה נמצא רק חלק ממנו). כמו באתר
// ורק החלק השוטף בלי שום הוצאת ריבית בדוח: גם כן לא ידוע, כי כנראה חסר החלק לטווח ארוך
const debtTag = y => has(y.ltd) || has(y.ltdNc) || has(y.std) || has(y.debtTot);
// כמו באתר: החוב המתויג מול שאר המקורות באותו דוח
// בדיקה של החוב המתויג מול שאר המקורות באותו דוח: טבלת המאזן כשההתחייבויות בה מסתכמות (bsOk), סך החוב המתויג, וטבלת הפירעון בביאורים.
// לכל מקור מחפשים את החוב המתויג או צירוף של אותם סעיפים שמתאים לו (חלק שוטף שנספר פעמיים, או חלק שנשאר בחוץ). שני מקורות שמסכימים הם התשובה.
// כמה זוגות מסכימים: המאזן גובר כשיש בו שורת חוב שוטף (הוא שלם); בלי שורה כזו החלק השוטף כנראה בתוך שורה אחרת במאזן, ולוקחים את הגבוה.
// מאזן מסתכם וגבוה מכל צירוף: בתגים חסר חלק, ולוקחים את המאזן. נמוך מכל צירוף ושום מקור לא תומך בתגים: החוב לא ידוע
const dNear = (a, b, t) => Math.abs(a - b) <= t * Math.max(Math.abs(a), Math.abs(b));
const debtSup = y => {
  const s = [];
  if (pos(y.bsDebt) && y.bsOk) s.push(['bs', y.bsDebt]);
  if (pos(y.debtTot)) s.push(['tot', y.debtTot]);
  if (pos(y.debtMat) && !(pos(y.assets) && has(y.eq) && y.debtMat > (y.assets - y.eq) * 1.02)) s.push(['mat', y.debtMat]);
  return s;
};
// withT: סך החוב המתויג עצמו כצירוף (לא כשבודקים מול סך החוב, כי הוא לא מאשר את עצמו)
const debtCands = (y, withT = true) => {
  // ערך שלילי בתג נחשב חסר
  const nn = v => pos(v) ? v : 0, L = nn(y.ltd), N = nn(y.ltdNc), C = nn(y.ltdCur), S = nn(y.std), P = nn(y.ltdPart), M = nn(y.curM), T = nn(y.debtTot);
  const out = new Set();
  for (const base of [L, N]) { if (!(base > 0)) continue; for (const add of [0, C, S, C + S, P, C + P, M, withT ? T : 0]) out.add(Math.round((base + add) * 10) / 10); }
  if (C > 0 && S > 0) out.add(C + S);
  if (T > 0 && withT) out.add(T);
  return [...out].filter(v => v > 0);
};
function debtPick(y, d0) {
  if (finY(y) || !debtTag(y)) return { d: d0 };
  // מאזן שלם שהחוב בו פחות מחצי מהחוב המתויג, ובלי הוצאות ריבית בדוח: התגים הם בעיקר חכירות, והחוב הוא מה שבמאזן (ווטסקו: מסגרת אשראי או אפס)
  if (y.bsOk && has(y.bsDebt) && y.bsDebt >= 0 && !has(y.intExp) && y.bsDebt < 0.5 * d0) return { d: y.bsDebt, sup: true, how: 'bs' };
  const sup = debtSup(y);
  if (!sup.length) return { d: d0 };
  const bs = sup.find(s => s[0] === 'bs');
  const pairs = [];
  for (const [k, v] of sup) {
    // הצירוף הקרוב ביותר למקור, והחוב המתויג עצמו כשאין צירוף קרוב ממנו
    // סך החוב המתויג לא מאשר את עצמו כצירוף
    // בלי מאזן, הורדה לפי סך החוב או טבלת הפירעון רק כשמה שיורד הוא החלק השוטף או הפירעון של השנה הקרובה (אותו סעיף פעמיים).
    // מקור קטן יותר לא מוכיח שחוב קצר נספר פעמיים: סך החוב המתויג או הטבלה לא כוללים לפעמים חוב קצר או מסגרות אשראי (פינקל וסט, בי־ג׳יי)
    // בטבלת הפירעון רק הפירעון של השנה הקרובה מוכיח כפילות, כי לפעמים היא מכסה רק את החלק שאינו שוטף (אמטק)
    // (והצירוף שמוריד צריך להתאים למקור: עד 1.5% כשמה שיורד הוא הפירעון של השנה הקרובה, ורק כשהחלק השוטף נוסף בנפרד לחוב, ועד אחוז בסך החוב המתויג)
    const okRed = x => !!bs || !(x < d0) || dNear(x, d0, 0.01) || (dNear(x, v, 0.015) && pos(y.curM) && dNear(d0 - x, y.curM, 0.02) && !(pos(y.ltd) && y.ltd >= ((y.ltdNc > 0 ? y.ltdNc : 0) + (y.ltdCur > 0 ? y.ltdCur : 0)) * 0.995)) || (dNear(x, v, 0.01) && k === 'tot' && pos(y.ltdCur) && dNear(d0 - x, y.ltdCur, 0.02) && !dNear(v, has(y.ltd) ? y.ltd : 0, 0.005) && !dNear(v, y.ltdNc || 0, 0.005))
      // טבלת הפירעון שווה בדיוק לחוב לטווח ארוך המתויג, והחלקים (שאינו שוטף ושוטף) כוללים חכירות לפי המאזן: החוב בלי החכירות (קייסיז)
      // סך החוב המתויג שווה בדיוק לחלק שאינו שוטף ועוד החלק השוטף, והחלק השוטף פחות החוב הקצר הוא הפירעון של השנה הקרובה: החוב הקצר כבר בתוך החלק השוטף (IFF 2021)
      || (k === 'tot' && dNear(x, v, 0.002) && pos(y.ltdNc) && pos(y.ltdCur) && pos(y.std) && pos(y.curM) && y.std < y.ltdCur && dNear(v, y.ltdNc + y.ltdCur, 0.002) && dNear(y.ltdCur - y.std, y.curM, 0.03) && dNear(d0 - x, y.std, 0.02))
      || (k === 'mat' && !!y.bsLease && pos(y.ltd) && dNear(x, y.ltd, 0.002) && dNear(x, v, 0.002));
    // הצירוף הקרוב ביותר מבין המותרים
    let c = debtCands(y, k !== 'tot').filter(x => dNear(x, v, k === 'bs' ? 0.015 : 0.02) && okRed(x)).sort((p, q) => Math.abs(p - v) - Math.abs(q - v))[0];
    // (סך חוב מתויג ששווה בדיוק לחוב לטווח ארוך הוא בעצם רק החוב לטווח ארוך, ולא מוכיח כפילות: קוואלקום ודובר 2018)
    // מאזן שהחוב השוטף בו קטן בהרבה מהחלק השוטף בתגים, ושווה לחוב לטווח ארוך בלבד: החלק השוטף כנראה בתוך שורה אחרת, ואז המאזן ועוד החלק השוטף מאשרים את החוב המתויג (אל־3 הריס)
    if (k === 'bs' && pos(y.ltdCur) && (y.bsCurAmt || 0) < 0.5 * y.ltdCur && dNear(v + y.ltdCur, d0, 0.01) && [y.ltdNc, y.ltd].some(z => pos(z) && dNear(z, v, 0.005))) c = d0;
    // מאזן בלי שום שורת חוב שוטף: החוב השוטף שבתגים (חלק שוטף וחוב קצר) נמצא בשורה אחרת, ואז המאזן ועוד הוא מאשרים את החוב המתויג (FIS 2023)
    // (רק כשאין סך חוב מתויג או טבלת פירעון שיכריעו: אצל אלפבית הטבלה מראה שהחוב הקצר בתגים לא שייך)
    if (k === 'bs' && sup.length === 1 && !(y.bsCurAmt > 0) && (y.ltdCur || 0) + (y.std || 0) > 0 && dNear(v + (y.ltdCur || 0) + (y.std || 0), d0, 0.01)) c = d0;
    if (dNear(d0, v, k === 'bs' ? 0.03 : 0.05) && (c === undefined || Math.abs(d0 - v) <= Math.abs(c - v) || dNear(c, d0, 0.01))) c = d0;
    if (c === undefined) continue;
    pairs.push({ k, d: c });
  }
  if (bs && sup.some(s => s[0] !== 'bs' && dNear(s[1], bs[1], 0.015))) pairs.push({ k: 'bs', d: bs[1] });
  if (pairs.length) {
    const b = pairs.find(p => p.k === 'bs');
    // המאזן גובר כשיש בו שורת חוב שוטף שמכסה את החלק השוטף שבתגים
    // (מאזן שכולל חכירות לא גובר, כי החוב באתר הוא בלי חכירות)
    let d = b && y.bsCur && !y.bsLease && (!pos(y.ltdCur) || (y.bsCurAmt || 0) >= 0.9 * y.ltdCur) ? bs[1] : Math.max(...pairs.map(p => p.d));
    // מאזן מסתכם, בלי חכירות, שגבוה מהזוג שנבחר: במאזן יש שורות חוב שהתגים וטבלת הפירעון לא מכסים (למשל מסגרת אשראי)
    if (bs && !b && !y.bsLease && bs[1] > d * 1.03) d = bs[1];
    return { d, sup: true, how: d === d0 ? undefined : 'pick' };
  }
  if (bs && bs[1] > d0 && !y.bsLease) return { d: bs[1], sup: true, how: 'bs' };
  if (bs && bs[1] < d0) return { d: d0, unk: true };
  return { d: d0 };
}
const debtOf = y => debtPick(y, debtRaw(y)).d;
// prev: השנה הקודמת. אחרי החזר חוב באמצע השנה, הריבית מושווית לחוב הממוצע של שתי השנים. כמו באתר
const debtBase = (y, prev) => { const d = debtOf(y); return prev && debtTag(prev) ? Math.max(d, (d + debtOf(prev)) / 2) : d; };
// סימן לחוב בלי סעיף חוב במאזן (גיוס או פירעון בתזרים, סכום נקוב בביאורים), או סכום נקוב גדול פי 2 מהחוב שנמצא. כמו באתר
const debtEv = y => (!debtTag(y) && (pos(y.debtEvF) || pos(y.debtEvI))) || (debtTag(y) && pos(y.debtEvI) && y.debtEvI > 2 * debtOf(y) && y.debtEvI - debtOf(y) > 50);
// בלי סעיף חוב מתויג, החוב ידוע רק מטבלת המאזן (bsDebt). אחרת הוא לא ידוע, ולא אפס, כמו באתר
const debtUnknown = (y, prev) => !debtTag(y) ? !(has(y.bsDebt) || (pos(y.ltdCur) && has(y.intExp) && y.intExp <= 0.15 * y.ltdCur)) : (debtEv(y) || (pos(y.intExp) && (!pos(y.rev) || y.intExp > 0.002 * y.rev) && y.intExp > 0.15 * debtBase(y, prev)) || (matPart(y, debtOf(y)) && !has(y.bsDebt)) || !!debtPick(y, debtRaw(y)).unk);
// גורמי הסיכון: השוואה רק כשהדוח של השנה הקודמת נקרא. אחרי דוח שלא נקרא, ההשוואה היא מול דוח ישן יותר, ולכן לא נספרת
function riskSimAt(fm, Y) { const a = fm && fm[Y]; if (!a || !has(a.riskSim)) return null; const ys = Object.keys(fm).map(Number).filter(y => y < Y).sort((p, q) => q - p), b = ys.length ? fm[ys[0]] : null; return b && b.riskLen > 2000 && ys[0] === Y - 1 ? a.riskSim : null; }
// המצב בסוף שנה Y. fm: מדידות מהדוחות לפי שנה (data/filings). tested: הבדיקות שרצו בפועל על השורה, כדי שבדיקה שלא רצה לא תיספר כעוברת
function evalAt(c, Y, prices, erp, fm) {
  const D = `${Y}-12-31`, cut = new Date(Date.UTC(Y, 11, 31) - 90 * 864e5).toISOString().slice(0, 10);
  const ys = rowsAt(c, Y);
  if (ys.length < (c.minY || 4)) return null; // minY: רק ברשימת המובילות, שמקבלת גם שלוש שנות דוחות
  const L = ys[ys.length - 1];
  if (!has(L.ni)) return null;
  // שווי שוק בסוף השנה: שווי הציבור האחרון שהוגש, כפול שינוי המחיר מאז. שווי שהקפיצה בו לא מוסברת במחיר (פי 3 ויותר) נחשב שגוי
  const fls = floatAt(c, D, cut), fl = fls[fls.length - 1], pv = fls[fls.length - 2];
  const pF = fl && px(prices, monthOf(fl.d)), pD = px(prices, `${Y}-12`);
  if (!fl || !pos(pF) || !pos(pD)) return null;
  const pP = pv && px(prices, monthOf(pv.d)); if (pv && pos(pP)) { const k = (fl.v / pv.v) / (pF / pP); if (k > 3 || k < 1 / 3) return null; }
  const mcap = fl.v * pD / pF;
  if (!(mcap > 300)) return null;
  const cashOf = y => (y.cash || 0) + (y.sti || 0);
  const method = methodOf(c, L);
  const r = { t: c.t, Y, mcap, method, sic: Number(c.sic) || null, fails: [], tested: [], notes: [], must: [], fin: method === 'bank' };
  const test = (ck, fail) => { r.tested.push(ck); if (fail) r.fails.push(ck); };
  // בדיקות, באותם ספים כמו באתר: חוב היא בדיקת חובה, כיסוי ריבית הערה בלבד, ובבנקים תשואה על ההון העצמי
  let py = 0; for (let i = ys.length - 1; i >= 0; i--) { if (pos(ys[i].ni)) py++; else break; }
  test('loss', !(L.ni > 0));
  if (L.ni > 0) test('pyears', py < 3);
  const net = debtOf(L) - cashOf(L);
  // חוב: לא בבנק ובקרן נדל״ן. חברה מפסידה עם חוב נכשלת כמו באתר (באתר חברת צמיחה נבדקת אחרת, ובבדיקה לאחור אין סוג חברה)
  if (method === 'pe' && !debtUnknown(L, ys[ys.length - 2])) { const n = has(L.lni) ? L.lni : L.ni /* lni: בלי סכומים חד־פעמיים, רק ברשימת המובילות */, f = n > 0 ? net > 4 * n : net > 0; test('lev', f); if (f) { r.must.push('lev'); if (!(n > 0)) r.levLoss = true; } }
  // השקעות הוניות שלא דווחו לא נחשבות אפס: בלעדיהן אין תזרים חופשי
  const f5 = ys.slice(-5).filter(y => has(y.ocf) && has(y.ni) && has(y.capex));
  const sn = f5.reduce((s, y) => s + y.ni, 0), sf = f5.reduce((s, y) => s + y.ocf - y.capex, 0);
  if (method === 'pe' && f5.length >= 3 && sn > 0) test('fcf', sf / sn < 0.5);
  // רווח שמגובה בתזרים מפעילות, שלוש השנים האחרונות
  const o3 = ys.slice(-3).filter(y => has(y.ocf) && has(y.ni)), on = o3.reduce((s, y) => s + y.ni, 0), oo = o3.reduce((s, y) => s + y.ocf, 0);
  if (method === 'pe' && o3.length >= 2 && on > 0) { r.ocfConv = oo / on; test('ocf', r.ocfConv < 0.8); }
  // מספר המניות, אחרי התאמה לפיצולים: גידול של יותר מ־2% בשנה נכשל
  const sa = splitAdjust(ys), A3 = sa[sa.length - 4], AL = sa[sa.length - 1];
  if (A3 && pos(A3.shA) && pos(AL.shA)) { r.dil = Math.pow(AL.shA / A3.shA, 1 / 3) - 1; test('shares', r.dil > 0.02); }
  const roic = median(ys.slice(-5).map(y => { if (debtUnknown(y, ys[ys.indexOf(y) - 1])) return null; const ic = (y.eq || 0) + debtOf(y) - cashOf(y); return has(y.opInc) && ic > 0 ? y.opInc * 0.79 / ic : null; }));
  if (method === 'pe' && has(roic)) test('roic', roic < 0.08);
  if (method === 'bank') { const roe = median(ys.slice(-5).map(y => pos(y.eq) && has(y.ni) ? y.ni / y.eq : null)); if (has(roe)) test('roe', roe < 0.08); }
  if (method === 'pe' && pos(L.intExp) && has(L.opInc) && L.opInc / L.intExp < 3) r.notes.push('icov');
  if (method === 'pe' && pos(L.curL) && has(L.curA)) test('liq', L.curA / L.curL < 0.9);
  // שינוי בפרק גורמי הסיכון בדוח השנתי שהוגש בשנה Y
  const rs = riskSimAt(fm, Y); if (has(rs)) { r.riskChg = 1 - rs; test('riskchg', r.riskChg > 0.012); }
  // שווי: רווח בעוד שנתיים לפי הצמיחה בעבר, כפול מכפיל משולב של המדד והחברה בעבר, מהוון בתשואה הנדרשת
  r.roic = roic; r.fcfConv = sn > 0 ? sf / sn : null;
  const n3 = ys.slice(-4); const g = pos(n3[0].ni) && pos(L.ni) ? clamp(Math.pow(L.ni / n3[0].ni, 1 / 3) - 1, -0.1, 0.25) : 0.03;
  const yrs = 2 + (Date.UTC(Y, 11, 31) - Date.parse(L.end)) / 864e5 / 365.25;
  const niT = L.ni * Math.pow(1 + g, yrs);
  const mkt = SP_PE[Y];
  const pts = fls.filter(f => SP_PE[Number(f.d.slice(0, 4))]).map(f => { const yr = ys.find(y => y.end >= f.d && (Date.parse(y.end) - Date.parse(f.d)) / 864e5 <= 366); return yr && pos(yr.ni) ? (f.v / yr.ni) / SP_PE[Number(f.d.slice(0, 4))] : null; }).filter(v => has(v) && v > 0.15 && v < 5);
  const rel = pts.length >= 2 ? clamp(median(pts), 0.4, 3) : null;
  const gf = clamp(Math.pow((1 + g) / 1.07, 3), 0.7, 1.4);
  const parts = [[mkt, 40], ...(rel ? [[rel * mkt, 35]] : []), [mkt * gf, 25]];
  const mult = clamp(Math.exp(parts.reduce((s, [m, w]) => s + w * Math.log(m), 0) / parts.reduce((s, [, w]) => s + w, 0)), mkt * 0.5, mkt * 1.8);
  const h = (RF[Y] ?? 2.5) / 100 + erp / 100;
  // הרווח הוא של שנתיים אחרי סוף השנה הנבדקת, ולכן מהוונים שנתיים, ולא מסוף שנת הכספים האחרונה שדווחה
  r.fair = niT > 0 ? niT * mult / Math.pow(1 + h, 2) : 0; r.mult = mult; r.relM = rel ? rel * mkt : null;
  r.valuePass = r.fair >= mcap;
  r.gap = r.fair > 0 ? mcap / r.fair - 1 : null;
  r.group = r.fails.length ? 'fail' : r.valuePass ? 'pass' : 'pricey';
  return r;
}
// נתוני החברה: כפי שהוגשו לראשונה כשיש (בלי תיקונים מאוחרים), ואחרת הנתונים הרגילים
function loadCo(t) {
  const fp = path.join('data/edgar-pit', t + '.json'), fe = path.join('data/edgar', t + '.json');
  // קוד הענף עובר לכל שנה, כדי שהזיהוי של בנק בחישוב החוב יהיה כמו באתר
  const sic = c => { if (c && typeof c.sic === 'number' && Array.isArray(c.years)) for (const y of c.years) y._sic = c.sic; return c; };
  if (fs.existsSync(fp)) { const c = JSON.parse(fs.readFileSync(fp, 'utf8')); c.pit = true; return sic(c); }
  return fs.existsSync(fe) ? sic(JSON.parse(fs.readFileSync(fe, 'utf8'))) : null;
}
const flOf = t => { const f = path.join('data/filings', t + '.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).years || {} : null; };
// מדד מובהקות לממוצע של סדרה שנתית: t רגיל, ובחפיפה של L שנים גם t מתוקן לחפיפה (tMA, לפי מקדם ניפוח של ברטלט)
// ו־t של ניואי־ווסט (tNW). p דו־צדדי לפי התפלגות t עם n−1 דרגות חופש, מהמדד הזהיר מבין השניים
function tcdf(t, df) { const x = df / (df + t * t); let a = df / 2, b = 0.5; // P(|T|>t) = I_x(df/2, 1/2)
  const lbeta = (p, q) => lgam(p) + lgam(q) - lgam(p + q); const lgam = z => { const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let y = z, tmp = z + 5.5; tmp -= (z + 0.5) * Math.log(tmp); let ser = 1.000000000190015; for (const c of g) ser += c / ++y; return -tmp + Math.log(2.5066282746310005 * ser / z); };
  const cf = (x, a, b) => { let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap; d = 1 / d; let h = d; for (let m = 1; m <= 200; m++) { const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2)); d = 1 + aa * d; c = 1 + aa / c; d = 1 / d; h *= d * c; aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2)); d = 1 + aa * d; c = 1 + aa / c; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-10) break; } return h; };
  const bt = Math.exp(a * Math.log(x) + b * Math.log(1 - x) - lbeta(a, b)); return x < (a + 1) / (a + b + 2) ? bt * cf(x, a, b) / a : 1 - bt * cf(1 - x, b, a) / b; }
function tstat(v, L) {
  const n = v.length; if (n < 3) return { mean: n ? Math.round(v.reduce((x, y) => x + y, 0) / n * 10) / 10 : null };
  const m = v.reduce((x, y) => x + y, 0) / n, e = v.map(x => x - m), g = l => e.slice(l).reduce((s, x, i) => s + x * e[i], 0) / n, sd = Math.sqrt(g(0) * n / (n - 1));
  const t = sd > 0 ? m / (sd / Math.sqrt(n)) : null; const R = x => x == null ? null : Math.round(x * 100) / 100;
  if (!L) return { mean: Math.round(m * 10) / 10, t: R(t), p: t == null ? null : Math.round(tcdf(Math.abs(t), n - 1) * 1000) / 1000 };
  let vif = 1; for (let k = 1; k <= L; k++) vif += 2 * (1 - k / n) * (1 - k / (L + 1));
  let s2 = g(0); for (let j = 1; j <= L; j++) s2 += 2 * (1 - j / (L + 1)) * g(j);
  const tMA = sd > 0 ? m / (sd * Math.sqrt(vif / n)) : null, tNW = s2 > 0 ? m / Math.sqrt(s2 / n) : null, tc = tMA != null && tNW != null ? Math.min(Math.abs(tMA), Math.abs(tNW)) : null;
  return { mean: Math.round(m * 10) / 10, tMA: R(tMA), tNW: R(tNW), p: tc == null ? null : Math.round(tcdf(tc, Math.max(1, n / vif - 1)) * 1000) / 1000 };
}
const stat = a => { const v = a.filter(has); return v.length ? { n: v.length, mean: v.reduce((s, x) => s + x, 0) / v.length, median: median(v) } : { n: 0 }; };

async function main() {
  const list = JSON.parse(fs.readFileSync(path.join(PXDIR, '_list.json'), 'utf8')).filter(t => t !== 'SPY');
  const cos = list.map(loadCo).filter(Boolean);
  const spy = await monthly('SPY');
  if (!spy) throw new Error('no benchmark prices in cache');
  const rows = [], noPx = [];
  for (const c of cos) {
    const p = await monthly(c.t);
    if (!p) { noPx.push(c.t); continue; }
    for (const Y of YEARS) for (const erp of ERP) {
      const r = evalAt(c, Y, p, erp, flOf(c.t)); if (!r) continue;
      r.erp = erp; r.r1 = ret(p, Y, 1); r.r3 = ret(p, Y, 3); r.r5 = ret(p, Y, 5);
      r.b1 = ret(spy, Y, 1); r.b3 = ret(spy, Y, 3); r.b5 = ret(spy, Y, 5);
      rows.push(r);
    }
  }
  // גודל: שליש קטן, בינוני וגדול לפי שווי השוק בכל שנה
  for (const erp of ERP) for (const Y of YEARS) { const s = rows.filter(r => r.erp === erp && r.Y === Y).sort((a, b) => a.mcap - b.mcap); s.forEach((r, i) => { r.size = ['small', 'mid', 'large'][Math.min(2, Math.floor(i * 3 / s.length))]; }); }
  const out = { upd: new Date().toISOString(), universe: cos.length, priced: cos.length - noPx.length, years: YEARS, erp: ERP, groups: {}, byCheck: {}, byYear: {}, gapBins: {} };
  for (const erp of ERP) {
    const rr = rows.filter(r => r.erp === erp);
    const G = {}; for (const g of ['pass', 'pricey', 'fail', 'all']) {
      const s = g === 'all' ? rr : rr.filter(r => r.group === g);
      G[g] = {};
      for (const k of [1, 3, 5]) { const ex = s.map(r => has(r['r' + k]) && has(r['b' + k]) ? r['r' + k] - r['b' + k] : null); G[g]['y' + k] = { ret: stat(s.map(r => r['r' + k])), excess: stat(ex), beat: (() => { const v = ex.filter(has); return v.length ? v.filter(x => x > 0).length / v.length : null; })() }; }
    }
    out.groups[erp] = G;
    // לפי פער המחיר מהשווי
    const bins = [[-9, -0.3], [-0.3, 0], [0, 0.5], [0.5, 1.5], [1.5, 99]];
    out.gapBins[erp] = bins.map(([a, b]) => { const s = rr.filter(r => !r.fails.length && has(r.gap) && r.gap >= a && r.gap < b); return { from: a, to: b, y3: stat(s.map(r => has(r.r3) && has(r.b3) ? r.r3 - r.b3 : null)), y1: stat(s.map(r => has(r.r1) && has(r.b1) ? r.r1 - r.b1 : null)) }; });
  }
  const rr = rows.filter(r => r.erp === ERP[0]);
  const exOf = (r, k) => has(r['r' + k]) && has(r['b' + k]) ? r['r' + k] - r['b' + k] : null;
  // פער בתוך כל שנה: חציון הקבוצה פחות חציון האחרות באותה שנה, ואז ממוצע על השנים, עם מדד מובהקות.
  // שנה אחת: השנים לא חופפות, וזו התוצאה הראשית. 3 ו־5 שנים: השנים חופפות, ולכן המובהקות מתוקנת לחפיפה
  // (tMA: לפי חפיפה של h−1 שנים, הגבול הזהיר; tNW: ניואי־ווסט). sub: תת־קבוצה, למשל לפי ענף
  const within = (isA, isB, k, sub) => { const byY = {}, nA = {}; for (const Y of YEARS) { const s = rr.filter(r => r.Y === Y && (!sub || sub(r))), a = s.filter(isA).map(r => exOf(r, k)).filter(has), b = s.filter(isB).map(r => exOf(r, k)).filter(has); if (a.length >= 5 && b.length >= 5) { byY[Y] = Math.round((median(a) - median(b)) * 1000) / 10; nA[Y] = [a.length, b.length]; } }
    const v = Object.values(byY); return { byYear: byY, n: nA, ...tstat(v, k - 1), pos: v.filter(x => x > 0).length, years: v.length }; };
  // השוואה בתוך ענף: לכל שנה, ממוצע משוקלל של הפער בתוך כל ענף (לפי שתי הספרות הראשונות של קוד הענף), כשבענף יש לפחות 3 בכל צד
  const withinSector = (isA, isB, k) => { const byY = {}; for (const Y of YEARS) { const s = rr.filter(r => r.Y === Y && r.sic); const secs = [...new Set(s.map(r => Math.floor(r.sic / 100)))]; let sw = 0, sv = 0;
      for (const sc of secs) { const g = s.filter(r => Math.floor(r.sic / 100) === sc), a = g.filter(isA).map(r => exOf(r, k)).filter(has), b = g.filter(isB).map(r => exOf(r, k)).filter(has); if (a.length >= 3 && b.length >= 3) { const w = Math.min(a.length, b.length); sw += w; sv += w * (median(a) - median(b)); } }
      if (sw >= 10) byY[Y] = Math.round(sv / sw * 1000) / 10; }
    const v = Object.values(byY); return { byYear: byY, ...tstat(v, k - 1), pos: v.filter(x => x > 0).length, years: v.length }; };
  out.withinYear = {};
  const passAll = r => !r.fails.length, failAny = r => r.fails.length > 0;
  for (const k of [1, 3, 5]) out.withinYear['y' + k] = { passVsFail: within(passAll, failAny, k), passVsAll: within(passAll, () => true, k), mustFailVsRest: within(r => r.must.length > 0, r => r.tested.includes('lev') && !r.must.length, k) };
  out.withinYear.y1.passVsFailSector = withinSector(passAll, failAny, 1);
  // כל בדיקה: רק שורות שהבדיקה רצה עליהן. חיובי = מי שעבר הקדים את מי שנכשל. coverage: חלק השורות שהבדיקה רצה עליהן
  const CK = ['loss', 'pyears', 'lev', 'fcf', 'ocf', 'shares', 'roic', 'roe', 'liq', 'riskchg'];
  for (const ck of CK) {
    const ran = r => r.tested.includes(ck), f = r => ran(r) && r.fails.includes(ck), p = r => ran(r) && !r.fails.includes(ck);
    const ex = (s, k) => stat(s.map(r => exOf(r, k)));
    out.byCheck[ck] = { failN: rr.filter(f).length, passN: rr.filter(p).length, coverage: Math.round(rr.filter(ran).length / rr.length * 100), fail1: ex(rr.filter(f), 1), pass1: ex(rr.filter(p), 1),
      y1: within(p, f, 1), y3: within(p, f, 3), y5: within(p, f, 5), y1Sector: withinSector(p, f, 1), y1Early: within(p, f, 1, r => r.Y <= 2019), y1Late: within(p, f, 1, r => r.Y >= 2020),
      y1Size: Object.fromEntries(['small', 'mid', 'large'].map(z => [z, within(p, f, 1, r => r.size === z)])) };
  }
  out.byCheck.levNoLoss = { note: 'debt check without loss-making companies (in the app a growth company with losses is checked by cash runway instead)', y1: within(r => r.tested.includes('lev') && !r.must.length, r => r.must.length && !r.levLoss, 1), y3: within(r => r.tested.includes('lev') && !r.must.length, r => r.must.length && !r.levLoss, 3) };
  { const f = r => r.notes.includes('icov'), p = r => r.method === 'pe' && pos(r.mcap) && !r.notes.includes('icov'); out.byCheck.icovNote = { failN: rr.filter(f).length, y1: within(p, f, 1), y3: within(p, f, 3) }; }
  // תיקון לבדיקות מרובות (בנימיני־הוכברג) על התוצאות של שנה אחת: כל הבדיקות, כל בדיקה גם בתוך ענף, והשוואה הכוללת
  { const tests = [['passVsFail', out.withinYear.y1.passVsFail], ['passVsFailSector', out.withinYear.y1.passVsFailSector], ...CK.flatMap(ck => [[ck, out.byCheck[ck].y1], [ck + 'Sector', out.byCheck[ck].y1Sector]])].filter(([, x]) => has(x.p));
    const m = tests.length, ord = tests.map(([n, x]) => ({ n, p: x.p })).sort((a, b) => a.p - b.p); let qmin = 1;
    for (let i = m - 1; i >= 0; i--) { qmin = Math.min(qmin, ord[i].p * m / (i + 1)); ord[i].q = Math.round(qmin * 1000) / 1000; }
    out.fdr1y = { note: 'Benjamini-Hochberg q over the 1-year tests (non-overlapping years); q < 0.1 = significant after correcting for the number of tests', tests: ord }; }
  out.coverage = Object.fromEntries(CK.map(ck => [ck, out.byCheck[ck].coverage]));
  out.methods = { bank: rr.filter(r => r.method === 'bank').length, reit: rr.filter(r => r.method === 'reit').length, pe: rr.filter(r => r.method === 'pe').length, withSic: rr.filter(r => r.sic).length };
  out.pitShare = Math.round(cos.filter(c => c.pit).length / cos.length * 100);
  for (const Y of YEARS) { const s = rr.filter(r => r.Y === Y); out.byYear[Y] = { n: s.length, pass: s.filter(r => r.group === 'pass').length, passEx3: stat(s.filter(r => r.group === 'pass').map(r => has(r.r3) && has(r.b3) ? r.r3 - r.b3 : null)), allEx3: stat(s.map(r => has(r.r3) && has(r.b3) ? r.r3 - r.b3 : null)) }; }
  out.noPrices = noPx.slice(0, 50); out.noPricesCount = noPx.length;
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(out, null, 1));
  // רשימת המניות שעברו בכל שנה, בלי מחירים ובלי תשואות של מניה בודדת
  fs.writeFileSync(path.join(OUT, 'picks.json'), JSON.stringify(rr.filter(r => r.group === 'pass').map(r => ({ t: r.t, Y: r.Y, gap: r.gap && Math.round(r.gap * 100) / 100 }))));
  console.log(`rows ${rows.length}, priced ${out.priced}/${out.universe}, first-filed data ${out.pitShare}%`);
  console.log(JSON.stringify(out.groups[ERP[0]]));
  console.log('withinYear', JSON.stringify(out.withinYear));
  for (const [k, v] of Object.entries(out.byCheck)) console.log('check', k, v.failN, v.passN, 'cov', v.coverage, '1y', JSON.stringify(v.y1 && { m: v.y1.mean, t: v.y1.t, p: v.y1.p, pos: v.y1.pos, n: v.y1.years }), '3y', JSON.stringify(v.y3 && { m: v.y3.mean, tMA: v.y3.tMA, pos: v.y3.pos }), 'sector1y', JSON.stringify(v.y1Sector && { m: v.y1Sector.mean, t: v.y1Sector.t }));
  console.log('fdr1y', JSON.stringify(out.fdr1y.tests));
  console.log('methods', JSON.stringify(out.methods));
}
export { splitAdjust, evalAt, rowsAt, debtOf, debtUnknown, riskSimAt, floatAt, monthOf, tstat, endYM };
if (!process.env.BT_NO_RUN) main().catch(e => { console.error(e); process.exit(1); });
