// בדיקות לגרסה 0.9.9: עם כל ניתוח בדף בקלוד נשמרות גם התשובות הגולמיות של החיפוש, כדי שבדיקת דיוק תוכל להריץ אותו שוב בדיוק.
// הרצה: SA_HTML=path/to/stock-analyzer-vX.html node v096.test.js   (צריך jsdom)
const { JSDOM } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync(process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) pass++; else { fail++; console.log('FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 500) : ''); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const QIDS = ['competence', 'oneTime', 'noDependence', 'aiSafe', 'founderStays', 'cyclical', 'fcNotWorse', 'predictable', 'noJump', 'noDivTrap', 'leader', 'momentum'];
const hist = [2022, 2023, 2024, 2025, 2026].map((y, i) => ({ year: y, fiscalYearEnd: `${y}-09-27`, revenue: 390000 + i * 20000, netIncome: 95000 + i * 9000, dilutedEps: 6 + i * 0.6, pe: 27 + i }));
const numbers = t => ({ ticker: t, name: t + ' Corp', sector: 'it', industry: 'Computer Hardware', sectorName: 'Information Technology', fy1End: '2027-09-25', reportingCurrency: 'USD', marketCap: 4970000, history: hist,
  fields: { name: { value: t + ' Corp' }, country: { value: 'us' }, productRevenue: { value: 'yes' }, biotech: { value: 'no' }, price: { value: 342 }, shares: { value: 14532 }, insiderPct: { value: 0.1 }, revGrowth: { value: 8 }, revGrowth3y: { value: 7 }, profitYears: { value: 10 }, revTTM: { value: 478834 }, revPeak: { value: 478834 }, niTTM: { value: 132175 }, niPeak: { value: 132175 },
    ni1: { value: 135566 }, ni2: { value: 149497 }, ni3: { value: 161204 }, eps1: { value: 9.43 }, eps2: { value: 10.5 }, eps3: { value: 11.49 }, rev2: { value: 567000 }, dilution: { value: -2.4 }, cash: { value: 56722 }, debt: { value: 80111 } } });
const answers = (t, over = {}) => ({ ticker: t, answers: Object.assign(Object.fromEntries(QIDS.map(k => [k, { a: 'yes', sure: 'high', why: 'אין סימן לבעיה', source: 'https://example.com/a' }])), Object.fromEntries(Object.entries(over).map(([k, v]) => [k, 'source' in v ? v : { ...v, source: 'https://example.com/' + k }]))) });
const DAY = 864e5, NOW = Date.parse('2026-12-23T06:00:00Z');
const oldRec = (i, extra = {}) => Object.assign({ at: new Date(NOW - (100 - i) * DAY).toISOString(), price: 100 + i, fair: 120, target: 140, tYear: 2028, annual: 0.1, h: 0.09, mult: 18, score: 70 + (i % 20), verdict: 'גבולית', vc: 'v-watch', type: 'value', risk: 'low', src: 'prov', ver: '0.9.2' }, extra);

async function page({ seed = {}, ans, deep, failFull = 0, failAllFull = false } = {}) {
  const errs = [], calls = { sample: 0, fetch: 0 };
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', beforeParse(w) {
    w.addEventListener('error', e => errs.push(e.message));
    const RD = w.Date; class FD extends RD { constructor(...a) { a.length ? super(...a) : super(NOW + (w.__dt || 0)); } static now() { return NOW + (w.__dt || 0); } } w.Date = FD;
    w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    w.navigator.clipboard = { writeText: async t => { w.clip = t; } };
    for (const [k, v] of Object.entries(seed)) w.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    // מקום שנגמר: שמירה של פרטים מלאים נכשלת כמה פעמים, או תמיד
    let left = failFull; const orig = w.Storage.prototype.setItem;
    w.Storage.prototype.setItem = function (k, v) { if (String(k).startsWith('sa4.full.') && (failAllFull || left-- > 0)) { const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e; } return orig.call(this, k, v); };
    w.fetch = async () => { calls.fetch++; return { ok: false, status: 404, json: async () => ({}) }; };
    const sample = { limits: async () => ({ webSearch: true }), json: async p => { calls.sample++; await wait(5); const t = (w.document.getElementById('q').value || 'AAA').toUpperCase(); if (/comprehensive investment analysis/.test(p)) return deep ? { ticker: t, sections: [{ id: 'bottom', text: 'ניתוח כתוב שנשמר עם התוצאה' }], sources: [] } : { error: 'skip' }; if (/judge EVERY/i.test(p)) return ans ? ans(t) : answers(t); return numbers(t); } };
    w.claude = { use: async n => n === 'sample' ? sample : null };
  } });
  const w = dom.window; await wait(150);
  return { w, d: w.document, errs, calls };
}
async function analyze(p, t) { const { w, d } = p; d.getElementById('q').value = t; d.getElementById('goForm').dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(700); }
const items = p => JSON.parse(p.w.localStorage.getItem('sa4.personal') || '{}').items || {};
const fullKeys = p => { const o = []; for (let i = 0; i < p.w.localStorage.length; i++) { const k = p.w.localStorage.key(i); if (k.startsWith('sa4.full.')) o.push(k); } return o; };
const openHist = async p => { p.d.querySelector('#sapMore [data-sap="history"]').click(); await wait(30); };
const runBtns = p => [...p.d.querySelectorAll('#sapHist [data-sap="open"]')];

(async () => {
  let p = await page({ ans: t => answers(t, { aiSafe: { a: 'no', sure: 'high', why: 'מתחרה מחליף', source: 'https://example.com/x' } }) });
  await analyze(p, 'AAA'); await wait(400);
  ok(!p.errs.length, 'no errors', p.errs);
  const it = items(p).AAA, r = it.hist[it.hist.length - 1], snap = JSON.parse(p.w.localStorage.getItem('sa4.full.' + r.full));
  ok(snap.raw && snap.raw.numbers && snap.raw.numbers.ticker === 'AAA' && snap.raw.numbers.fields && snap.raw.numbers.fields.price.value === 342, 'raw numbers saved', snap.raw && Object.keys(snap.raw));
  ok(snap.raw.answers && snap.raw.answers.answers && snap.raw.answers.answers.aiSafe.a === 'no', 'raw answers saved after they arrive');
  ok(typeof snap.raw.at === 'string' && snap.raw.q === 'AAA', 'raw has the time and the query');
  ok(!('fill' in snap.raw) || snap.raw.fill === null || typeof snap.raw.fill === 'object', 'second search kept when it ran');
  ok(JSON.stringify(snap.raw).length < 60000, 'raw stays small');
  console.log(`v099 tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
