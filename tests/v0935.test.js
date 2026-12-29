// בדיקות לגרסה 0.9.35: זרוע מימון (דילוג על בדיקות החוב והנזילות ב־7 יצרניות, רק בשנה רווחית) וחוב שנפרע בשנה הקרובה בבדיקת המזומן עד הרווח.
// על נתוני ספק שמורים (קטרפילר וריביאן) ועל נתוני הדוחות במאגר. הרצה: SA_HTML=path REPO=repo FX=fixtures node v0935.test.js
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const html = fs.readFileSync(process.env.SA_HTML, 'utf8');
const REPO = process.env.REPO || '/home/claude/stock-analyze', FX = process.env.FX || '/mnt/project-files/stock-app/accuracy/fixtures';
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, x !== undefined ? JSON.stringify(x).slice(0, 700) : ''); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const load = (rel) => { const p = path.join(REPO, rel); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null; };
async function analyze(T, f, edT, edMod) {
  const errs = [];
  let ed = edT ? load(`data/edgar/${edT}.json`) : null; if (ed && edMod) ed = edMod(JSON.parse(JSON.stringify(ed)));
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', beforeParse(w) {
    w.addEventListener('error', e => errs.push(e.message));
    const RD = w.Date, NOW = Date.parse('2026-12-21T21:00:00Z'); class FD extends RD { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } } w.Date = FD;
    w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    w.fetch = async u => { u = String(u);
      if (/data\/edgar\//.test(u)) return ed ? { ok: true, status: 200, json: async () => ed } : { ok: false, status: 404, json: async () => ({}) };
      if (/data\//.test(u)) return { ok: false, status: 404, json: async () => ({}) };
      const ep = (u.match(/stable\/([a-z-]+)/) || [])[1];
      if (ep === 'search-symbol') return { ok: true, status: 200, json: async () => [{ symbol: T, name: f.profile[0].companyName, exchange: 'NYSE', currency: 'USD' }] };
      const r = /period=quarter/.test(u) ? [] : f[ep]; return { ok: true, status: 200, json: async () => r || [] };
    };
    w.localStorage.setItem('sa.key.fmp', 'fmpKEY1234fmpKEY1234igP5');
  } });
  const w = dom.window, d = w.document, $ = id => d.getElementById(id);
  await wait(150); $('q').value = T; $('goForm').dispatchEvent(new w.Event('submit', { cancelable: true }));
  for (let i = 0; i < 60 && !d.querySelector('#report .hero'); i++) await wait(150);
  await wait(200);
  const tx = s => [...d.querySelectorAll(s)].map(x => x.textContent.replace(/\s+/g, ' ').trim());
  const row = name => { const r = [...d.querySelectorAll('#report table.stack tr')].find(tr => (tr.querySelector('td,th') || {}).textContent && tr.querySelector('td,th').textContent.trim().startsWith(name)); return r ? [...r.querySelectorAll('td,th')].map(c => c.textContent.replace(/\s+/g, ' ').trim()) : null; };
  return { errs, verdict: tx('#report .verdict')[0], why: tx('#report .why li'), lev: row('חוב'), liq: row('נזילות לשנה הקרובה'), run: row('מזומן עד הרווח'), due: $('f-debtDue') ? $('f-debtDue').value : null };
}
(async () => {
  const cat = JSON.parse(fs.readFileSync(`${FX}/CAT.json`, 'utf8'));
  // 1. קטרפילר רווחית: בדיקות החוב והנזילות לא נבדקות, עם הסבר, ושורה מתחת למסקנה
  const a = await analyze('CAT', cat, 'CAT');
  ok(!a.errs.length, 'CAT: no page errors', a.errs);
  ok(a.lev && /זרוע מימון/.test(a.lev.join(' ')) && !/עובר/.test(a.lev[a.lev.length - 1]), 'CAT: debt check skipped with the finance-arm reason, not passed', a.lev);
  ok(a.liq && /זרוע מימון/.test(a.liq.join(' ')), 'CAT: liquidity check skipped with the finance-arm reason', a.liq);
  ok(a.why.some(t => /זרוע מימון/.test(t) && /החוב של העסק עצמו לא נבדק/.test(t)), 'CAT: line under the conclusion says why and that the business debt is not checked', a.why);
  // 2. אותם נתונים בשם אחר: הבדיקות רגילות
  const b = await analyze('CATX', cat, null);
  ok(b.lev && !/זרוע מימון/.test(b.lev.join(' ')) && !b.why.some(t => /זרוע מימון/.test(t)), 'same data, ticker not on the list: debt check runs as before', [b.lev, b.why]);
  // 3. קטרפילר בשנה מפסידה: בדיקת החוב נבדקת
  const catL = JSON.parse(JSON.stringify(cat)); catL['income-statement'][0].netIncome = -500e6; for (const r of catL['cash-flow-statement']) if (r.date === catL['income-statement'][0].date) r.netIncome = -500e6;
  const c = await analyze('CAT', catL, 'CAT', e => { const y = e.years[e.years.length - 1]; y.ni = -500; delete y.niA; delete y.niF; if (e.q) { e.q.ni = -500; delete e.q.niA; delete e.q.niF; } return e; });
  ok(c.lev && !/זרוע מימון/.test(c.lev.join(' ')), 'CAT with a loss: debt check is not skipped', c.lev);
  // 4. ריביאן עם רווח בתחזית מ־2028: בלי נתון של חוב קצר בדוחות, המזומן לא מופחת והטקסט אומר שהחוב הקצר לא ידוע
  const rv = JSON.parse(fs.readFileSync(`${FX}/RIVN.json`, 'utf8'));
  for (const e of rv['analyst-estimates']) if (e.date >= '2028') { e.netIncomeAvg = 500e6; e.epsAvg = 0.4; }
  const r0 = await analyze('RIVN', rv, 'RIVN');
  ok(!r0.errs.length && r0.run, 'RIVN: cash-until-profit row exists, no errors', [r0.errs, r0.run]);
  ok(r0.run && /לא ידוע/.test(r0.run.join(' ')) && r0.due === '', 'RIVN without maturity data: says short-term debt is unknown, field empty', [r0.run, r0.due]);
  // 5. אותו דבר עם פירעון של 4 מיליארד בשנה הקרובה: מופחת מהמזומן, והבדיקה נכשלת
  const r1 = await analyze('RIVN', rv, 'RIVN', e => { e.years[e.years.length - 1].curM = 4000; return e; });
  ok(r1.due === '4000', 'RIVN with 4,000 due: field filled from the filings', r1.due);
  ok(r1.run && /פחות/.test(r1.run.join(' ')) && /נכשל/.test(r1.run[r1.run.length - 1]), 'RIVN with 4,000 due: subtracted from cash and the check fails', r1.run);
  ok(r0.run && !/נכשל/.test(r0.run[r0.run.length - 1]), 'RIVN without the debt: the check does not fail', r0.run);
  // 6. הלוואות קצרות נוספות לפירעון
  const r2 = await analyze('RIVN', rv, 'RIVN', e => { const y = e.years[e.years.length - 1]; y.curM = 1000; y.std = 500; return e; });
  ok(r2.due === '1500', 'next-year maturity plus short-term borrowings', r2.due);
  console.log(`v0935 tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
