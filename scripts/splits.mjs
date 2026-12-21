// מתאים את נתוני הרשות לפיצולי מניות. כל דוח שנתי שומר את המספרים כפי שהוגשו, ולכן שנים שלפני פיצול
// מופיעות במספר מניות ורווח למניה לפני הפיצול. מזהים פיצול לפי קפיצה במספר המניות שמתאימה ליחס עגול,
// ומתאימים את השנים שלפניו. קפיצה שלא מתאימה ליחס עגול (טעות סדר גודל בדיווח או מיזוג גדול) מבטלת את השנים שלפניה.
const has = x => typeof x === 'number' && isFinite(x), pos = x => has(x) && x > 0;
const NICE = [1.5, 2, 3, 4, 5, 7, 8, 10, 15, 20, 25, 40, 50];
// מספר המניות במיליונים שמתאים לרווח למניה: רווח (במיליונים) חלקי רווח למניה, כשהרווח למניה לא קטן מדי.
// אחרת המספר המדווח, שמגיע ביחידות או לפעמים באלפים בטעות
export const shOf = y => pos(y.ni) && pos(y.eps) && y.eps >= 0.1 ? y.ni / y.eps : pos(y.sh) ? (y.sh > 1e7 ? y.sh / 1e6 : y.sh / 1e3) : null;
// ys: מהישן לחדש. מחזיר עותק עם shA ו־epsA מותאמים לבסיס של השנה האחרונה, ו־_bad לשנים שאי אפשר להתאים
export function splitAdjust(ys) {
  const out = ys.map(y => ({ ...y, shA: shOf(y), epsA: has(y.eps) ? y.eps : null }));
  let f = 1, bad = false;
  for (let i = out.length - 1; i >= 1; i--) {
    const a = shOf(ys[i]), b = shOf(ys[i - 1]);
    if (!bad && pos(a) && pos(b)) {
      const r = a / b;
      if (r > 1.4 || r < 0.7) {
        // יחס עגול: פיצול (3 ל־2 בסובלנות צרה, כי מיזוגים יוצאים לפעמים קרוב ל־1.5). יחס אחר: לפי הרווח למניה, פיצול או מיזוג אמיתי.
        // כשאין רווח למניה להכריע, או בקפיצה של יותר מפי 60 (טעות סדר גודל), השנים שלפניה לא נכנסות
        let R = null;
        for (const n of NICE) { const tol = n === 1.5 ? 0.04 : 0.1; if (Math.abs(r / n - 1) < tol) R = n; else if (Math.abs(r * n - 1) < tol) R = 1 / n; }
        // יחס לא עגול: לפי הרווח למניה. בפיצול הרווח למניה זז הפוך למספר המניות, במיזוג הוא נשאר בערך במקום
        const e1 = ys[i].eps, e0 = ys[i - 1].eps, pr = pos(e1) && pos(e0) ? e1 / e0 * r : null;
        if (R == null && pr != null && pr > 0.6 && pr < 1.35 && r < 60 && r > 1 / 60) R = r;
        if (R != null) f *= R; else if (pr == null || r > 60 || r < 1 / 60) bad = true;
      }
    }
    const y = out[i - 1];
    if (bad) { y.shA = null; y.epsA = null; y._bad = true; }
    else if (f !== 1) { if (pos(y.shA)) y.shA *= f; if (has(y.epsA)) y.epsA /= f; }
  }
  return out;
}
