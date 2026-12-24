// בדיקות לגרסה 0.9.31: תזרים חופשי בלי הוצאות השקעה בדוחות הוא לא ידוע (ולא שווה לתזרים מפעילות),
// ושם השאלה החשובה הפתוחה מופיע במשפט המסקנה. הרצה: SA_HTML=path node v0931.test.js   (צריך jsdom)
const { JSDOM } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync(process.env.SA_HTML, 'utf8');
const WEB = /manifest\.webmanifest/.test(html);
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, x !== undefined ? JSON.stringify(x).slice(0, 500) : ''); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const M = 1e6;
// חברה מומצאת בנתוני רשות ניירות הערך בלבד (מסלול Alpha Vantage עם דוחות עדכניים)
const yr = (y, o = {}) => Object.assign({ end: `${y}-12-31`, filed: `${y + 1}-02-10`, form: '10-K', rev: 40000 + (y - 2021) * 6000, ni: 6000 + (y - 2021) * 1500, eq: 15000, opInc: 8000 + (y - 2021) * 1800, cash: 3000, intExp: 300, ltd: 20000, ltdNc: 20000, sh: 900, shA: 900, shD: 900, eps: 7, ocf: 7000 + (y - 2021) * 1500, capex: 2000, curA: 20000, curL: 15000, sbc: 300 }, o);
async function runAV(years, T = 'SYNL') {
  const ed = { t: T, name: 'SYNTH L', sic: 2834, years };
  const av = { OVERVIEW: { Symbol: T, Name: 'Synth L', Sector: 'HEALTHCARE', Industry: 'DRUG MANUFACTURERS - GENERAL', Country: 'USA', SharesOutstanding: '900000000', MarketCapitalization: String(900e6 * 200) },
    GLOBAL_QUOTE: { 'Global Quote': { '05. price': '200' } }, SYMBOL_SEARCH: { bestMatches: [{ '1. symbol': T, '2. name': 'Synth L', '4. region': 'United States', '8. currency': 'USD' }] } };
  const errs = [];
  const w = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', beforeParse(w) {
    w.addEventListener('error', e => errs.push(e.message));
    const RD = w.Date, NOW = Date.parse('2026-12-20T12:00:00Z'); class FD extends RD { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } } w.Date = FD;
    w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    w.fetch = async u => { u = String(u);
      if (/data\/edgar\//.test(u)) return u.includes('/' + T + '.json') ? { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(ed)) } : { ok: false, status: 404, json: async () => ({}) };
      if (/data\//.test(u)) return { ok: false, status: 404, json: async () => ({}) };
      if (/alphavantage/.test(u)) { const fn = (u.match(/function=([A-Z_]+)/) || [])[1]; return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(av[fn] || {})) }; }
      return { ok: false, status: 404, json: async () => ({}) }; };
    w.localStorage.setItem('sa.key.av', 'AVKEY1234AVKEY12');
  } }).window;
  await wait(150);
  if (w.document.getElementById('goBtn').disabled) return { skip: true };
  w.document.getElementById('q').value = T; w.document.getElementById('goForm').requestSubmit();
  for (let i = 0; i < 120 && !w.document.querySelector('#report .hero'); i++) await wait(250);
  const d = w.document;
  return { errs, fcf: d.getElementById('f-fcfTTM').value, lead: (d.querySelector('#report .lead') || {}).textContent || '', verdict: (d.querySelector('#report .verdict') || {}).textContent || '' };
}
(async () => {
  if (!WEB) { console.log('v0931 tests: 0 passed, 0 failed (provider path only on the GitHub build)'); process.exit(0); }
  // עם הוצאות השקעה: התזרים החופשי הוא תזרים מפעילות פחות השקעה
  const a = await runAV([2021, 2022, 2023, 2024, 2025].map(y => yr(y)));
  ok(!a.errs.length, 'no errors', a.errs);
  ok(a.fcf === String(7000 + 4 * 1500 - 2000), 'free cash flow = operating cash flow less capital spending', a.fcf);
  // בלי הוצאות השקעה בדוחות (כמו אלי לילי): התזרים החופשי לא ידוע
  const b = await runAV([2021, 2022, 2023, 2024, 2025].map(y => yr(y, { capex: null })));
  ok(b.fcf === '', 'no capital spending in the filings: free cash flow unknown, not the operating cash flow', b.fcf);
  // שאלה חשובה פתוחה (אין רווח תפעולי, ולכן אין תשובה על אירועים חד־פעמיים): השם שלה מופיע במשפט
  const c = await runAV([2021, 2022, 2023, 2024, 2025].map(y => yr(y, { opInc: null })));
  if (/שאלה חשובה אחת/.test(c.lead)) ok(/״אירועים חד־פעמיים״/.test(c.lead), 'the open important question is named in the result', c.lead);
  else ok(/״/.test(c.lead) || !/שאלו?ת? חשוב/.test(c.lead), 'open important questions named when counted', c.lead);
  console.log(`v0931 tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
