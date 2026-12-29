// מה עוד לא עודכן היום. גיטהאב מתחיל ריצות מתוזמנות באיחור של שעות (6.5 עד 8 שעות בדצמבר 2026), ולכן כל עדכון מתוזמן לכמה שעות,
// והריצה הראשונה שמגיעה בזמן עושה את העבודה. ריצה שמגיעה אחריה רואה שהכול עדכני ויוצאת מיד.
//   edgar: הדוחות. פעם ביום, לפי היום בישראל, מחצות
//   list:  הרשימה הגלויה. פעם ביום, לפי היום בישראל
//   fresh: הרשימה הנעולה. בימי מסחר, פעם ביום, מ־10:30 בניו יורק. טיינגו נותנת בבקשה אחת את הסגירה הרשמית של כל החברות רק ביום המסחר שאחריה (prevClose)
import fs from 'node:fs';
export const dayIn = (d, tz) => new Date(d).toLocaleDateString('en-CA', { timeZone: tz }), IL = 'Asia/Jerusalem', NY = 'America/New_York';
export function due({ now, upd, list, fresh, manual }) {
  const day = dayIn(now, IL), ny = dayIn(now, NY), hm = new Date(now).toLocaleTimeString('en-GB', { timeZone: NY, hour: '2-digit', minute: '2-digit' }), wd = new Date(ny + 'T12:00:00Z').getUTCDay();
  return { edgar: !!manual || !upd || dayIn(upd, IL) < day, list: !!manual || !list || list < day, fresh: wd > 0 && wd < 6 && hm >= '10:30' && (!fresh || fresh < ny) };
}
if (process.argv[1] && process.argv[1].endsWith('due.mjs')) {
  const J = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
  const r = due({ now: Date.now(), upd: J('data/edgar/index.json').upd, list: J('data/top/list.json').date, fresh: J('data/top/fresh.json').date, manual: process.env.EVENT === 'workflow_dispatch' });
  console.log(JSON.stringify(r)); if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(r).map(([k, v]) => `${k}=${v}\n`).join(''));
}
