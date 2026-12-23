// בדיקה לפני שימוש: מפתחות ישנים, הבהרה, עצירה, ייצוא, שמירה בעמוד שבקלוד, רוחב טלפון
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync(process.env.SA_HTML, 'utf8');
const assert = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok  ', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errs = [];
const integ = fs.readFileSync(__dirname + '/personal-integ.js', 'utf8');
const fmp = eval('(' + integ.slice(integ.indexOf('function fmp'), integ.indexOf('async function page')) + ')');
const numbers = { ticker: 'MSFT', name: 'Microsoft', sector: 'other', sectorName: 'Information Technology', reportingCurrency: 'USD', fy1End: '2027-06-30',
  sectorPE: { value: 29.4 }, analysts: { rating: 'buy', count: 10, strongBuy: 3, buy: 5, hold: 2, sell: 0, strongSell: 0, target: 560 },
  history: [2022, 2023, 2024, 2025, 2026].map((y, i) => ({ year: y, fiscalYearEnd: y + '-06-30', revenue: 200000 + i * 30000, netIncome: 70000 + i * 12000 })),
  fields: { name: { value: 'Microsoft Corp' }, country: { value: 'us' }, productRevenue: { value: 'yes' }, biotech: { value: 'no' }, price: { value: 480 }, shares: { value: 7430 }, marketCap: { value: 3.57e12 },
    cash: { value: 75000 }, debt: { value: 60000 }, ni1: { value: 130000 }, ni2: { value: 150000 }, eps1: { value: 17.5 }, eps2: { value: 20.2 }, rev2: { value: 360000 }, niTTM: { value: 110000 }, revTTM: { value: 300000 } } };
function claudeFake(dbStore) {
  const db = { collection: p => ({ get: async () => ({ docs: Object.entries(dbStore).filter(([k]) => k.startsWith(p + '/') && k.split('/').length === p.split('/').length + 1).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }) }),
    doc: p => ({ set: async v => { dbStore[p] = JSON.parse(JSON.stringify(v)); }, get: async () => ({ exists: p in dbStore, data: () => dbStore[p] }), delete: async () => { delete dbStore[p]; } }) };
  const user = { id: async () => 'u1' };
  const sample = { limits: async () => ({ webSearch: true }), json: async p => /judge EVERY/i.test(p) ? { ticker: 'MSFT', answers: {} } : (/written analysis|deep/i.test(p) ? { sections: [] } : numbers) };
  return { use: async n => ({ db, user, sample, downloads: { save: async o => { globalThis.saved = o; } } })[n] || null };
}
async function page(store, opts = {}) {
  const vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/navigation|scrollIntoView|getContext/i.test(String(e.message))) errs.push(String(e.message)); });
  vc.on('error', e => errs.push('console.error ' + String(e && e.message || e)));
  const dom = new JSDOM(html, { url: 'https://neriatsaf.github.io/stock-analyze/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
    for (const [k, v] of Object.entries(store)) w.localStorage.setItem(k, v);
    w.fetch = fmp({ price: 190, eps: 8 }); w.Element.prototype.scrollIntoView = () => {}; w.scrollTo = () => {};
    w.navigator.clipboard = { writeText: async t => { w.clip = t; } };
    if (opts.claude) w.claude = opts.claude;
  } });
  await sleep(400); return dom.window;
}
async function analyze(w, t, ms = 8000) {
  const d = w.document; d.getElementById('q').value = t; d.getElementById('goForm').requestSubmit();
  for (let i = 0; i < ms / 100; i++) { await sleep(100); if (d.querySelector('#report .verdict')) break; }
  await sleep(300);
}
(async () => {
  // 1. מפתחות שנשמרו בגרסה 0.6.x
  let w = await page({ 'sa.key.fmp': 'OLDFMPKEY1234567890ab', 'sa.key.av': 'OLDAVKEY1234567', 'sa.prov': 'fmp' });
  let d = w.document;
  assert(/נשמר|שמור/.test(d.getElementById('keySaved').textContent), 'saved keys from 0.6.x recognized: ' + d.getElementById('keySaved').textContent.trim().slice(0, 60));
  assert(d.getElementById('stopBtn') || d.querySelector('[id*=stop]'), 'stop button present');
  await analyze(w, 'AAPL');
  assert(d.querySelector('#report .verdict'), 'analysis ran with old keys: ' + (d.querySelector('#report .verdict') || {}).textContent);
  assert(d.querySelectorAll('#report .disc').length === 1 && /לא ייעוץ השקעות/.test(d.querySelector('#report .disc').textContent), 'one disclaimer in the result');
  assert(d.querySelectorAll('#report .scen > div').length === 3, 'fair-value range shown as three scenarios');
  // 2. הוספה, ייצוא
  const add = d.querySelector('[data-sap="watch"], .sap-bar button'); if (add) add.click(); await sleep(50);
  let csv = null; const OB = w.Blob; w.Blob = function (p, o) { csv = p.join(''); return new OB(p, o); }; w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {}; w.HTMLAnchorElement.prototype.click = function () {};
  const P = d.getElementById('sapPanel'); assert(P && /AAPL/.test(P.textContent), 'watchlist shows AAPL');
  d.querySelector('[data-sap="csv"]').click(); await sleep(50);
  assert(csv && /AAPL/.test(csv), 'export to spreadsheet');
  // 3. נתונים ישנים/שבורים בזיכרון הדפדפן
  w = await page({ 'sa.key.fmp': 'OLDFMPKEY1234567890ab', 'sa4.personal': '{not json', 'sa.prov': 'fmp' });
  assert(w.document.getElementById('sapPanel'), 'broken saved list does not break page');
  await analyze(w, 'AAPL'); assert(w.document.querySelector('#report .verdict'), 'analysis works after broken list');
  // 4. העמוד בקלוד: שמירה בין כניסות
  const store = {};
  w = await page({}, { claude: claudeFake(store) }); await sleep(300);
  await analyze(w, 'MSFT', 15000);
  const v = w.document.querySelector('#report .verdict'); assert(v, 'Claude page analysis: ' + (v || {}).textContent);
  await sleep(300);
  assert(Object.keys(store).some(k => /^data\/users\/u1\/MSFT$/.test(k)), 'saved to private db doc: ' + Object.keys(store).join(','));
  w = await page({}, { claude: claudeFake(store) }); await sleep(800);
  assert(/MSFT/.test((w.document.getElementById('sapQuick') || {}).textContent || ''), 'history back after reopening Claude page');
  assert(Object.keys(store).some(k => /^data\/users\/u1\/lists\/runs\/MSFT_/.test(k)), 'full result saved in private db: ' + Object.keys(store).join(','));
  w.document.querySelector('#sapMore [data-sap="history"]').click(); await sleep(50);
  assert(/MSFT/.test((w.document.getElementById('sapHist') || {}).textContent || ''), 'history dialog lists the Claude run');
  w.document.querySelector('#sapHist [data-sap="open"]').click(); await sleep(100);
  assert(/ניתוח שמור/.test(w.document.getElementById('report').textContent) && w.document.querySelector('#report .verdict'), 'saved Claude run opens in full after reopening');
  const P2 = w.document.getElementById('sapPanel'); const c2 = P2 && w.document.querySelector('[data-sap="csv"]');
  if (c2) { c2.click(); await sleep(100); assert(globalThis.saved && /MSFT/.test(String(globalThis.saved.data)), 'export via downloads on Claude page'); }
  // 5. רוחב טלפון: אין רוחב קבוע גדול מ־360 פיקסלים
  const css = html.match(/<style[^>]*>([\s\S]*?)<\/style>/g).join('\n');
  const wide = [...css.matchAll(/([^{};]*)\{([^}]*)\}/g)].flatMap(m => [...m[2].matchAll(/(?:^|;)\s*(?:min-)?width:\s*(\d+)px/g)].filter(x => +x[1] > 360 && !/\.sect\b/.test(m[1])).map(x => m[1].trim() + ' ' + x[1]));  // .sect sits in a horizontal-scroll box in settings
  assert(!wide.length, 'no fixed width over 360px in CSS ' + wide.join(','));
  assert(/name="viewport"[^>]*width=device-width/.test(html), 'viewport meta');
  assert(!errs.length, 'no page errors ' + errs.slice(0, 4).join(' | '));
  console.log(process.exitCode ? 'SOME FAILED' : 'PRETEST PASSED');
})().catch(e => { console.log('ERROR', e); process.exit(1); });
