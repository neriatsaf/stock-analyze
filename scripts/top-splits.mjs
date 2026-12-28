// פיצול או תנועה אמיתית: קפיצה במחיר שמספר המניות בדוחות עוד לא מכריע (הדוח הבא לא הוגש, או שלחברה יש שני סוגי מניות)
// נבדקת בהודעות של החברה עצמה לרשות ניירות הערך. פיצול מוכרז תמיד לפני שהוא נכנס לתוקף, ולכן:
// יחס פיצול שמתאים לקפיצה, בהודעה מ־130 הימים שלפניה: פיצול. כל ההודעות נקראו ואין בהן פיצול מתאים: תנועה אמיתית.
// הודעה שלא נקראה, פיצול שהוכרז בלי יחס שאפשר לקרוא, או חברה בלי הודעות בכלל: לא ידוע, והחברה נשארת בחוץ.
// data/top/splits.json: { T: { YYYYMMDD: { k, n: כמה הודעות נקראו, f: מניות חדשות לכל מניה, at: תאריך ההודעה, acc } } }
const W = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, 'twenty-five': 25, thirty: 30, forty: 40, fifty: 50, hundred: 100 };
const NUM = `(?:${Object.keys(W).sort((a, b) => b.length - a.length).join('|')}|\\d{1,3}(?:\\.\\d+)?)`, val = s => W[s.toLowerCase()] || Number(s);
const PAIR = new RegExp(`\\b(${NUM})\\s*(?:\\(\\s*\\d+\\s*\\)\\s*)?-?\\s*(?:for|to)\\s*-?\\s*(?:every\\s+)?(${NUM})\\b`, 'gi'), SPLIT = /\b(?:stock|share|forward|reverse)[\s-]+split|\bsplit of (?:the|our|its)\b/i, MON = 'January|February|March|April|May|June|July|August|September|October|November|December';
export const plain = h => h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&#(8208|8209|8210|8211|8212);|&[nm]dash;|[\u2010-\u2014]/g, '-').replace(/&#?\w+;|\u00a0/g, ' ').replace(/\s+/g, ' ');
// כל יחסי הפיצול שבטקסט: [מניות חדשות לכל מניה ישנה]. פיצול ישן שרק מוזכר (כל התאריכים לידו מוקדמים בהרבה מהקפיצה) לא נספר
// stale: גם היחסים הישנים שהושמטו
export function ratios(x, day, stale = []) {
  const o = [], t0 = Date.parse(day), old = c => { const d = [...c.matchAll(new RegExp(`\\b(${MON}) (\\d{1,2}), (\\d{4})`, 'g'))].map(m => Date.parse(`${m[1]} ${m[2]}, ${m[3]} UTC`)); return d.length > 0 && Math.max(...d) < t0 - 150 * 864e5; };
  const add = (f, i) => { if (f > 0 && Math.abs(Math.log(f)) > 0.04 && f < 201 && f > 0.004) (old(x.slice(Math.max(0, i - 150), i + 220)) ? stale : o).push(f); };
  for (const m of x.matchAll(PAIR)) { const c = x.slice(Math.max(0, m.index - 70), m.index + m[0].length + 90); if (!SPLIT.test(c)) continue; let a = val(m[1]), b = val(m[2]); if (!(a > 0 && b > 0)) continue; if (/reverse/i.test(c) && a > b) [a, b] = [b, a]; add(a / b, m.index); }
  for (const m of x.matchAll(/(\d{2,3})\s?(?:%|percent) (?:stock|share) dividend/gi)) add(1 + Number(m[1]) / 100, m.index);
  return o;
}
// הכרזה על פיצול, להבדיל מנוסח קבוע של הסכמים ("אם יהיה פיצול")
const DECL = new RegExp(`(?:announc|approv|declar|authoriz)(?:ed|es|ing)\\b[^.;]{0,70}(?:stock|share|forward|reverse) split`, 'i');
// docs: טקסטים של ההודעות. r: היחס בין המחירים. מחזיר { k, f, i } או null כשאי אפשר לדעת
export function judge(docs, r, day) {
  if (!docs.length) return null; let best = null, blind = false;
  docs.forEach((x, i) => { const st = [], R = ratios(x, day, st); if (!R.length && !st.length && DECL.test(x)) blind = true; for (const f of R) { const e = Math.abs(Math.log(r * f)); if ((f > 1) === (r < 1) && e < 0.3 && (!best || e < best.e)) best = { k: 1 / f, f, i, e }; } });
  return best ? { k: best.k, f: best.f, i: best.i } : blind ? null : { k: 1 };
}
const iso = d => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
// need: [[טיקר, CIK, יום, יחס]]. get(url): טקסט, או null כשהבקשה נכשלה
// open: לכל קפיצה שנשארה פתוחה, למה
export async function evidence(need, get, DB = {}, open = {}) {
  const subs = {}; let n = 0;
  for (const [t, cik, day, r] of need) {
    if (DB[t] && DB[t][day]) continue; const d = iso(day), lo = new Date(Date.parse(d) - 130 * 864e5).toISOString().slice(0, 10), hi = new Date(Date.parse(d) + 4 * 864e5).toISOString().slice(0, 10);
    if (!(cik in subs)) { const s = await get(`https://data.sec.gov/submissions/CIK${String(cik).padStart(10, '0')}.json`); subs[cik] = s && JSON.parse(s).filings; }
    const why = x => { open[t + ' ' + day] = x; }; if (!subs[cik]) { why('no filing list'); continue; }
    // הרשימה הראשונה מכילה כאלף הגשות אחרונות. בחברה שמגישה הרבה (בנקים, מיקרוסטרטג׳י) ממשיכים לרשימות הישנות עד שכל החלון מכוסה
    let F = subs[cik].recent; for (const x of subs[cik].files || []) { if (!(F.filingDate.length && F.filingDate[F.filingDate.length - 1] >= lo)) break; const m = await get('https://data.sec.gov/submissions/' + x.name); if (!m) { F = null; break; } const o = JSON.parse(m); F = Object.fromEntries(Object.keys(o).map(k => [k, [...(F[k] || []), ...o[k]]])); subs[cik] = { recent: F, files: (subs[cik].files || []).filter(z => z !== x) }; }
    if (!F) { why('no filing list'); continue; }
    const docs = [], src = []; let ok = true, main = 0;
    for (let i = 0; i < F.form.length && ok; i++) {
      if (F.filingDate[i] < lo || F.filingDate[i] > hi || !/^(8-K|6-K|10-Q|10-K|DEF 14A|DEFA14A)/.test(F.form[i])) continue;
      const base = `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${F.accessionNumber[i].replace(/-/g, '')}/`, cur = /^[86]-K/.test(F.form[i]); let names = [F.primaryDocument[i]];
      if (cur) { const ix = await get(base + 'index.json'); if (!ix) { ok = false; break; } names = [...new Set([...names, ...JSON.parse(ix).directory.item.map(x => x.name).filter(x => /\.html?$/i.test(x) && !/index|^R\d+\.htm/i.test(x))])]; }
      for (const nm of names) { if (!/\.(html?|txt)$/i.test(nm)) continue; const h = await get(base + nm); if (h == null) { ok = false; break; } docs.push(plain(h)); src.push([F.filingDate[i], F.accessionNumber[i]]); }
      if (!/^DEF/.test(F.form[i])) main++;
    }
    if (!ok || !main) { why(ok ? 'no reports in the window' : 'a notice could not be read'); continue; } const v = judge(docs, r, d); if (!v) { why('a split with no ratio'); continue; }
    (DB[t] = DB[t] || {})[day] = { k: v.k, n: main, ...(v.f ? { f: v.f, at: src[v.i][0], acc: src[v.i][1] } : {}) }; n++;
  }
  return n;
}
// בקשות לרשות: עד כעשר בשנייה מותר, וכאן פחות מזה. ניסיון חוזר אחד
export const secGet = UA => async u => { for (let i = 0; i < 2; i++) { try { const r = await fetch(u, { headers: { 'User-Agent': UA } }); await new Promise(z => setTimeout(z, 130)); if (r.ok) return await r.text(); if (r.status === 404) return null; } catch { /* ניסיון חוזר */ } await new Promise(z => setTimeout(z, 1500)); } return null; };
