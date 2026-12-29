// דירוג ״מניות מובילות״: אותה נוסחה בחישוב היומי ובבדיקה לאחור. ההגדרות נקבעו מראש (data/top/preregistration-top-v1.md).
// שלושה חלקים במשקל שווה, כל אחד כדירוג מ־0 עד 1 בתוך הענף: מחיר (רווח ותזרים חופשי ביחס לשווי השוק),
// איכות (תזרים מפעילות ביחס לנכסים), ומגמה (12 חודשים בלי האחרון). לרשימה נכנסת רק חברה שלא נכשלה באף כלל מספרי.
process.env.BT_NO_RUN = '1';
const { evalAt, debtOf, debtUnknown, splitAdjust } = await import('./backtest.mjs');
const has = x => typeof x === 'number' && isFinite(x), pos = x => has(x) && x > 0;
export const MIN_RULES = 4, MIN_SECTOR = 5;

// 12 הענפים של פאמה ופרנץ׳ לפי קוד הענף ברשות ניירות הערך
const FF12 = [
  ['NoDur', [[100, 999], [2000, 2399], [2700, 2749], [2770, 2799], [3100, 3199], [3940, 3989]]],
  ['Durbl', [[2500, 2519], [2590, 2599], [3630, 3659], [3710, 3711], [3714, 3714], [3716, 3716], [3750, 3751], [3792, 3792], [3900, 3939], [3990, 3999]]],
  ['Manuf', [[2520, 2589], [2600, 2699], [2750, 2769], [3000, 3099], [3200, 3569], [3580, 3629], [3700, 3709], [3712, 3713], [3715, 3715], [3717, 3749], [3752, 3791], [3793, 3799], [3830, 3839], [3860, 3899]]],
  ['Enrgy', [[1200, 1399], [2900, 2999]]], ['Chems', [[2800, 2829], [2840, 2899]]],
  ['BusEq', [[3570, 3579], [3660, 3692], [3694, 3699], [3810, 3829], [7370, 7379]]], ['Telcm', [[4800, 4899]]], ['Utils', [[4900, 4949]]],
  ['Shops', [[5000, 5999], [7200, 7299], [7600, 7699]]], ['Hlth', [[2830, 2839], [3693, 3693], [3840, 3859], [8000, 8099]]], ['Money', [[6000, 6999]]]
];
export function ff12(sic) { const s = Number(sic); if (!(s > 0)) return null; for (const [n, rs] of FF12) for (const [a, b] of rs) if (s >= a && s <= b) return n; return 'Other'; }

const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
// מה שהיה ידוע בתאריך D: דוחות שהוגשו עד אז, בלי ערכים שהוגשו לראשונה אחריו. בלי תאריך הגשה: 90 יום אחרי סוף השנה.
// filedOnly: כל השורות כבר הוגשו (הנתונים החיים)
export function asOf(c, D, filedOnly) {
  const years = c.years.filter(y => filedOnly ? y.end <= D : y.filed ? y.filed <= D && y.end <= D : addDays(y.end, 90) <= D).sort((a, b) => a.end < b.end ? -1 : 1)
    .map(y => { const o = { ...y, _sic: c.sic }; if (y.fd) for (const [k, f] of Object.entries(y.fd)) if (f > D) delete o[k]; delete o.fd; delete o.filed; return o; });
  const fl = (c.float || []).filter(f => pos(f.v) && f.d <= D && (f.f ? f.f <= D : filedOnly || addDays(f.d, 180) <= D));
  // ערך רחוק פי 50 מהחציון הוא טעות יחידות
  const v = fl.map(f => f.v).sort((a, b) => a - b), med = v[Math.floor(v.length / 2)];
  return { ...c, years, float: fl.filter(f => f.v < med * 50 && f.v > med / 50) };
}
// הכללים המספריים של המנתח (evalAt, בלי שינוי) על הדוחות שהיו ידועים. המחיר לא משתתף בכללים, ולכן קבוע.
// כמו באתר מגרסה 0.9.35: ביצרניות עם זרוע מימון, בשנה רווחית, חוב ונזילות לא נבדקים
const FINARM = new Set(['DE', 'CAT', 'PCAR', 'GM', 'F', 'CNH', 'HOG']);
const FLAT = new Proxy({}, { get: () => 100 });
export function rules(a, fm, D) {
  const L = a.years[a.years.length - 1]; if (!L) return null;
  const Y = Number(D.slice(0, 4)) + 2, f = (a.float || []).slice(-1);
  // בלי שווי ציבורי בדוח: ערך קבוע, רק כדי שהכללים ירוצו
  const fl = f.length ? [{ d: f[0].d, v: f[0].v }] : [{ d: L.end, v: 1e4 }]; if (!(fl[0].v > 300)) fl[0].v = 1e4;
  const ks = Object.keys(fm || {}).map(Number).filter(y => !(fm[y].filed > D) && y <= Number(D.slice(0, 4))), k = ks.length ? Math.max(...ks) : null;
  const m = k && k >= Number(L.end.slice(0, 4)) ? { [Y]: fm[k], ...(fm[k - 1] ? { [Y - 1]: fm[k - 1] } : {}) } : null;
  const run = ys => { try { return evalAt({ ...a, minY: 3, years: ys, float: fl }, Y, FLAT, 5, m); } catch { return null; } };
  // כמו באתר: הרווח של בעלי המניות הרגילות בכל הכללים, ובשני הכללים של הרווח מול התזרים הרווח של כל הקבוצה, כולל חלק המיעוט
  const own = run(a.years.map(y => ({ ...y, ni: niOf(y), ...(y.oo ? { lni: niOf(y) + y.oo.reduce((s, x) => s + x[2], 0) } : {}) }))), // lni: לכלל החוב בלבד, בלי סכומים חד־פעמיים גדולים (data/rule-one-off-v1.md)
    all = a.years.some(y => (has(y.niF) ? y.niF : y.ni) !== niOf(y)) ? run(a.years.map(y => ({ ...y, ni: has(y.niF) ? y.niF : y.ni }))) : own, CASH = ['fcf', 'ocf'];
  const r = all && own && { tested: [...own.tested.filter(k => !CASH.includes(k)), ...all.tested.filter(k => CASH.includes(k))], fails: [...own.fails.filter(k => !CASH.includes(k)), ...all.fails.filter(k => CASH.includes(k))] };
  if (!r) return null;
  // שלוש שנות דוחות: מספר המניות נבדק על פני שנתיים, באותו סף
  if (a.years.length === 3 && !r.tested.includes('shares')) { const s = splitAdjust(a.years); if (pos(s[0].shA) && pos(s[2].shA)) { r.tested.push('shares'); if (Math.sqrt(s[2].shA / s[0].shA) - 1 > 0.02) r.fails.push('shares'); } }
  const skip = FINARM.has(a.t) && niOf(L) > 0 ? new Set(['lev', 'liq']) : new Set(), f2 = v => [...new Set(v)].filter(k => !skip.has(k));
  // כלל החוב חל על החברה, אבל החוב לא ידוע: בדיקת חובה בלי נתון, ולכן החברה לא נכנסת לרשימה
  const noDebt = own.method === 'pe' && !skip.has('lev') && !r.tested.includes('lev');
  return { tested: f2(r.tested), fails: f2(r.fails), ...(noDebt ? { noDebt } : {}) };
}
// אותם כללים ואותם ספים על ארבעת הרבעונים האחרונים והמאזן האחרון (q, ראו quarter ב־edgar.mjs). הם מחליפים את השנה האחרונה, ושאר השנים נשארות.
// כלל שאין לו נתון שדווח ברבעון לא נבדק, ולא מכשיל. גורמי הסיכון מתעדכנים רק פעם בשנה, ולכן לא נבדקים כאן שוב.
// מחזיר null כשאין נתונים רבעוניים: אז החברה נבדקת רק לפי הדוח השנתי
export function rulesQ(a, D, annual) {
  const L = a.years[a.years.length - 1], q = a.q; if (!L || !annual || !q || !has(q.ni) || !(q.end > L.end) || q.end > D || (q.filed && q.filed > D)) return null;
  const { shG, filed, ...f } = q, Q = { ...f, _sic: a.sic, intExp: has(q.intExp) ? q.intExp : L.intExp }, prev = a.years[a.years.length - 2];
  const r = rules({ ...a, years: [...a.years.slice(0, -1), Q] }, null, D); if (!r) return null;
  // החוב ברבעון מגיע מסעיפים מתויגים בלבד, בלי טבלת המאזן. כשהדרך הזו לא מגיעה לחוב הנכון בדוח השנתי, או כשחלק מהמזומן לא דווח ברבעון, החוב לא נבדק
  const { bsDebt, bsOk, bsCur, bsLease, bsCurAmt, debtMat, curM, ...tag } = L, d0 = debtOf(L), d1 = debtOf(tag);
  const debtOk = !debtUnknown(L, prev) && Math.abs(d1 - d0) <= 0.1 * Math.max(d0, d1) + 1 && has(q.cash) && !(L.sti > 0.2 * (L.cash || 0) && !has(q.sti)) && (d0 < 1 || has(q.ltd) || has(q.ltdNc) || has(q.debtTot) || has(q.std));
  const ok = k => k !== 'shares' && k !== 'riskchg' && (debtOk || (k !== 'lev' && k !== 'roic')) && (annual.tested.includes(k) || k === 'pyears' || k === 'loss');
  const out = { tested: r.tested.filter(ok), fails: r.fails.filter(ok), end: q.end };
  // מספר המניות: השינוי בשנה האחרונה מהדוח הרבעוני, על בסיס השנים שלפניו (מתואם לפיצולים), לפי קצב שנתי מהשנה שלפני כשלוש שנים
  const sa = splitAdjust(a.years), A = sa[sa.length - 1], b = sa[sa.length - 3];
  if (annual.tested.includes('shares') && pos(shG) && A && b && pos(A.shA) && pos(b.shA)) { const g = (Date.parse(q.end) - Date.parse(b.end)) / 864e5 / 365.25; out.tested.push('shares'); if (Math.pow(A.shA / b.shA * Math.pow(shG, (Date.parse(q.end) - Date.parse(A.end)) / 864e5 / 365.25), 1 / g) - 1 > 0.02) out.fails.push('shares'); }
  return out;
}
// הרווח ששייך לבעלי המניות הרגילות, ישירות מהדוחות (niA, ראו ownProfit ב־edgar.mjs), כשהוא רחוק ביותר מ־5% מהרווח שבדוח.
// הרווח שבדוח כולל אצל חלק מהחברות גם את חלק המיעוט (סי־אף, סיימון) או דיבידנד למניות בכורה
export function niOf(y) { return has(y.ni) && has(y.niA) && Math.abs(y.niA - y.ni) > 0.05 * Math.abs(y.ni) ? y.niA : y.ni; }
// מאיפה המספרים של הדירוג (נוסחה v2, 29.12.2026): ארבעת הרבעונים האחרונים כשהם חדשים מהדוח השנתי וכבר הוגשו. תקופה אחת בכל יחס:
// הרווח לבד, תזרים מפעילות והשקעות תמיד יחד, והנכסים או ההון מאותו רבעון. מה שחסר נשאר כולו מהדוח השנתי.
// בלי D (הבדיקה לאחור של v1): הדוח השנתי. per: q הכול מהרבעונים, y הכול שנתי, m חלק
export function basis(a, D, fin) {
  const L = a.years[a.years.length - 1], q = a.q, y = { ni: niOf(L), ocf: L.ocf, capex: L.capex, qn: fin ? niOf(L) : L.ocf, qd: fin ? L.eq : L.assets, per: 'y', end: L.end };
  if (!D || !q || !has(q.ni) || !(q.end > L.end) || q.end > D || (q.filed && q.filed > D)) return y;
  const cf = has(q.ocf) && (has(q.capex) || !has(L.capex)), d = fin ? q.eq : q.assets, rq = has(d) && (fin || cf);
  return { ni: niOf(q), ...(cf ? { ocf: q.ocf, capex: q.capex } : { ocf: L.ocf, capex: L.capex }), qn: rq ? (fin ? niOf(q) : q.ocf) : y.qn, qd: rq ? d : y.qd, per: rq && (fin || cf) ? 'q' : 'm', end: q.end };
}
// x: { t, sic, a (asOf), mcap, mom, rules, D (יום הרשימה) }
export function measures(x) {
  const L = x.a.years[x.a.years.length - 1], sec = ff12(x.sic); if (!L || !sec || !pos(x.mcap) || !has(x.mom) || !has(L.ni)) return null;
  const fin = sec === 'Money', B = basis(x.a, x.D, fin);
  const ep = B.ni / x.mcap, fp = fin ? null : has(B.ocf) && has(B.capex) ? (B.ocf - B.capex) / x.mcap : null;
  const q = has(B.qn) && pos(B.qd) ? B.qn / B.qd : null;
  // נתון חסר (כללים שנקבעו מראש, 29.12.2026): הון שלילי בחברת פיננסים או נדל״ן הוא הדירוג הנמוך ביותר ברווחיות, ותזרים חופשי חסר לא מזכה.
  // רווחיות שחסרה לגמרי היא נתון קריטי, והחברה בחוץ
  const g = [], low = fin && has(B.qd) && B.qd <= 0; if (!has(q) && !low) return null; if (low) g.push('eq'); if (!fin && !has(fp)) g.push('fcf');
  return { t: x.t, cik: x.a.cik, sec, fin, ep, fp, q, mom: x.mom, mcap: x.mcap, end: L.end, per: B.per, pend: B.end, g, ok: !!x.rules && !x.rules.noDebt && x.rules.tested.length >= MIN_RULES && x.rules.fails.length === 0 && !(x.rq && x.rq.fails.length), rules: x.rules, rq: x.rq || null };
}
// דירוג 0 עד 1 בקבוצה, תיקו מקבל ממוצע
export function rank01(v) {
  const n = v.length, s = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]), out = new Array(n);
  for (let i = 0; i < n;) { let j = i; while (j + 1 < n && s[j + 1][0] === s[i][0]) j++; for (let k = i; k <= j; k++) out[s[k][1]] = n > 1 ? (i + j) / 2 / (n - 1) : 0.5; i = j + 1; }
  return out;
}
export function score(ms) {
  const cnt = {}; for (const m of ms) cnt[m.sec] = (cnt[m.sec] || 0) + 1;
  const g = {}; for (const m of ms) { const k = cnt[m.sec] >= MIN_SECTOR ? m.sec : 'Other'; (g[k] = g[k] || []).push(m); }
  for (const l of Object.values(g)) {
    const E = rank01(l.map(m => m.ep)), Q = rank01(l.map(m => m.q == null ? -Infinity : m.q)), M = rank01(l.map(m => m.mom));
    const w = l.map((m, i) => m.fp == null ? -1 : i).filter(i => i >= 0), F = rank01(w.map(i => l[i].fp));
    l.forEach((m, i) => { const f = w.indexOf(i); // בלי תזרים חופשי: החצי הזה מקבל את דירוג הרווח, ולא יותר מאמצע הענף
      m.V = f >= 0 ? (E[i] + F[f]) / 2 : m.fin ? E[i] : (E[i] + Math.min(E[i], 0.5)) / 2; m.Q = Q[i]; m.M = M[i]; m.s = (m.V + m.Q + m.M) / 3; });
  }
  return ms.sort((a, b) => b.s - a.s || (a.t < b.t ? -1 : 1));
}
// מניה אחת לכל חברה (למשל אלפאבית), לפני הדירוג, כדי שחברה לא תיספר פעמיים מול הענף שלה. נשאר הסימול הקצר, ואז לפי האלף־בית
export function oneClass(ms) { const seen = new Set(); return [...ms].sort((a, b) => a.t.length - b.t.length || (a.t < b.t ? -1 : 1)).filter(m => { const k = m.cik || m.t; if (seen.has(k)) return false; seen.add(k); return true; }); }
