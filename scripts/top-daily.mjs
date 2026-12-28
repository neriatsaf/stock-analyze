// הרשימה היומית של אגף ״מניות מובילות״ והמעקב קדימה מול המדד. רץ אחרי העדכון היומי של הדוחות.
// קורא: data/edgar, data/filings, data/top/px.json, data/top/shares.json. כותב: data/top/list.json, data/top/history.json
import fs from 'node:fs';
import { asOf, rules, measures, score, oneClass } from './top-lib.mjs';
const has = x => typeof x === 'number' && isFinite(x), pos = x => has(x) && x > 0, near = (a, b, e) => Math.abs(Math.log(a / b)) < e;
const iso = d => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
export const shift = (k, n) => { const i = (Number(k.slice(0, 4)) * 12 + Number(k.slice(4, 6)) - 1) * 2 + (k[6] === 'b' ? 1 : 0) + n, m = Math.floor(i / 2); return `${Math.floor(m / 12)}${String(m % 12 + 1).padStart(2, '0')}${i % 2 ? 'b' : 'a'}`; };
const NS = [1.5, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 30, 40, 50];
// קפיצה במחיר: פיצול, תנועה אמיתית, או לא ידוע. רק מספר המניות בדוחות מאשר פיצול. לא ידוע: החברה לא נכנסת לדירוג
export function jumpKind([day, r], e, cus) {
  // פיצול הפוך תמיד מחליף את מזהה נייר הערך
  if (r > 1 && !(cus || []).some((c, i) => i && Math.abs(Date.parse(iso(c[0])) - Date.parse(iso(day))) < 20 * 864e5)) return { k: 1 };
  const q = r < 1 ? 1 / r : r, like = NS.some(n => near(q, n, n === 1.5 ? 0.08 : 0.2)); if (!like || q < 1.38) return { k: 1 };
  const d = iso(day), b = (e || []).filter(x => x[0] < d).pop(), a = (e || []).find(x => x[0] >= d); if (!a || !b) return null;
  const s = r < 1 ? a[1] / b[1] : b[1] / a[1], N = NS.reduce((m, n) => Math.abs(Math.log(s / n)) < Math.abs(Math.log(s / m)) ? n : m);
  return near(s, N, 0.12) && near(q, N, 0.25) ? { k: r < 1 ? 1 / N : N } : near(s, 1, 0.15) ? { k: 1 } : null;
}
// המחירים של חברה אחת בסולם של היום: פיצולים מתואמים, ומחירים של חברה אחרת שהשתמשה באותו סימול נמחקים
export function series(t, S, sh) {
  const P = S.px[t]; if (!P) return null;
  let from = '0'; const C = S.cus[t] || [], J = S.jumps[t] || [], ks = Object.keys(P).sort();
  for (let i = 1; i < C.length; i++) if (C[i][1].slice(0, 6) !== C[i - 1][1].slice(0, 6)) { const b = ks.map(k => P[k]).filter(x => x[1] < C[i][0]).pop(), a = ks.map(k => P[k]).find(x => x[1] >= C[i][0]); if (!a || !b || !near(a[0], b[0], 0.35)) from = C[i][0]; }
  const sp = []; for (const j of J) { if (j[0] <= from) continue; const x = jumpKind(j, sh && sh.e, C); if (!x) return { bad: 'split' }; if (x.k !== 1) sp.push([j[0], x.k]); }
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
export function compute(D, S, SH, read) {
  const E = Object.keys(S.files).sort().pop(), xs = [], out = {}, no = r => { out[r] = (out[r] || 0) + 1; };
  for (const c of read()) {
    if (!c.sic) { no('sector'); continue; }
    const a = asOf(c, D, true); if (a.years.length < 4) { no('years'); continue; }
    if ((Date.parse(D) - Date.parse(a.years[a.years.length - 1].end)) / 864e5 > 500) { no('old'); continue; }
    const s = series(c.t, S, SH[c.t]); if (!s || s.bad) { no(s ? 'split' : 'price'); continue; }
    const p1 = at(s, E, [-1]), p0 = at(s, shift(E, -22), [1, -1]); if (!p1 || !p0) { no('price'); continue; }
    const mc = mcapOf(c, a, s, SH[c.t], p1[0]); if (!mc) { no('mcap'); continue; }
    const x = measures({ t: c.t, sic: c.sic, a, mcap: mc, mom: p1[0] / p0[0] - 1, rules: rules(a, c._fm, D) }); if (!x) { no('data'); continue; }
    x.name = c.name; x.p = p1[0]; x.pd = iso(p1[1]); xs.push(x);
  }
  const all = oneClass(score(xs)), ok = all.filter(x => x.ok);
  return { E, all, ok, out, pd: ok.length ? ok.map(x => x.pd).sort().pop() : null };
}
const r = (x, n) => Math.round(x * 10 ** n) / 10 ** n;
// מעקב: הרשימה הראשונה בכל חודש, קנייה בנקודת המחיר הראשונה שאחרי תאריך הרשימה, מול SPY באותן נקודות
export function track(H, S, SH) {
  const ks = Object.keys(S.files).sort(), px = {}; const get = (t, k) => { const s = px[t] = px[t] || series(t, S, SH[t]) || { p: {} }; return s.p && s.p[k] ? s.p[k][0] : null; };
  H.cohorts = H.cohorts || [];
  for (const d of H.days) if (!H.cohorts.some(c => c.d.slice(0, 7) === d.d.slice(0, 7))) H.cohorts.push({ d: d.d, ids: d.ids });
  for (const c of H.cohorts) {
    // נקודה שכל המחירים שלה מאוחרים מתאריך הרשימה
    if (!c.k) { const k = ks.find(k => `${k.slice(0, 4)}-${k.slice(4, 6)}-${k[6] === 'a' ? '01' : '16'}` > c.d); if (k && c.ids.filter(t => get(t, k)).length >= 8 && get('SPY', k)) { c.k = k; c.marks = {}; } }
    if (!c.k) continue;
    for (const k of ks) if (k > c.k && !c.marks[k]) { const v = c.ids.map(t => { const a = get(t, c.k), b = get(t, k) || get(t, shift(k, -1)); return a && b ? b / a - 1 : null; }).filter(has), s = get('SPY', k), s0 = get('SPY', c.k); if (v.length >= 8 && s && s0) c.marks[k] = [r(v.reduce((x, y) => x + y, 0) / v.length, 4), r(s / s0 - 1, 4), v.length]; }
  }
  return H;
}
function main() {
  const J = f => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null, D = process.env.TOP_DATE || new Date().toISOString().slice(0, 10);
  const S = J('data/top/px.json'), SH = J('data/top/shares.json'); if (!S || !SH) throw new Error('no prices');
  const read = () => fs.readdirSync('data/edgar').filter(f => /^[A-Z.]+\.json$/.test(f)).map(f => { const c = J('data/edgar/' + f), fl = J('data/filings/' + f); c._fm = fl && fl.years; return c; }).filter(c => Array.isArray(c.years));
  const R = compute(D, S, SH, read);
  console.log('scored', R.all.length, 'pass', R.ok.length, 'left out', JSON.stringify(R.out), 'prices', R.pd);
  if (R.all.length < 350 || R.ok.length < 50) throw new Error('too few companies, old list kept');
  const top = R.ok.slice(0, 10).map(x => ({ t: x.t, name: x.name, sec: x.sec, s: r(x.s, 3), V: r(x.V, 3), Q: r(x.Q, 3), M: r(x.M, 3), ep: r(x.ep, 4), fp: x.fp == null ? null : r(x.fp, 4), q: r(x.q, 4), mom: r(x.mom, 4), p: r(x.p, 2), pd: x.pd, mcap: Math.round(x.mcap), end: x.end }));
  const H = J('data/top/history.json') || { formula: 'v1', start: D, days: [] };
  H.days = H.days.filter(d => d.d !== D); H.days.push({ d: D, e: R.pd, ids: top.map(x => x.t) }); H.days.sort((a, b) => a.d < b.d ? -1 : 1);
  track(H, S, SH);
  fs.writeFileSync('data/top/list.json', JSON.stringify({ formula: 'v1', date: D, prices: R.pd, scored: R.all.length, pass: R.ok.length, top }, null, 1));
  fs.writeFileSync('data/top/history.json', JSON.stringify(H));
  if (process.env.TOP_ALL) fs.writeFileSync(process.env.TOP_ALL, JSON.stringify(R.all.map(({ rules: q, ...x }) => ({ ...x, f: q && q.fails })))); // לבדיקה בלבד, לא נשמר במאגר
  console.log(top.map((x, i) => `${i + 1}. ${x.t} ${x.sec} ${x.s} V${x.V} Q${x.Q} M${x.M}`).join('\n'));
}
if (!process.env.TOP_NO_RUN) main();
