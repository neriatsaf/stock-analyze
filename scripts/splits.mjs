// מתאים את נתוני הרשות לפיצולי מניות. כל דוח שנתי שומר את המספרים כפי שהוגשו, ולכן שנים שלפני פיצול
// מופיעות במספר מניות ורווח למניה לפני הפיצול.
// היחס נלקח מהחברה עצמה: בכל דוח שנתי מופיעה גם השנה הקודמת, ושם מספר המניות כבר מתוקן לפיצול, אבל לא למיזוג או להנפקה.
// היחס בין המספר המתוקן (shR, מהדוח הבא) למספר המקורי של אותה שנה הוא הפיצול. כך מיזוג לא נספר כפיצול,
// ודיבידנד על מניות בכורה (שמעוות את הרווח חלקי הרווח למניה) לא יוצר פיצול מדומה.
// כשאין מספר מתוקן: אם מספר המניות לא קפץ (או שאין מספר מניות), אין פיצול. אם קפץ, לא מנחשים, והשנים שלפני הקפיצה לא נכנסות.
const has = x => typeof x === 'number' && isFinite(x), pos = x => has(x) && x > 0;
// מספר המניות במיליונים. המספר המדווח מגיע ביחידות, ולפעמים באלפים בטעות. כשיש רווח ורווח למניה,
// בוחרים את קנה המידה שקרוב לרווח חלקי הרווח למניה. אחרת מניחים יחידות (כך חברה עם פחות מ־10 מיליון מניות לא מוגדלת פי אלף)
export const shOf = y => {
  const imp = pos(y.ni) && pos(y.eps) && y.eps >= 0.1 ? y.ni / y.eps : null;
  if (pos(y.sh)) { const m = y.sh / 1e6, k = y.sh / 1e3; return imp ? (Math.abs(Math.log(k / imp)) < Math.abs(Math.log(m / imp)) ? k : m) : m; }
  return imp;
};
// ys: מהישן לחדש. מחזיר עותק עם shA (במיליונים, בבסיס של השנה האחרונה) ו־epsA, ו־_bad לשנים שאי אפשר להתאים
export function splitAdjust(ys) {
  const out = ys.map(y => ({ ...y, shA: null, epsA: null }));
  const n = ys.length; if (!n) return out;
  // המספר כפי שדווח בדוח של אותה שנה: shF בנתונים העדכניים, sh בנתונים כפי שהוגשו לראשונה
  const s0 = y => pos(y.shF) ? y.shF : pos(y.sh) ? y.sh : null, e0 = y => has(y.epsF) ? y.epsF : has(y.eps) ? y.eps : null;
  const L = ys[n - 1], lvl = shOf({ ...L, sh: s0(L), eps: e0(L) }), sL = s0(L);
  let F = 1, bad = false;
  for (let i = n - 1; i >= 0; i--) {
    const y = ys[i], o = out[i];
    if (i < n - 1 && !bad) {
      let k = null;
      if (pos(y.shR) && pos(s0(y))) k = y.shR / s0(y);
      else if (has(y.epsR) && has(e0(y)) && Math.abs(y.epsR) >= 0.05 && Math.abs(e0(y)) >= 0.05 && Math.sign(y.epsR) === Math.sign(e0(y))) k = e0(y) / y.epsR;
      if (k != null && k > 1e-4 && k < 1e4) { if (Math.abs(k - 1) < 0.03) k = 1; F *= k; }
      else { const a = s0(ys[i + 1]), b = s0(y), r = pos(a) && pos(b) ? a / b : null; if (r != null && (r > 1.4 || r < 0.7)) bad = true; }
    }
    if (bad) { o._bad = true; continue; }
    const sv = s0(y);
    o.shA = pos(sv) && pos(sL) && pos(lvl) ? sv * F / sL * lvl : null;
    o.epsA = has(e0(y)) ? e0(y) / F : null;
  }
  return out;
}
