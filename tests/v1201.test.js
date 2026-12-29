// בדיקות לגרסה 1.2.0, על נתונים מומצאים: חישוב לפי ארבעת הרבעונים האחרונים מהדוחות, ומספרים לכל שנה בגרף. הרצה: SA_HTML=path node v1201.test.js
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.env.SA_HTML, 'utf8').replace(/const TOP_SNAP = \{.*\};/, 'const TOP_SNAP = null;').replace(/\nconst lossNow = /, '\nwindow.__in = c => eval(c);\nconst lossNow = ');
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, x !== undefined ? JSON.stringify(x).slice(0, 700) : ''); } };
const wait = ms => new Promise(r => setTimeout(r, ms)), NOW = Date.parse('2026-12-29T09:00:00Z'), YS = [2021, 2022, 2023, 2024, 2025], m = v => v * 1e6;
const Y0 = { rev: 1000, ni: 100, ocf: 150, capex: 20, sbc: 5, dna: 30 }, copy = x => JSON.parse(JSON.stringify(x));
const prov = (o = {}) => { const L = { ...Y0, ...o }; return { profile: [{ companyName: 'Zed Corp', price: 50, marketCap: 5e9, country: 'US', sector: o.sector || 'Technology', industry: o.industry || 'Software - Application' }],
  'income-statement': YS.slice().reverse().map((y, i) => ({ date: `${y}-12-31`, fiscalYear: `${y}`, reportedCurrency: 'USD', revenue: m(i ? 1000 - i * 60 : L.rev), netIncome: m(i ? 100 : L.ni), operatingIncome: m(140), interestExpense: m(10), epsDiluted: 1, weightedAverageShsOutDil: 1e8 })),
  'balance-sheet-statement': YS.slice().reverse().map(y => ({ date: `${y}-12-31`, cashAndShortTermInvestments: m(100), totalDebt: m(200), totalStockholdersEquity: m(500), totalAssets: m(1000), totalCurrentAssets: m(300), totalCurrentLiabilities: m(150) })),
  'cash-flow-statement': YS.slice().reverse().map((y, i) => ({ date: `${y}-12-31`, operatingCashFlow: m(i ? 150 : L.ocf), capitalExpenditure: m(i ? -20 : -L.capex), netIncome: m(i ? 100 : L.ni), stockBasedCompensation: m(L.sbc), depreciationAndAmortization: m(L.dna) })),
  'analyst-estimates': (o.est || [220, 240, 260, 280]).map((v, i) => ({ date: `${2026 + i}-12-31`, netIncomeAvg: m(v), epsAvg: v / 100, revenueAvg: m(1500 + 100 * i) })), ...(o.x || {}) }; };
const Q = { end: '2026-09-30', filed: '2026-11-05', rev: 1400, revP: 950, ni: 200, ocf: 280, capex: 40, opInc: 260, intExp: 10, sbc: 8, dna: 36, eq: 620, ltdNc: 150, ltdCur: 0, cash: 210, curA: 500, curL: 200, assets: 1060 };
const edgar = (q = Q, y = {}) => ({ t: 'ZZZ', cik: 1, sic: 7372, upd: '2026-12-29', unit: 'USD millions', years: YS.map((e, i) => ({ end: `${e}-12-31`, rev: 1000 - (4 - i) * 60, ni: 100, ocf: 150, capex: 20, opInc: 140, intExp: 10, sbc: 5, dna: 30, eq: 500, ltdNc: 180, ltdCur: 20, cash: 100, curA: 300, curL: 150, assets: 1000, sh: 1e8, eps: 1, ...(i === 4 ? y : {}) })), ...(q ? { q } : {}), rep: [['2025-12-31', 'K', '2026-02-10'], ['2026-09-30', 'Q', '2026-11-05']] });
async function run(F, E) {
  const errs = []; const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', beforeParse(w) {
    w.addEventListener('error', e => errs.push(e.message)); const RD = w.Date; class FD extends RD { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } } w.Date = FD;
    w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {}; w.localStorage.setItem('sa.key.fmp', 'fmpKEY1234fmpKEY1234igP5');
    w.fetch = async u => { u = String(u); if (/data\/edgar\/ZZZ/.test(u) && E) return { ok: true, status: 200, json: async () => copy(E) }; if (/data\//.test(u)) return { ok: false, status: 404, json: async () => ({}) }; const ep = (u.match(/stable\/([a-z-]+)/) || [])[1];
      return { ok: true, status: 200, json: async () => ep === 'search-symbol' ? [{ symbol: 'ZZZ', name: 'Zed Corp', exchange: 'NYSE', currency: 'USD' }] : /period=quarter/.test(u) ? F.quarter || [] : copy(F[ep] || []) }; }; } });
  const w = dom.window, d = w.document, $ = id => d.getElementById(id); await wait(100); $('q').value = 'ZZZ'; $('goForm').dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(700);
  const tx = s => [...d.querySelectorAll(s)].map(x => x.textContent.replace(/[\u2066-\u2069\u200e\u200f]/g, '').replace(/\s+/g, ' ').trim()).join(' | ');
  return { w, d, errs, tx, f: k => $('f-' + k).value, F: (...ks) => ks.map(k => $('f-' + k).value).join(), in: c => w.__in(c), rep: () => tx('#report .rep') };
}
const FLOW = ['revTTM', 'niTTM', 'fcfTTM', 'ocfTTM', 'sbcTTM', 'dnaTTM'], ANN = '1000,100,130,150,5,30', NEW = '1400,200,240,280,8,36';
(async () => {
  let r = await run(prov(), edgar()); ok(r.F(...FLOW) === NEW, 'all six from the last four quarters', r.F(...FLOW)); ok(r.f('revGrowth') === '47.4' && r.f('intCov') === '26', 'growth against the same four quarters a year before, interest cover from the same quarters', [r.f('revGrowth'), r.f('intCov')]);
  ok(r.F('cash', 'debt', 'curRatio') === '210,150,2.5' && /12 החודשים עד 30\.9\.26, והמזומן והחוב מאותו יום/.test(r.rep()), 'balance sheet of the quarter, and the screen says so', [r.F('cash', 'debt', 'curRatio'), r.rep()]);
  ok(r.f('profitYears') === '5' && r.f('fcfConv') === '130' && r.f('ocfConv') === '150' && r.f('marginAvg') !== '', 'averages and consecutive years stay on full years', r.F('profitYears', 'fcfConv', 'ocfConv', 'marginAvg'));
  ok(r.in('FCFNI') === 200 && r.f('revGrowth3y') === String(Math.round((Math.pow(1800 / 1400, 1 / 3.25) - 1) * 1000) / 10), 'cash flow and forecast growth are measured from the same quarters', [r.in('FCFNI'), r.f('revGrowth3y')]);
  { const rows = JSON.parse(r.d.querySelector('.cols-plot').dataset.cr); ok(rows.filter(x => !x.f).at(-1).y === '2025' && rows.filter(x => !x.f).at(-1).rev === 1000 && rows.filter(x => x.f)[0].y === '2026' && new Set(rows.map(x => x.y)).size === rows.length, 'the chart: full years, no year twice', rows); }
  ok(!r.errs.length, 'no errors', r.errs);
  const base = await run(prov(), edgar(null)); ok(base.F(...FLOW) === ANN && !/12 החודשים|הם של השנה/.test(base.rep()), 'no quarters (a foreign filer, or right after the annual report): as before', [base.F(...FLOW), base.rep()]);
  // חסר נתון: כל הקבוצה שלו מהדוח השנתי, וכתוב למה
  for (const [k, he] of [['rev', 'הכנסות'], ['ni', 'רווח']]) { const q = { ...Q }; delete q[k]; const x = await run(prov(), edgar(q)); ok(x.F(...FLOW, 'cash') === ANN + ',100' && x.rep().includes(`המספרים הם של השנה שנגמרה ב־31.12.25, כי ברבעונים חסר: ${he}.`), `missing ${k}: everything stays annual`, [x.F(...FLOW, 'cash'), x.rep()]); }
  for (const [k, he] of [['sbc', 'תגמול במניות'], ['capex', 'הוצאות השקעה'], ['dna', 'פחת'], ['ocf', 'תזרים מפעילות']]) { const q = { ...Q }; delete q[k]; const x = await run(prov(), edgar(q)); ok(x.F(...FLOW) === '1400,200,130,150,5,30' && x.in('FCFNI') === 100 && x.rep().includes('ההכנסות והרווח הם של 12 החודשים') && x.rep().includes(`התזרים הוא של השנה שנגמרה ב־31.12.25, כי ברבעונים חסר: ${he}.`), `missing ${k}: the whole cash flow stays annual, against the profit of the same year`, [x.F(...FLOW), x.in('FCFNI'), x.rep()]); }
  { const q = { ...Q }; delete q.dna; const E = edgar(q); E.sic = 6798; const x = await run(prov({ sector: 'Real Estate', industry: 'REIT - Diversified' }), E); ok(x.F(...FLOW) === ANN && x.f('ffoPS') === '1.3', 'a property trust: profit and depreciation from the same period', [x.F(...FLOW), x.f('ffoPS')]); }
  // הספק מודד אחרת
  for (const [n, o, re] of [['revenue', { rev: 1200 }, /ההכנסות או הרווח אצל הספק/], ['profit', { ni: 130 }, /ההכנסות או הרווח אצל הספק/]]) { const x = await run(prov(o), edgar()); ok(re.test(x.rep()) && x.f('revTTM') === String(o.rev || 1000), 'the provider measures ' + n + ' differently: stays annual', [x.F(...FLOW), x.rep()]); }
  { const x = await run(prov({ capex: 60 }), edgar()); ok(x.F('niTTM', 'fcfTTM') === '200,90' && /התזרים הוא של השנה שנגמרה ב־31\.12\.25, כי התזרים אצל הספק נמדד אחרת/.test(x.rep()), 'cash flow measured differently: stays annual', x.rep()); }
  { const x = await run(prov({ sbc: 10 }), edgar()); ok(x.f('sbcTTM') === '16', 'stock pay measured differently: the change is applied to the provider\'s number', x.f('sbcTTM')); }
  { const F = prov(); for (const k of ['income-statement', 'cash-flow-statement', 'balance-sheet-statement']) F[k].forEach((z, i) => { z.date = `${2026 - i}-06-30`; }); const x = await run(F, edgar()); ok(x.f('revTTM') === '1000' && /השנה האחרונה אצל הספק שונה/.test(x.rep()), 'the provider already has a newer year: quarters are not used', x.rep()); }
  // מאזן: רק כשאפשר לסמוך עליו
  for (const [n, q, y] of [['short-term investments not reported in the quarter', Q, { cash: 60, sti: 40 }], ['a debt line is missing in the quarter', (({ ltdCur, ...z }) => z)(Q), {}], ['the annual debt comes from another source', Q, { bsDebt: 260, bsOk: true, ltdNc: 230 }]]) { const x = await run(prov(), edgar(q, y)); ok(x.F('cash', 'debt').startsWith('100,') && x.f('niTTM') === '200' && !/מאותו יום/.test(x.rep()), 'balance stays annual: ' + n, [x.F('cash', 'debt', 'niTTM'), x.rep()]); }
  // חלק המיעוט יורד פעם אחת
  { const x = await run(prov(), edgar({ ...Q, niA: 150, niF: 210 }, { niA: 70, niF: 105 })); ok(x.f('niTTM') === '150' && x.in('FCFNI') === 210, 'the share of minority owners comes off once', [x.f('niTTM'), x.in('FCFNI')]); }
  // הפסד: בשנה הנוכחית נספר רק החלק שנשאר, כשהמזומן מסוף הרבעון
  { const L = { ni: -100, est: [-120, -40, 30, 60] }, y = { ni: -100 }, q = { ...Q, ni: -90 }, a = await run(prov(L), edgar(null, y)), b = await run(prov(L), edgar(q, y)), nd = x => x.in('derive(readData ? readData() : {})'); let na, nb; try { na = a.in('LAST.main.x.need'); nb = b.in('LAST.main.x.need'); } catch (e) { na = e.message; } ok(Math.round(na) === 160 && Math.round(nb) === 70, 'loss: only what is left of the year, when the cash is from the quarter', [na, nb]); ok(b.f('niTTM') === '-90' && b.f('cash') === '210', 'loss-making company', b.F('niTTM', 'cash')); }
  // הספק נתן רבעונים בעצמו: ההכנסות והרווח שלו נשארים, והתזרים של אותם רבעונים מהדוחות
  { const F = prov(); F.quarter = ['2026-09-30', '2026-06-30', '2026-03-31', '2025-12-31'].map(d => ({ date: d, revenue: m(351), netIncome: m(51) })); const x = await run(F, edgar()); ok(x.F('revTTM', 'niTTM', 'fcfTTM', 'sbcTTM') === '1404,204,240,8', 'the provider has quarters: its profit, and the cash flow of the same quarters', x.F('revTTM', 'niTTM', 'fcfTTM', 'sbcTTM')); }
  // חברה פיננסית: המאזן נשאר
  // חוב שצנח ברבעון בלי שההתחייבויות ירדו: תויג רק חלק ממנו, והמאזן נשאר שנתי. כשההתחייבויות ירדו איתו הוא נלקח
  { const x = await run(prov(), edgar({ ...Q, ltdNc: 40 })), y = await run(prov(), edgar({ ...Q, ltdNc: 40, assets: 980 })), z = await run(prov(), edgar({ ...Q, ltdNc: 180 })); ok(x.F('cash', 'debt') === '100,200' && y.F('cash', 'debt') === '210,40' && z.F('cash', 'debt') === '210,180', 'a fall in debt is believed only when the liabilities fall too, or the short part was repaid', [x, y, z].map(k => k.F('cash', 'debt'))); }
  // החוב מול הרווח של אותה תקופה: מאזן שנתי מול הרווח השנתי, ומאזן רבעוני מול הרבעונים
  { const J = x => JSON.parse(x.in("JSON.stringify(CHECKS.find(c=>c.id==='lev').run({d:readData(),type:'value',x:{}}))"));
    const noDebt = (({ ltdCur, ...z }) => z)(Q), big = { ltdNc: 480 };
    const P = () => { const f = prov(); f['balance-sheet-statement'].forEach(z => { z.totalDebt = 500e6; }); return f; };
    let x = await run(P(), edgar({ ...noDebt, ltdNc: 480 }, big)); ok(J(x).v === 'פי 4.0 לפי הדוח השנתי' && J(x).s === 'border', 'annual balance sheet: against the profit of that year', J(x));
    x = await run(P(), edgar({ ...Q, ltdNc: 480 }, big)); ok(J(x).v === 'פי 1.4' && J(x).s === 'pass', 'quarter balance sheet: against the last four quarters', J(x));
    x = await run(P(), edgar({ ...noDebt, ltdNc: 480, ni: -20 }, big)); ok(J(x).v === 'חוב בלי רווח' && J(x).s === 'fail', 'a loss in the last four quarters decides', J(x));
    x = await run(P(), edgar({ ...noDebt, ltdNc: 480 }, big)); x.in("setData({ niTTM: 400 })"); ok(J(x).v === 'פי 1.0', 'a number typed by hand is used', J(x)); }
  // סכומים חד־פעמיים גדולים שהדוח נותן להם שם: רק בבדיקת החוב, בשני הכיוונים, ורק כשהרווח הוא זה שבדוחות
  { const J = x => JSON.parse(x.in("JSON.stringify(CHECKS.find(c=>c.id==='lev').run({d:readData(),type:'value',x:{}}))")), q = { ...Q, cash: 100, ltdNc: 700 }, noDebt = (({ ltdCur, ...z }) => z)(q);
    const P = v => { const f = prov(); f['balance-sheet-statement'].forEach(z => { z.totalDebt = v * 1e6; }); return f; };
    let x = await run(P(200), edgar({ ...q, ni: -50, oo: [['rd', 316.5, 250]] })); ok(J(x).v === 'פי 3.0' && J(x).s === 'border' && J(x).note === 'בלי הוצאה חד־פעמית של 317 מיליון דולר (מחיקת מחקר שנרכש)' && x.f('niTTM') === '-50', 'a loss because of a write-off: checked by the profit without it, and the profit itself does not change', [J(x), x.f('niTTM')]);
    ok(/חוב.{0,40}317 מיליון דולר \(מחיקת מחקר שנרכש\)/.test(x.tx('#report li')), 'the line is on the screen', x.tx('#report li').slice(0, 600));
    x = await run(P(200), edgar({ ...q, ltdNc: 500, oo: [['disc', -120, -120], ['imp', 20, 20]] })); ok(J(x).v === 'פי 4.0' && J(x).note === 'בלי הוצאה חד־פעמית של 20 מיליון דולר (ירידת ערך) ובלי רווח חד־פעמי של 120 מיליון דולר (פעילות שהופסקה)', 'both directions', J(x));
    x = await run(P(200), edgar({ ...q, oo: [['sale', -300, -237]] })); ok(J(x).v === 'חוב בלי רווח' && J(x).s === 'fail' && /מכירת עסק/.test(J(x).note), 'profit only thanks to a sale: fails', J(x));
    x.in('setData({ niTTM: 400 })'); ok(J(x).v === 'פי 1.5' && !J(x).note, 'a number typed by hand is used as typed', J(x));
    x = await run(P(500), edgar({ ...noDebt, oo: [['sale', -300, -237]] }, { ltdNc: 480, oo: [['imp', 60, 60]] })); ok(J(x).v === 'פי 2.5 לפי הדוח השנתי' && /60 מיליון דולר \(ירידת ערך\)/.test(J(x).note), 'annual balance sheet: the one-off items of that year', J(x));
    x = await run(P(500), edgar(null, { ltdNc: 480, oo: [['imp', 60, 60]] })); ok(J(x).v === 'פי 2.5' && /ירידת ערך/.test(J(x).note), 'no quarters: the annual report', J(x));
    x = await run(P(200), edgar(q)); ok(J(x).v === 'פי 3.0' && !('note' in J(x) && J(x).note), 'nothing named in the filing: the reported profit', J(x)); }
  { const x = await run(prov({ sector: 'Financial Services', industry: 'Banks - Regional' }), edgar()); ok(x.f('niTTM') === '200' && x.f('cash') === '100', 'a bank: profit from the quarters, balance sheet as before', x.F('niTTM', 'cash')); }
  // הגרף: כל שנה במספרים
  { const svg = r.d.querySelector('.cols-plot svg'), t = c => [...svg.querySelectorAll(c)].map(x => x.textContent), n = svg.querySelectorAll('.c-y').length; ok(t('.c-tr').length === n && t('.c-tn').length + t('.c-tl').length === n && t('.c-tr').includes('$1.0B') && t('.c-tn').includes('$220M') && !svg.querySelector('.c-v'), 'revenue and profit of every year, forecasts too', [n, t('.c-t')]);
    const s = r.in("colsSVG([{ y: '2025', rev: 1200, ni: -12345 }, { y: '2026', rev: null, ni: 5, f: true }], 300)"); ok(/c-tl">-\$12B</.test(s) && /c-tr">—</.test(s), 'a loss and a missing number', s.slice(-900));
    const z = r.in("colsSVG([{ y: '2025', rev: 100, ni: 10 }, { y: '2026', rev: 200, ni: 20, f: true, ytd: { k: 2, rev: 90, ni: 9 } }], 300)"); ok(/c-v">\$90M \/ \$200M</.test(z) && /c-tr">\$200M</.test(z), 'a year in progress: what was reported stays above its column', z.length); }
  console.log(`v1201 tests: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
