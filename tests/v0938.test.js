// בדיקות לגרסה 0.9.38, על נתונים מומצאים בלבד (רצות גם במאגר): רווח של בעלי המניות הרגילות, חוב שנפרע בשנה הקרובה, מזומן עד הרווח, זרוע מימון, והאגף. הרצה: SA_HTML=path node v0938.test.js
const { JSDOM } = require('jsdom'); const fs = require('fs'); const crypto = require('crypto');
const html = fs.readFileSync(process.env.SA_HTML, 'utf8').replace(/const TOP_SNAP = \{.*\};/, 'const TOP_SNAP = window.__snap || null;').replace(/\nconst lossNow = /, '\nwindow.__open = (...a) => topOpen(...a);\nconst lossNow = ');
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, x !== undefined ? JSON.stringify(x).slice(0, 700) : ''); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const page = opt => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', beforeParse(w) {
  w.addEventListener('error', e => opt.errs.push(e.message)); const RD = w.Date, NOW = Date.parse('2026-12-28T15:00:00Z'); class FD extends RD { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } } w.Date = FD;
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {}; w.fetch = opt.fetch || (async () => ({ ok: false, status: 404, json: async () => ({}) })); if (opt.snap) w.__snap = opt.snap;
  Object.defineProperty(w.crypto, 'subtle', { value: crypto.webcrypto.subtle, configurable: true }); w.localStorage.setItem('sa.key.fmp', 'fmpKEY1234fmpKEY1234igP5');
} });
const YS = ['2021', '2022', '2023', '2024', '2025'];
// דוחות מומצאים: o מוסיף לכל שנה, L לשנה האחרונה בלבד
const edOf = (o, L) => ({ t: 'ZZZ', sic: 3674, upd: '2026-12-20', float: [], years: YS.map(y => ({ end: `${y}-12-31`, rev: 1000, ni: 100, ocf: 150, capex: 20, sbc: 5, dna: 30, opInc: 140, intExp: 5, eq: 500, ltd: 200, ltdNc: 200, cash: 100, curA: 300, curL: 150, assets: 1000, sh: 1e8, eps: 1, ...o, ...(y === '2025' ? L : {}) })) });
async function analyze(T, ed, ni, est) {
  const errs = [], m = v => v * 1e6, inc = YS.slice().reverse().map((y, i) => ({ date: `${y}-12-31`, fiscalYear: y, reportedCurrency: 'USD', revenue: m(1000 - i * 200), netIncome: m(i ? ni[1] ?? ni[0] : ni[0]), operatingIncome: m(140), epsDiluted: ni[0] / 100, weightedAverageShsOutDil: 1e8 }));
  const F = { profile: [{ companyName: 'Zed Corp', price: 50, marketCap: 5e9, country: 'US', sector: 'Technology', industry: 'Software - Application' }], 'income-statement': inc, 'balance-sheet-statement': YS.slice().reverse().map(y => ({ date: `${y}-12-31`, cashAndShortTermInvestments: m(100), totalDebt: m(200), totalStockholdersEquity: m(500), totalAssets: m(1000), totalCurrentAssets: m(300), totalCurrentLiabilities: m(150) })), 'cash-flow-statement': YS.slice().reverse().map(y => ({ date: `${y}-12-31`, operatingCashFlow: m(150), capitalExpenditure: m(-20), netIncome: m(ni[0]), stockBasedCompensation: m(5), depreciationAndAmortization: m(30) })), 'analyst-estimates': est.map((v, i) => ({ date: `${2026 + i}-12-31`, netIncomeAvg: m(v), epsAvg: v / 100, revenueAvg: m(1200 + 200 * i) })) };
  const dom = page({ errs, fetch: async u => { u = String(u); if (/data\/edgar\//.test(u)) return ed ? { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(ed)) } : { ok: false, status: 404, json: async () => ({}) }; if (/data\//.test(u)) return { ok: false, status: 404, json: async () => ({}) }; const ep = (u.match(/stable\/([a-z-]+)/) || [])[1]; return { ok: true, status: 200, json: async () => ep === 'search-symbol' ? [{ symbol: T, name: 'Zed Corp', exchange: 'NYSE', currency: 'USD' }] : /period=quarter/.test(u) ? [] : F[ep] || [] }; } });
  const d = dom.window.document, $ = id => d.getElementById(id); await wait(120); $('q').value = T; $('goForm').dispatchEvent(new dom.window.Event('submit', { cancelable: true })); for (let i = 0; i < 60 && !d.querySelector('#report .hero'); i++) await wait(100); await wait(200);
  const row = n => { const r = [...d.querySelectorAll('#report table.stack tr')].find(t => (t.querySelector('td,th') || { textContent: '' }).textContent.trim().startsWith(n)); return r ? r.textContent.replace(/\s+/g, ' ').trim() : ''; };
  const out = { errs, v: k => $('f-' + k) ? $('f-' + k).value : null, row, rep: (d.querySelector('#report .rep') || { textContent: '' }).textContent, kpi: [...d.querySelectorAll('#report .kpi')].map(x => x.textContent).find(t => /ציון/.test(t)) || '', verdict: (d.querySelector('#report .verdict') || { textContent: '' }).textContent, src: $('srcList').textContent, why: [...d.querySelectorAll('#report .why li')].map(x => x.textContent).join(' ') }; return out;
}
(async () => {
  const errs = [], w = page({ errs }).window; await wait(100);
  const due = w.eval('edDueOf'), own = w.eval('niOwn'), yrs = w.eval('edYears');
  // חוב שנפרע בשנה הקרובה
  ok(due({ ltdCur: 1596.9, std: 1596.9, bsDebt: 1637.4, bsCurAmt: 1596.9 }) === 1596.9, 'same debt in two lines is counted once (Lumentum)', due({ ltdCur: 1596.9, std: 1596.9, bsDebt: 1637.4, bsCurAmt: 1596.9 }));
  ok(due({ std: 80.3, bsDebt: 80.3, bsCurAmt: 80.3 }) === 80.3, 'only short loans: not dropped (Natera)'); ok(due({ ltdCur: 1200, std: 1299, bsDebt: 6500, bsCurAmt: 1299 }) === 1299, 'the balance sheet current part already holds both (Applied Materials)');
  ok(due({ ltdCur: 100, std: 40 }) === 140, 'two different lines are added'); ok(due({ curM: 6708, ltdCur: 6708, bsDebt: 21373, bsCurAmt: 21373 }) === 6708, 'a table that shows all debt as current is not used (CoreWeave)');
  ok(due({ curM: 0, ltdCur: 522.9, bsCurAmt: 522.9, bsLease: true }) === 522.9, 'zero in the maturity table does not hide the current part'); ok(due({ ltdNc: 500 }) === null, 'no data: unknown, not zero'); ok(due({ curM: 0 }) === 0, 'reported zero is zero');
  // רווח של בעלי המניות הרגילות
  ok(own({ ni: 496, niA: -54.8 }) === -54.8 && own({ ni: 4357, niA: 984 }) === 984 && own({ ni: 4152, niA: 2204 }) === 2204, 'loss, large minority, no earnings per share'); ok(own({ ni: 1054, niA: 1043, eps: 2.92, sh: 338e6 }) === 1054, 'small gap or diluted effects: no change (Brown & Brown)');
  { const y = yrs({ years: [{ end: '2025-12-31', ni: 178.3, niF: 525.9, eps: 2, sh: 6e7 }] })[0]; ok(y.ni === 178.3 && y.niC === 525.9, 'cash flow is compared with the profit of the whole group', y); }
  ok(!errs.length, 'no page errors', errs);
  // ספק שנותן את הרווח לפני התיקון, ומאגר שמראה הפסד לבעלי המניות הרגילות
  let r = await analyze('ZZZ', edOf({}, { ni: 496, niA: -54.8, eps: -0.55 }), [496, 100], [60, 80, 100]);
  ok(+r.v('niTTM') === -54.8, 'provider profit is corrected too', r.v('niTTM')); ok(/בעלי מיעוט או למניות בכורה/.test(r.src), 'and the source list says so', r.src.slice(0, 300)); ok(+r.v('profitYears') === 0, 'a year of loss to common holders is not a profitable year', r.v('profitYears')); ok(!r.errs.length, 'no errors', r.errs);
  r = await analyze('ZZZ', edOf({}, { ni: 496, niA: -54.8, eps: -0.55 }), [-54.8, 100], [60, 80, 100]); ok(+r.v('niTTM') === -54.8, 'provider that already gives the common profit is not corrected twice', r.v('niTTM'));
  r = await analyze('ZZZ', edOf({}, {}), [100], [110, 120, 130]); ok(+r.v('niTTM') === 100, 'no gap, no change');
  // חברת צמיחה מפסידה בלי הפסדים צפויים, שהמזומן שלה לא מכסה את החוב שנפרע
  r = await analyze('ZZZ', edOf({ ni: -50, eps: -0.5 }, { ltdCur: 160 }), [-50], [40, 80, 120]); ok(/לא מכסה את החוב שנפרע בשנה/.test(r.row('מזומן עד הרווח')), 'debt due is over the cash: fails even with no expected losses', r.row('מזומן עד הרווח')); ok(+r.v('debtDue') === 160, 'debt due from the filings', r.v('debtDue'));
  r = await analyze('ZZZ', edOf({ ni: -50, eps: -0.5 }, { ltdCur: 60 }), [-50], [40, 80, 120]); ok(/אין הפסדים צפויים/.test(r.row('מזומן עד הרווח')) && !/לא מכסה/.test(r.row('מזומן עד הרווח')), 'cash covers the debt due: passes', r.row('מזומן עד הרווח'));
  // זרוע מימון (הכלל של 0.9.35), על נתונים מומצאים
  r = await analyze('CAT', edOf({}, {}), [100], [110, 120, 130]); ok(/זרוע מימון/.test(r.row('חוב')) && /זרוע מימון/.test(r.why), 'finance arm, profitable: debt is not checked, and it says so', [r.row('חוב'), r.why]);
  r = await analyze('CAT', edOf({}, { ni: -100, eps: -1 }), [-100, 100], [110, 120, 130]); ok(r.row('חוב') && !/זרוע מימון/.test(r.row('חוב')), 'finance arm with a loss: debt is checked', r.row('חוב'));
  // 0.9.41: כישלון בבדיקה חיונית חותך את הציון בחצי, ושורת הדוח האחרון והבא
  { const ed = edOf({ ni: -50, eps: -0.5 }, { ltdCur: 160 }); ed.rep = [['2025-09-30', 'Q', '2025-10-31'], ['2025-12-31', 'K', '2026-02-13'], ['2026-09-30', 'Q', '2026-10-30']]; r = await analyze('ZZZ', ed, [-50], [40, 80, 120]); const sc = Number((r.kpi.match(/ציון\s*(\d+)/) || [])[1]);
    ok(r.verdict === 'לא עומדת בכללים' && sc <= 50, 'failed a mandatory check: at most 50', [r.verdict, r.kpi]); { const full = Number((r.kpi.replace(/[\u2066-\u2069\u200e\u200f]/g, '').match(/חצי מ־\s*(\d+)/) || [])[1]); ok(full > sc && Math.round(full / 2) === sc, 'half of the full score, and says so', r.kpi); } ok(/הרבעון שנגמר ב־30\.9\.26, הוגש ב־30\.10\.26\. הבא צפוי בערך באמצע פברואר 2027/.test(r.rep.replace(/[\u2066-\u2069\u200e\u200f]/g, '')), 'last report and the next one', r.rep); ok(!r.errs.length, 'no errors', r.errs); }
  r = await analyze('ZZZ', edOf({}, {}), [100], [110, 120, 130]); ok(!/חצי מ/.test(r.kpi) && r.rep === '', 'no mandatory failure: full score. No dates: no line', [r.verdict, r.kpi, r.rep]);
  // האגף: חברה בלי נתונים רבעוניים, סימול עם נקודה, וקובץ פגום
  const x = (t, o) => ({ t, name: t, sec: 'Chems', V: 1, Q: 0.9, M: 0.8, s: 0.9, ...o }), snap = { list: { date: '2026-12-28', prices: '2026-11-30', scored: 5, pass: 2, top: [x('BRK.B'), x('AAA', { nq: 1 })] }, history: { start: '2026-12-28', cohorts: [] } }, e2 = [], p = page({ errs: e2, snap }).window; await wait(150);
  const S = p.SAP._state; S.ready = true; S.items['BRK-B'] = { t: 'BRK-B', hist: [{ at: '2026-12-28T10:00:00Z', verdict: 'גבולית', score: 80, vc: 'v-hold' }] }; p.document.dispatchEvent(new p.CustomEvent('sap:change'));
  const li = [...p.document.querySelectorAll('#topSec li')].map(q => q.textContent); ok(/גבולית, 80/.test(li[0]), 'saved analysis of a ticker with a dash is found', li[0]); ok(/נבדקה ודורגה רק לפי הדוח השנתי/.test(li[1]) && !/נבדקה רק/.test(li[0]), 'a company without quarterly data is marked', li);
  ok(/ארבעת הרבעונים האחרונים/.test(p.document.querySelector('#topSec details').textContent), 'explanation mentions the last four quarters');
  let bad = ''; await p.__open({ it: 1e9, salt: 'AA==', iv: 'AA==', ct: 'AA==' }, 'k').catch(e => { bad = e.message; }); ok(bad === 'bad file', 'a broken file cannot hang the page', bad); ok(!e2.length, 'no errors in the section', e2);
  console.log(`v0938 tests: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
