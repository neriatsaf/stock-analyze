// הרשימה היומית של אגף ״מניות מובילות״ והמעקב קדימה מול המדד. רץ אחרי העדכון היומי של הדוחות.
// קורא: data/edgar, data/filings, data/top/px.json, data/top/shares.json. כותב: data/top/list.json, data/top/history.json
import fs from 'node:fs';
import { asOf, rules, rulesQ, measures, score, oneClass } from './top-lib.mjs';
import { dayIn, IL } from './due.mjs';
const has = x => typeof x === 'number' && isFinite(x), pos = x => has(x) && x > 0, near = (a, b, e) => Math.abs(Math.log(a / b)) < e;
const iso = d => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
export const shift = (k, n) => { const i = (Number(k.slice(0, 4)) * 12 + Number(k.slice(4, 6)) - 1) * 2 + (k[6] === 'b' ? 1 : 0) + n, m = Math.floor(i / 2); return `${Math.floor(m / 12)}${String(m % 12 + 1).padStart(2, '0')}${i % 2 ? 'b' : 'a'}`; };
const NS = [1.5, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 30, 40, 50];
// קפיצה במחיר: פיצול, תנועה אמיתית, או לא ידוע. קודם מספר המניות בדוחות, וכשהוא לא מכריע (ev) ההודעות של החברה לרשות, מ־top-splits.mjs.
// לא ידוע: החברה לא נכנסת לדירוג
export function jumpKind([day, r], e, cus, ev) {
  // פיצול הפוך תמיד מחליף את מזהה נייר הערך
  if (r > 1 && !(cus || []).some((c, i) => i && Math.abs(Date.parse(iso(c[0])) - Date.parse(iso(day))) < 20 * 864e5)) return { k: 1 };
  const q = r < 1 ? 1 / r : r, like = NS.some(n => near(q, n, n === 1.5 ? 0.08 : 0.2)); if (!like || q < 1.38) return { k: 1 };
  const d = iso(day), b = (e || []).filter(x => x[0] < d).pop(), a = (e || []).find(x => x[0] >= d), x = ev && ev[day] ? { k: ev[day].k } : null; if (!a || !b) return x;
  const s = r < 1 ? a[1] / b[1] : b[1] / a[1], N = NS.reduce((m, n) => Math.abs(Math.log(s / n)) < Math.abs(Math.log(s / m)) ? n : m);
  // עד 5%: שינוי של 35% במספר המניות אחרי מיזוג, יחד עם ירידה חדה, נראה כמעט כמו פיצול של 3 ל־2 (ג׳יימס הארדי, אוגוסט 2025)
  return near(s, N, 0.05) && near(q, N, 0.25) ? { k: r < 1 ? 1 / N : N } : near(s, 1, 0.15) ? { k: 1 } : x;
}
// הקפיצות שמספר המניות לא מכריע, ולכן צריך לבדוק בהודעות: [[טיקר, CIK, יום, יחס]]
export const unsure = (S, SH, cik) => Object.keys(S.jumps).flatMap(t => cik[t] ? S.jumps[t].filter(j => !jumpKind(j, (SH[t] || {}).e, S.cus[t])).map(j => [t, cik[t], j[0], j[1]]) : []);
// פיצול שהחברה דיווחה עליו (sh.s) ושלא נראה במחיר: קטן מהסף של קפיצה (5 ל־4), או שקוזז באותו יום בפיצול חברה (האניוול, יוני 2026).
// נספר רק כשמספר המניות זז באותו יחס. פיצול הפוך נכנס ביום שבו התחלף מזהה הנייר. בלי יום ידוע מחזיר null, והחברה נשארת בחוץ
export function hidden(sh, sp, C, from, first) {
  const o = [], e = (sh && sh.e) || [], num = d => d.replace(/-/g, '');
  for (const f of new Set(((sh && sh.s) || []).map(x => x[1]))) { if (near(f, 1, 0.09)) continue;
    for (let i = 1; i < e.length; i++) { const b = num(e[i - 1][0]), a = num(e[i][0]); if (a < first || a <= from || !near(e[i][1] / e[i - 1][1], f, 0.05) || sp.some(([d, k]) => d > b && d <= a && near(k, 1 / f, 0.05))) continue;
      const c = f < 1 && C.find((x, j) => j && x[0] > b && x[0] <= a); if (!c) return null; o.push([c[0], 1 / f]); } }
  return o;
}
// המחירים של חברה אחת בסולם של היום: פיצולים מתואמים, ומחירים של חברה אחרת שהשתמשה באותו סימול נמחקים
export function series(t, S, sh) {
  const P = S.px[t]; if (!P) return null;
  let from = '0'; const C = S.cus[t] || [], J = S.jumps[t] || [], ks = Object.keys(P).sort();
  for (let i = 1; i < C.length; i++) if (C[i][1].slice(0, 6) !== C[i - 1][1].slice(0, 6)) { const b = ks.map(k => P[k]).filter(x => x[1] < C[i][0]).pop(), a = ks.map(k => P[k]).find(x => x[1] >= C[i][0]); if (!a || !b || !near(a[0], b[0], 0.35)) from = C[i][0]; }
  const sp = []; for (const j of J) { if (j[0] <= from) continue; const x = jumpKind(j, sh && sh.e, C, S.ev && S.ev[t]); if (!x) return { bad: 'split' }; if (x.k !== 1) sp.push([j[0], x.k]); }
  const h = hidden(sh, sp, C, from, ks.length ? P[ks[0]][1] : '0'); if (h === null) return { bad: 'split' }; sp.push(...h);
  // אחרי פיצול של 4 ל־1 (k = 0.25) המחירים שלפניו מוכפלים ב־0.25
  const f = day => sp.reduce((m, [d, k]) => day < d ? m * k : m, 1), out = {}; for (const k of ks) if (P[k][1] >= from) out[k] = [P[k][0] * f(P[k][1]), P[k][1]];
  return { p: out, f, sp };
}
const at = (s, k, alts) => { for (const n of [0, ...alts]) { const v = s.p[shift(k, n)]; if (v) return v; } return null; };
// שווי שוק במיליוני דולר: מספר המניות העדכני כפול המחיר, בהשוואה לשווי הציבורי שהחברה דיווחה עליו
export function mcapOf(c, a, s, sh, price) {
  const L = a.years[a.years.length - 1], fl = a.float[a.float.length - 1], c0 = [];
  const adj = (v, d) => v / s.f(d.replace(/-/g, '')) / 1e6; // מניות לפני פיצול מוכפלות במספר הפיצול
  for (const k of ['e', 'w']) { const x = sh && sh[k] && sh[k][sh[k].length - 1]; if (x) c0.push(adj(x[1], x[0])); }
  if (pos(L.sh)) for (const m of [1, 1e3, 1e6]) c0.push(adj(L.sh * m, L.end));
  // השווי הציבורי שבדוח, מקודם למחיר של היום. בלעדיו: שני מקורות של מספר מניות שמסכימים
  if (fl) { const t0 = Date.parse(fl.d), k = Object.keys(s.p).map(x => [Math.abs(Date.parse(iso(s.p[x][1])) - t0), x]).sort((x, y) => x[0] - y[0])[0]; if (k && k[0] < 25 * 864e5) { const ref = fl.v * price / s.p[k[1]][0], g = c0.find(n => n * price / ref > 0.85 && n * price / ref < 6); return g ? g * price : null; } }
  const g = c0.find((n, i) => c0.some((m, j) => j > i && near(n, m, 0.15))); return g ? g * price : null;
}
// כשהנתונים המרוכזים לא מספיקים: מספר המניות מתוך הדוח האחרון עצמו (top-classes.mjs). המניות שבידי הציבור לא יכולות להיות יותר מכל המניות,
// ולכן זה נבדק מול השווי הציבורי שהחברה דיווחה (עד 20% סטייה, ו־25% כששתי הראיות כמעט זהות: רכישה עצמית מקטינה את מספר המניות מאז)
export function mcapCl(x, s, price) {
  if (!x || !(x.n > 0) || x.why) return null; const n = x.n / s.f(x.d.replace(/-/g, ''));
  if (x.f) { const t0 = Date.parse(x.f[0]), k = Object.keys(s.p).map(k => [Math.abs(Date.parse(iso(s.p[k][1])) - t0), k]).sort((a, b) => a[0] - b[0])[0]; if (k && k[0] < 25 * 864e5 && n < (near(x.n, x.n2, 0.05) ? 0.75 : 0.8) * x.f[1] / s.p[k[1]][0]) return null; }
  return n * price;
}
// חצי החודש של תאריך
export const halfOf = D => `${D.slice(0, 4)}${D.slice(5, 7)}${Number(D.slice(8, 10)) <= 15 ? 'a' : 'b'}`;
// מחירים טריים (fresh: { T: [מחיר, YYYYMMDD] }): נכנסים כנקודת מחיר נוספת אחרי הרשמיים, עם אותה בדיקת פיצולים
export function withFresh(S, fresh, D) {
  const last = Object.keys(S.files).sort().pop(), k = [halfOf(D), shift(last, 1)].sort().pop(), o = { ...S, px: {}, jumps: { ...S.jumps }, fk: k };
  for (const [t, P] of Object.entries(S.px)) {
    const f = fresh[t], pk = Object.keys(P).sort().pop(); if (!f || !(f[0] > 0) || !pk || f[1] < P[pk][1]) { o.px[t] = P; continue; }
    o.px[t] = { ...P, [k]: f }; const r = f[0] / P[pk][0]; if (r > 1.35 || r < 0.72) o.jumps[t] = [...(S.jumps[t] || []), [f[1], Math.round(r * 1e4) / 1e4, P[pk][0]]];
  }
  return o;
}
// חברה שאין לה קוד ענף ברשות: אריס קפיטל היא חברת הלוואות
const SICX = { ARCC: 6799 };
// בלי מחירים טריים הכול לפי המחיר הרשמי האחרון. עם מחירים טריים: שווי השוק לפי הסגירה האחרונה, והמגמה לפי ההגדרה עצמה, 12 חודשים בלי האחרון
export function compute(D, S, SH, read) {
  const O = Object.keys(S.files).sort().pop(), E = S.fk ? [O, shift(halfOf(D), -2)].sort()[0] : O, xs = [], out = {}, miss = [], left = {};
  for (const c0 of read()) {
    const c = SICX[c0.t] && !c0.sic ? { ...c0, sic: SICX[c0.t] } : c0;
    const no = (r, k) => { out[r] = (out[r] || 0) + 1; left[c.t] = k ? r + ':' + k : r; };
    if (!c.sic) { no('sector'); continue; }
    const a = asOf(c, D, true); if (a.years.length < 3) { no('years', a.years.length); continue; }
    if ((Date.parse(D) - Date.parse(a.years[a.years.length - 1].end)) / 864e5 > 500) { no('old', a.years[a.years.length - 1].end); continue; }
    const s = series(c.t, S, SH[c.t]); if (!s || s.bad) { no(s ? 'split' : 'price'); continue; }
    const p1 = at(s, E, [-1]), off = [0, 1, -1, 2, -2, 3, 4].find(n => s.p[shift(E, n - 22)]), p0 = off == null ? null : s.p[shift(E, off - 22)]; if (!p1 || !p0) { no('price'); continue; }
    const pv = S.fk ? s.p[S.fk] : p1; if (!pv) { no('fresh'); continue; }
    const mc = mcapOf(c, a, s, SH[c.t], pv[0]) || mcapCl(S.cl && S.cl[c.t], s, pv[0]); if (!mc) { no('mcap'); miss.push([c.t, c.cik]); continue; }
    const ru = rules(a, c._fm, D), rq = rulesQ(a, D, ru), x = measures({ t: c.t, sic: c.sic, a, mcap: mc, mom: p1[0] / p0[0] - 1, rules: ru, rq, D }); if (!x) { no('data'); continue; }
    // מחיר מלפני שנה: הקרוב ביותר מלפני 10 עד 13 חודשים, כשאין אחד בטווח של חצי חודש
    if (Math.abs(off) > 1) x.g.push('px'); if (a.years.length === 3) x.g.push('y3');
    x.name = c.name; x.p = pv[0]; x.pd = iso(pv[1]);
    // בלי נתונים רבעוניים, אף שהשנה האחרונה נגמרה לפני יותר מ־140 יום ודוח רבעוני היה אמור להתפרסם: נבדקה רק לפי הדוח השנתי, וכתוב כך ברשימה
    if (!rq && (Date.parse(D) - Date.parse(x.end)) / 864e5 > 140) x.nq = 1; xs.push(x);
  }
  const all = score(oneClass(xs)), ok = all.filter(x => x.ok);
  return { E, all, ok, out, left, miss, pd: ok.length ? ok.map(x => x.pd).sort().pop() : null };
}
const r = (x, n) => Math.round(x * 10 ** n) / 10 ** n;
// מניה שנמחקה מהמסחר או שאין לה מחיר בנקודה: לפי המחיר האחרון שהיה לה, ולא מושמטת.
// מעקב: הרשימה הראשונה בכל חודש, קנייה בנקודת המחיר הראשונה שאחרי תאריך הרשימה, מול SPY באותן נקודות
export function track(H, S, SH) {
  const ks = Object.keys(S.files).sort(), px = {}; const get = (t, k) => { const s = px[t] = px[t] || series(t, S, SH[t]) || { p: {} }; return s.p && s.p[k] ? s.p[k][0] : null; };
  H.cohorts = H.cohorts || [];
  for (const d of H.days) if (!H.cohorts.some(c => c.d.slice(0, 7) === d.d.slice(0, 7))) H.cohorts.push({ d: d.d, ids: d.ids });
  for (const c of H.cohorts) {
    // נקודה שכל המחירים שלה מאוחרים מתאריך הרשימה
    if (!c.k) { const k = ks.find(k => `${k.slice(0, 4)}-${k.slice(4, 6)}-${k[6] === 'a' ? '01' : '16'}` > c.d); if (k && c.ids.filter(t => get(t, k)).length >= 8 && get('SPY', k)) { c.k = k; c.marks = {}; } }
    if (!c.k) continue;
    for (const k of ks) if (k > c.k && !c.marks[k]) { const v = c.ids.map(t => { const a = get(t, c.k); let b = null; for (let q = k; q >= c.k && !b; q = shift(q, -1)) b = get(t, q); return a && b ? b / a - 1 : null; }).filter(has), s = get('SPY', k), s0 = get('SPY', c.k); if (v.length >= 8 && s && s0) c.marks[k] = [r(v.reduce((x, y) => x + y, 0) / v.length, 4), r(s / s0 - 1, 4), v.length]; }
  }
  return H;
}
export const topRows = ok => ok.slice(0, 10).map(x => ({ t: x.t, name: x.name, sec: x.sec, s: r(x.s, 3), V: r(x.V, 3), Q: r(x.Q, 3), M: r(x.M, 3), ep: r(x.ep, 4), fp: x.fp == null ? null : r(x.fp, 4), q: x.q == null ? null : r(x.q, 4), mom: r(x.mom, 4), p: r(x.p, 2), pd: x.pd, mcap: Math.round(x.mcap), end: x.end, ...(x.rq ? { qe: x.rq.end } : {}), ...(x.nq ? { nq: 1 } : {}), ...(x.per === 'm' ? { m: 1 } : {}), ...(x.g.length ? { g: x.g } : {}) }));
// לכל ענף: כמה חברות עברו את הכללים, ועשר המובילות בו. אותו ציון, כי הוא כבר מחושב מול החברות באותו ענף
export function bySector(all, ok) {
  const o = {}, c = (x, n) => Math.round(x * 10 ** n) / 10 ** n; for (const x of all) o[x.sec] = o[x.sec] || { n: 0, top: [] };
  for (const x of ok) { const s = o[x.sec]; s.n++; if (s.top.length < 10) s.top.push({ t: x.t, name: x.name, sec: x.sec, V: c(x.V, 3), Q: c(x.Q, 3), M: c(x.M, 3), ...(x.nq ? { nq: 1 } : {}), ...(x.per === 'm' ? { m: 1 } : {}), ...(x.g.length ? { g: x.g } : {}) }); }
  return Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1));
}
export const readCos = J => () => fs.readdirSync('data/edgar').filter(f => /^[A-Z.]+\.json$/.test(f)).map(f => { const c = J('data/edgar/' + f), fl = J('data/filings/' + f); c._fm = fl && fl.years; return c; }).filter(c => Array.isArray(c.years));
// רשימה של יום שכבר נשמר לא נדרסת: מה שנרשם ראשון הוא מה שנמדד
export function addDay(H, D, pd, ids) { if (H.days.some(d => d.d === D)) return H; H.days.push({ d: D, e: pd, ids }); H.days.sort((a, b) => a.d < b.d ? -1 : 1); return H; }
// סף הכניסה: כללים על הדוח השנתי וגם על ארבעת הרבעונים האחרונים (שינוי מ־28.12.2026). רשימות שנשמרו לפני שינוי בסף הן מעקב נפרד, שנשאר ב־prev ולא נוספות לו רשימות
// מ־29.12.2026 גם חברות עם נתון חסר שאינו קריטי, וחוב לא ידוע משאיר בחוץ
export const GATE = 'annual+4q+gaps+oneoff+brokers'; // brokers: בנקי השקעות וברוקרים בלי כלל החוב (data/rule-brokers-v1.md), 30.12.2026. // oneoff: כלל החוב בלי סכומים חד־פעמיים גדולים (data/rule-one-off-v1.md), 29.12.2026
// v2 (29.12.2026): הדירוג עצמו לפי ארבעת הרבעונים האחרונים. הרשימות של v1 הן מעקב נפרד
export const FORMULA = 'v2';
export const RULES = 'v2.1'; // הנוסחה וכללי הכניסה יחד: כשאחד מהם משתנה, הרשימה הנעולה מחושבת מיד מחדש (גם ב־due.mjs)
export function record(H, D, extra = {}) {
  if (H && H.gate === GATE && H.formula === FORMULA) return H; const { prev, ...old } = H || {};
  return { formula: FORMULA, gate: GATE, ...extra, start: D, days: [], ...(H ? { prev: [...(prev || []), old] } : {}) };
}
function main() {
  const J = f => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null, D = process.env.TOP_DATE || dayIn(Date.now(), IL);
  const S = J('data/top/px.json'), SH = J('data/top/shares.json'); if (!S || !SH) throw new Error('no prices'); S.ev = J('data/top/splits.json') || {}; S.cl = J('data/top/classes.json') || {};
  const R = compute(D, S, SH, readCos(J));
  console.log('quarterly gate removed', R.all.filter(x => x.rules && x.rules.tested.length >= 4 && !x.rules.fails.length && x.rq && x.rq.fails.length).length, 'annual only', R.all.filter(x => x.ok && x.nq).length);
  if (R.miss.length) console.log('no market value:', R.miss.map(x => `${x[0]} (${(S.cl[x[0]] || {}).why || 'below the public float'})`).join(', '));
  console.log('period', JSON.stringify(R.all.reduce((o, x) => (o[x.per] = (o[x.per] || 0) + 1, o), {})));
  console.log('scored', R.all.length, 'pass', R.ok.length, 'left out', JSON.stringify(R.out), 'prices', R.pd);
  if (R.all.length < 350 || R.ok.length < 50) throw new Error('too few companies, old list kept');
  const top = topRows(R.ok);
  // המעקב של v1 עובר כמו שהוא לקובץ משלו, וממשיך להימדד בלי רשימות חדשות
  const F1 = 'data/top/history-v1.json', h0 = J('data/top/history.json'); let V1 = J(F1), H0 = h0;
  if (h0 && h0.formula === 'v1') { V1 = V1 || h0; H0 = null; }
  if (V1) { for (const p of [V1, ...(V1.prev || [])]) track(p, S, SH); fs.writeFileSync(F1, JSON.stringify(V1)); }
  const H = record(H0, D);
  addDay(H, D, R.pd, top.map(x => x.t));
  track(H, S, SH); for (const p of H.prev || []) track(p, S, SH);
  fs.writeFileSync('data/top/list.json', JSON.stringify({ formula: FORMULA, date: D, prices: R.pd, scored: R.all.length, pass: R.ok.length, top, sectors: bySector(R.all, R.ok) }));
  fs.writeFileSync('data/top/history.json', JSON.stringify(H));
  if (process.env.TOP_ALL) fs.writeFileSync(process.env.TOP_ALL, JSON.stringify(R.all.map(({ rules: q, rq, ...x }) => ({ ...x, f: q && q.fails, n: q && q.tested.length, fq: rq && rq.fails, tq: rq && rq.tested })))); // לבדיקה בלבד, לא נשמר במאגר
  console.log(top.map((x, i) => `${i + 1}. ${x.t} ${x.sec} ${x.s} V${x.V} Q${x.Q} M${x.M}`).join('\n'));
}
if (!process.env.TOP_NO_RUN && process.argv[1] && process.argv[1].endsWith("top-daily.mjs")) main();
