// מה עוד לא עודכן היום. גיטהאב מתחיל ריצות מתוזמנות באיחור של שעות (6.5 עד 8 שעות בדצמבר 2026), ולכן כל עדכון מתוזמן לכמה שעות,
// והריצה הראשונה שמגיעה בזמן עושה את העבודה. ריצה שמגיעה אחריה רואה שהכול עדכני ויוצאת מיד.
//   edgar: הדוחות. פעם ביום, לפי היום בישראל, מחצות
//   list:  הרשימה הגלויה. פעם ביום, לפי היום בישראל
//   fresh: הרשימה הנעולה. בימי מסחר (לא בחגי הבורסה), פעם ביום, מ־10:30 בניו יורק. טיינגו נותנת בבקשה אחת את הסגירה הרשמית של כל החברות רק ביום המסחר שאחריה (prevClose)
import fs from 'node:fs';
export const dayIn = (d, tz) => new Date(d).toLocaleDateString('en-CA', { timeZone: tz }), IL = 'Asia/Jerusalem', NY = 'America/New_York';
// ימי חג שבהם הבורסה בניו יורק סגורה. חג בשבת מוקדם ליום שישי (חוץ מראש השנה), וחג ביום ראשון נדחה ליום שני
export function closed(ny) {
  const Y = Number(ny.slice(0, 4)), U = (m, d) => new Date(Date.UTC(Y, m - 1, d)), s = d => d.toISOString().slice(0, 10), nth = (m, wd, n) => { const d = U(m, 1); return U(m, 1 + (wd - d.getUTCDay() + 7) % 7 + 7 * (n - 1)); };
  const obs = (m, d) => { const x = U(m, d), w = x.getUTCDay(); return w === 6 ? (m === 1 ? null : U(m, d - 1)) : w === 0 ? U(m, d + 1) : x; };
  const lastMon = () => { const d = U(5, 31); return U(5, 31 - (d.getUTCDay() + 6) % 7); };
  // יום שישי הטוב: יומיים לפני הפסחא (האלגוריתם הגרגוריאני)
  const a = Y % 19, b = Math.floor(Y / 100), c = Y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), q = h + l - 7 * m + 114;
  return [obs(1, 1), nth(1, 1, 3), nth(2, 1, 3), U(Math.floor(q / 31), q % 31 + 1 - 2), lastMon(), obs(6, 19), obs(7, 4), nth(9, 1, 1), nth(11, 4, 4), obs(12, 25)].some(d => d && s(d) === ny);
}
export function due({ now, upd, list, fresh, manual, oldF }) {
  const day = dayIn(now, IL), ny = dayIn(now, NY), hm = new Date(now).toLocaleTimeString('en-GB', { timeZone: NY, hour: '2-digit', minute: '2-digit' }), wd = new Date(ny + 'T12:00:00Z').getUTCDay();
  return { edgar: !!manual || !upd || dayIn(upd, IL) < day, list: !!manual || !list || list < day, fresh: !!oldF || (wd > 0 && wd < 6 && !closed(ny) && hm >= '10:30' && (!fresh || fresh < ny)) };
}
if (process.argv[1] && process.argv[1].endsWith('due.mjs')) {
  const J = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
  // הרשימה הנעולה חושבה בנוסחה קודמת (שדה f): מחושבת שוב בלי לחכות לשעה
  const fb = J('data/top/fresh.json'), r = due({ now: Date.now(), oldF: !!fb.ct && fb.f !== 'v2.1', upd: J('data/edgar/index.json').upd, list: J('data/top/list.json').date, fresh: fb.date, manual: process.env.EVENT === 'workflow_dispatch' });
  console.log(JSON.stringify(r)); if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(r).map(([k, v]) => `${k}=${v}\n`).join(''));
}
