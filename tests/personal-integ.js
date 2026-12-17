const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const assert = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok  ', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errs = [];
function fmp(state) {
  return async url => {
    const u = new URL(url); const ep = u.pathname.replace('/stable/', ''); const per = u.searchParams.get('period');
    const sym = u.searchParams.get('symbol');
    const J = b => ({ ok: true, status: 200, json: async () => b });
    if (ep === 'search-symbol' || ep === 'search-name') return J([{ symbol: sym || 'AAPL', name: 'Apple Inc.' }]);
    if (ep === 'profile') return J([{ symbol: 'AAPL', companyName: 'Apple Inc.', price: state.price, marketCap: state.price * 15000e6, sector: 'Technology', industry: 'Consumer Electronics', country: 'US', lastDividend: 1.0 }]);
    if (ep === 'income-statement' && per === 'quarter') return J([0,1,2,3,4,5,6,7].map(i => ({ date: `2026-${String(9 - i).padStart(2,'0')}-27`, revenue: 100e9, netIncome: 26e9, operatingIncome: 31e9 })));
    if (ep === 'income-statement') return J([2025,2024,2023,2022,2021].map((y, i) => ({ date: `${y}-09-27`, fiscalYear: String(y), revenue: (416 - i * 20) * 1e9, netIncome: (112 - i * 5) * 1e9, operatingIncome: (133 - i * 5) * 1e9, weightedAverageShsOutDil: (15000 + i * 300) * 1e6 })));
    if (ep === 'balance-sheet-statement') return J([0,1,2].map(i => ({ date: `${2025 - i}-09-27`, cashAndShortTermInvestments: 60e9, totalDebt: 100e9, goodwill: 0, totalAssets: 360e9, totalStockholdersEquity: 70e9 })));
    if (ep === 'analyst-estimates') return J([2026,2027,2028,2029].map((y, i) => ({ date: `${y}-09-27`, revenueAvg: (440 + i * 25) * 1e9, netIncomeAvg: (125 + i * 10) * 1e9, epsAvg: state.eps + i * 0.7 })));
    return { ok: true, status: 200, json: async () => [] };
  };
}
async function page(store, state, url = 'https://neriatsaf.github.io/stock-analyze/') {
  const vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/navigation|scrollIntoView|getContext/i.test(String(e.message))) errs.push(String(e.message)); });
  const dom = new JSDOM(html, { url, runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
    for (const [k, v] of Object.entries(store)) w.localStorage.setItem(k, v);
    w.fetch = fmp(state); w.Element.prototype.scrollIntoView = () => {}; w.scrollTo = () => {};
    w.navigator.clipboard = { writeText: async t => { w.clip = t; } };
  } });
  await sleep(300);
  return dom.window;
}
async function analyze(w, t) {
  w.document.getElementById('q').value = t;
  w.document.getElementById('goForm').requestSubmit();
  for (let i = 0; i < 80; i++) { await sleep(100); if (!w.document.getElementById('goBtn').hidden && /נאספו|נכשלה|לא/.test(w.document.getElementById('goMsg').textContent)) break; }
  await sleep(200);
}
(async () => {
  let w = await page({ 'sa.key.fmp': 'TESTKEY123', 'sa.prov': 'fmp' }, { price: 190, eps: 8 });
  const P = () => w.document.getElementById('sapPanel');
  assert(P() && /המעקב שלי/.test(P().textContent), 'panel in real page');
  assert(P().previousElementSibling && P().previousElementSibling.id === 'report', 'panel right after report');
  await analyze(w, 'AAPL');
  console.log('   msg:', w.document.getElementById('goMsg').textContent.slice(0, 90));
  const st = w.SAP._state;
  assert(st.items.AAPL && st.items.AAPL.hist.length === 1, 'analysis saved');
  const r = st.items.AAPL && st.items.AAPL.hist[0];
  console.log('   rec:', JSON.stringify(r));
  assert(r && r.verdict && r.price === 190 && r.fair > 0 && /^\d+\.\d+\.\d+$/.test(r.ver) && r.src === 'prov', 'record fields');
  const bar = () => w.document.querySelector('#report .sap-bar');
  assert(bar() && /הוספה לרשימת המעקב/.test(bar().textContent), 'bar in real report');
  // manual edit -> run() re-renders; bar must survive, history unchanged
  const f = w.document.getElementById('f-price'); f.value = '150'; f.dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(100);
  assert(bar(), 'bar survives re-render');
  assert(st.items.AAPL.hist.length === 1 && st.items.AAPL.hist[0].price === 190, 'manual edit not saved');
  bar().querySelector('[data-sap="watch"]').click(); await sleep(50);
  assert(st.items.AAPL.watch, 'watch from real report');
  const saved = w.localStorage.getItem('sa4.personal');
  // next day, price dropped
  const old = JSON.parse(saved); old.items.AAPL.hist[0].at = new Date(Date.now() - 2 * 86400e3).toISOString();
  let w2 = await page({ 'sa.key.fmp': 'TESTKEY123', 'sa.prov': 'fmp', 'sa4.personal': JSON.stringify(old) }, { price: 150, eps: 8 });
  assert(/AAPL/.test(w2.document.getElementById('sapPanel').textContent), 'watchlist after reload');
  w2.document.querySelector('#sapPanel [data-sap="again"][data-t="AAPL"]').click();
  for (let i = 0; i < 80; i++) { await sleep(100); if (w2.SAP._state.items.AAPL.hist.length === 2) break; }
  await sleep(200);
  assert(w2.SAP._state.items.AAPL.hist.length === 2, 'reanalysis adds history');
  const b2 = w2.document.querySelector('#report .sap-bar');
  console.log('   diff:', b2 && b2.querySelector('.sap-diff') && b2.querySelector('.sap-diff').textContent);
  assert(b2 && /בניתוח הקודם/.test(b2.textContent) && /המחיר ירד/.test(b2.textContent), 'diff shown in real report');
  // deep link
  let w3 = await page({ 'sa.key.fmp': 'TESTKEY123', 'sa.prov': 'fmp' }, { price: 190, eps: 8 }, 'https://neriatsaf.github.io/stock-analyze/?t=AAPL');
  for (let i = 0; i < 80; i++) { await sleep(100); if (w3.SAP._state.items.AAPL) break; }
  assert(w3.SAP._state.items.AAPL, 'deep link analyzes');
  // claude page without db: works with memory/local
  let w4 = await page({}, { price: 190, eps: 8 }, 'https://claude.example/');
  assert(w4.document.getElementById('sapPanel'), 'loads without key');
  assert(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  console.log(process.exitCode ? 'SOME FAILED' : 'ALL PASSED');
  process.exit();
})().catch(e => { console.log('ERROR', e); process.exit(1); });
