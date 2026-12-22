// מתאים את נתוני הרשות לפיצולי מניות. כל דוח שנתי שומר את המספרים כפי שהוגשו, ולכן שנים שלפני פיצול
// מופיעות במספר מניות ורווח למניה לפני הפיצול.
// היחס נלקח מהחברה עצמה: בכל דוח שנתי מופיעה גם השנה הקודמת, ושם מספר המניות כבר מתוקן לפיצול, אבל לא למיזוג או להנפקה.
// היחס בין המספר המתוקן (shR, מהדוח הבא) למספר המקורי של אותה שנה הוא הפיצול. כך מיזוג לא נספר כפיצול,
// ודיבידנד על מניות בכורה (שמעוות את הרווח חלקי הרווח למניה) לא יוצר פיצול מדומה.
// כשאין מספר מתוקן: אם מספר המניות לא קפץ (או שאין מספר מניות), אין פיצול. אם קפץ, לא מנחשים, והשנים שלפני הקפיצה לא נכנסות.
const has = x => typeof x === 'number' && isFinite(x), pos = x => has(x) && x > 0;
// מספר המניות במיליונים. החברות מדווחות ביחידות, ולפעמים באלפים או במיליונים, ולפעמים מחליפות יחידה בין דוחות.
// כשיש רווח ורווח למניה (גם בהפסד), בוחרים את קנה המידה שקרוב לרווח חלקי הרווח למניה. אחרת מניחים יחידות
export const shOf = y => {
  const imp = has(y.ni) && has(y.eps) && y.ni !== 0 && Math.abs(y.eps) >= 0.1 && Math.sign(y.ni) === Math.sign(y.eps) ? y.ni / y.eps : null;
  if (pos(y.sh)) { const c = [y.sh / 1e6, y.sh / 1e3, y.sh]; return imp ? c.reduce((b, v) => Math.abs(Math.log(v / imp)) < Math.abs(Math.log(b / imp)) ? v : b) : c[0]; }
  return imp;
};
// ys: מהישן לחדש. מחזיר עותק עם shA (במיליונים) ו־epsA, ו־_bad לשנים שאי אפשר להתאים.
// יחס של כמעט פי אלף (או מיליון) בין המספר המתוקן למקורי הוא החלפת יחידה בדוחות ולא פיצול: מורידים אותו
export function splitAdjust(ys) {
  const out = ys.map(y => ({ ...y, shA: null, epsA: null }));
  const n = ys.length; if (!n) return out;
  const s0 = y => pos(y.shF) ? y.shF : pos(y.sh) ? y.sh : null, e0 = y => has(y.epsF) ? y.epsF : has(y.eps) ? y.eps : null;
  const shM = y => { const v = s0(y); return pos(v) ? shOf({ ...y, sh: v, eps: e0(y) }) : null; };
  let F = 1, bad = false;
  for (let i = n - 1; i >= 0; i--) {
    const y = ys[i], o = out[i];
    if (i < n - 1 && !bad) {
      let k = null;
      const kEps = has(y.epsR) && has(e0(y)) && Math.abs(y.epsR) >= 0.05 && Math.abs(e0(y)) >= 0.05 && Math.sign(y.epsR) === Math.sign(e0(y)) ? e0(y) / y.epsR : null;
      if (pos(y.shR) && pos(s0(y))) {
        k = y.shR / s0(y);
        const p = Math.round(Math.log10(k) / 3);
        if (p !== 0) { const kn = k / Math.pow(10, 3 * p); if (kn > 0.5 && kn < 2 && (kEps == null || Math.abs(Math.log(kn / kEps)) < Math.abs(Math.log(k / kEps)))) k = kn; }
      } else if (kEps != null && (kEps > 1.4 || kEps < 0.7)) k = kEps;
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
