// מתאים את נתוני הרשות לפיצולי מניות. כל דוח שנתי שומר את המספרים כפי שהוגשו, ולכן שנים שלפני פיצול
// מופיעות במספר מניות ורווח למניה לפני הפיצול.
// היחס נלקח מהחברה עצמה: בכל דוח שנתי מופיעה גם השנה הקודמת, ושם מספר המניות כבר מתוקן לפיצול, אבל לא למיזוג או להנפקה.
// היחס בין המספר המתוקן (shR, מהדוח הבא) למספר המקורי של אותה שנה הוא הפיצול. כך מיזוג לא נספר כפיצול,
// ודיבידנד על מניות בכורה (שמעוות את הרווח חלקי הרווח למניה) לא יוצר פיצול מדומה.
// כשאין מספר מתוקן: אם מספר המניות לא קפץ (או שאין מספר מניות), אין פיצול. אם קפץ, לא מנחשים, והשנים שלפני הקפיצה לא נכנסות.
const has = x => typeof x === 'number' && isFinite(x), pos = x => has(x) && x > 0;
// מספר המניות במיליונים. החברות מדווחות ביחידות, ולפעמים באלפים או במיליונים, ולפעמים מחליפות יחידה בין דוחות.
// כשיש רווח ורווח למניה (גם בהפסד), בוחרים את קנה המידה שקרוב לרווח חלקי הרווח למניה. אחרת מניחים יחידות
// ref: מספר המניות (במיליונים) בשנה הסמוכה, כשהרווח חלקי הרווח למניה לא עוזר: חסר, או רחוק מכל קנה מידה (למשל אחרי מיזוג)
// יש חברות שמדווחות את מספר המניות מוגדל פי אלף או פי מיליון בטעות, ולכן גם חלוקה במיליארד ובטריליון
export const shOf = (y, ref) => {
  const imp = has(y.ni) && has(y.eps) && y.ni !== 0 && Math.abs(y.eps) >= 0.1 && Math.sign(y.ni) === Math.sign(y.eps) ? y.ni / y.eps : null;
  if (pos(y.sh)) {
    const c = [y.sh / 1e6, y.sh / 1e3, y.sh, ...(y.sh >= 1e10 ? [y.sh / 1e9] : []), ...(y.sh >= 1e13 ? [y.sh / 1e12] : [])];
    const near = t => c.reduce((b, v) => Math.abs(Math.log(v / t)) < Math.abs(Math.log(b / t)) ? v : b);
    if (imp) { const b = near(imp); if (Math.abs(Math.log(b / imp)) < Math.log(3) || !pos(ref)) return b; }
    // השנה הסמוכה קובעת רק כשאחד מקני המידה קרוב אליה ממש, כי בין השנים יכול להיות פיצול
    if (pos(ref)) { const r = near(ref); if (Math.abs(Math.log(r / ref)) < Math.log(1.5)) return r; }
    return imp ? near(imp) : c[0];
  }
  return imp;
};
// יחס פיצול מקובל: שלם (2, 3, 10...) או 3:2, 5:2, 4:3 וההפכים שלהם
const SPLIT = (() => { const r = [1.5, 2.5, 4 / 3, 5 / 4]; for (let i = 2; i <= 200; i++) r.push(i); return [...r, ...r.map(x => 1 / x)]; })();
const splitLike = k => SPLIT.some(r => Math.abs(Math.log(k / r)) < 0.03);
// ys: מהישן לחדש. מחזיר עותק עם shA (במיליונים) ו־epsA, ו־_bad לשנים שאי אפשר להתאים.
// יחס של כמעט פי אלף (או מיליון) בין המספר המתוקן למקורי הוא החלפת יחידה בדוחות ולא פיצול: מורידים אותו
export function splitAdjust(ys) {
  const out = ys.map(y => ({ ...y, shA: null, epsA: null }));
  const n = ys.length; if (!n) return out;
  const s0 = y => pos(y.shF) ? y.shF : pos(y.sh) ? y.sh : null, e0 = y => has(y.epsF) ? y.epsF : has(y.eps) ? y.eps : null;
  // מספר המניות של כל שנה בקנה המידה הנכון, מהחדשה לישנה, כשהשנה החדשה יותר היא נקודת ההשוואה
  const raw = new Array(n).fill(null); { let ref = null; for (let i = n - 1; i >= 0; i--) { const v = s0(ys[i]); raw[i] = pos(v) ? shOf({ ...ys[i], sh: v, eps: e0(ys[i]) }, ref) : null; if (pos(raw[i])) ref = raw[i]; } }
  const shM = y => raw[ys.indexOf(y)];
  let F = 1, bad = false;
  for (let i = n - 1; i >= 0; i--) {
    const y = ys[i], o = out[i];
    if (i < n - 1 && !bad) {
      let k = null;
      const kEps = has(y.epsR) && has(e0(y)) && Math.abs(y.epsR) >= 0.05 && Math.abs(e0(y)) >= 0.05 && Math.sign(y.epsR) === Math.sign(e0(y)) ? e0(y) / y.epsR : null;
      if (pos(y.shR) && pos(s0(y))) {
        k = y.shR / s0(y);
        const p = Math.round(Math.log10(k) / 3);
        // החלפת יחידה (פי אלף) יחד עם פיצול באותה שנה: מקבלים גם פיצול של 2:1 ומעלה כשהרווח למניה מאשר אותו
        if (p !== 0) { const kn = k / Math.pow(10, 3 * p); if (((kn > 0.5 && kn < 2) || (kEps != null && Math.abs(Math.log(kn / kEps)) < 0.05)) && (kEps == null || Math.abs(Math.log(kn / kEps)) < Math.abs(Math.log(k / kEps)))) k = kn; }
        // מיזוג או שינוי חשבונאי ולא פיצול: הרווח למניה זז בכיוון ההפוך, או ביחס שונה מאוד ממספר המניות
        if (kEps != null && Math.abs(k - 1) >= 0.03 && Math.abs(kEps - 1) >= 0.03 && ((k > 1) !== (kEps > 1) || Math.abs(Math.log(k / kEps)) > Math.log(1.5))) k = 1;
      } else if (kEps != null && (kEps > 1.4 || kEps < 0.7) && splitLike(kEps)) {
        // בלי מספר מניות מתוקן: רק יחס פיצול מקובל, ורק אם מספר המניות לא סותר אותו
        const a = shM(ys[i + 1]), b = shM(y);
        if (!(pos(a) && pos(b)) || Math.abs(Math.log(a / b / kEps)) < Math.log(1.25)) k = kEps;
      }
      if (k != null && k > 1e-4 && k < 1e4) { if (Math.abs(k - 1) < 0.03) k = 1; F *= k; }
      else if (k == null) { const a = shM(ys[i + 1]), b = shM(y), r = pos(a) && pos(b) ? a / b : null; if (r != null && (r > 1.4 || r < 0.7)) bad = true; }
      else bad = true;
    }
    if (bad) { o._bad = true; continue; }
    const sv = shM(y);
    o.shA = pos(sv) ? sv * F : null;
    o.epsA = has(e0(y)) ? e0(y) / F : null;
  }
  return out;
}
