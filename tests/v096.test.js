// בדיקות לגרסה 0.9.6: היסטוריה מלאה. כל ניתוח נשמר עם התוצאה המלאה, ונפתח כפי שהיה, בלי חיפוש חדש.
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
  // 1. ניתוח חדש נשמר עם התוצאה המלאה, ובדף בקלוד אחרי שהתשובות הגיעו
  let p = await page({ ans: t => answers(t, { aiSafe: { a: 'no', sure: 'high', why: 'מתחרה חדש מחליף את המוצר המרכזי' } }), deep: true });
  await analyze(p, 'AAA'); await wait(400);
  ok(!p.errs.length, 'no errors', p.errs);
  let it = items(p).AAA, r = it && it.hist[it.hist.length - 1];
  ok(r && r.full && fullKeys(p).includes('sa4.full.' + r.full), 'run saved with full details', { r, keys: fullKeys(p) });
  const shown = p.d.querySelector('#report .verdict').textContent;
  ok(r && r.verdict === shown, 'saved verdict includes the business answers', [r && r.verdict, shown]);
  const snap = JSON.parse(p.w.localStorage.getItem('sa4.full.' + r.full));
  ok(/מתחרה חדש מחליף/.test(snap.html), 'saved details include the check evidence');
  ok(/ניתוח כתוב שנשמר עם התוצאה/.test(snap.html), 'saved details include Claude written analysis');
  ok(!/<button/.test(snap.html) && !/sap-bar/.test(snap.html), 'saved details have no buttons or watch bar');
  ok(snap.src && snap.srcN > 0, 'saved details include the sources');
  ok(snap.html.length < 80000, 'one saved run stays small', snap.html.length);

  // 2. פתיחה של ניתוח שמור: בלי חיפוש, עם תאריך, וחזרה
  await openHist(p);
  ok(runBtns(p).length === 1 && /AAA/.test(p.d.getElementById('sapHist').textContent), 'history dialog lists the run');
  const before = { s: p.calls.sample, f: p.calls.fetch }, liveHTML = p.d.getElementById('report').innerHTML;
  runBtns(p)[0].click(); await wait(80);
  let rep = p.d.getElementById('report');
  ok(/ניתוח שמור/.test(rep.textContent) && /0\.9\.6|גרסה/.test(rep.textContent), 'saved run shows it is saved, with version', rep.textContent.slice(0, 200));
  ok(rep.querySelector('.verdict').textContent === shown && /מתחרה חדש מחליף/.test(rep.textContent), 'saved run shows its verdict and evidence');
  ok(p.calls.sample === before.s && p.calls.fetch === before.f, 'opening a saved run makes no new search', [p.calls, before]);
  ok(p.d.body.classList.contains('sap-viewing') && p.d.getElementById('srcList').children.length > 0, 'saved view with its sources');
  p.d.querySelector('#report [data-sap="closeSaved"]').click(); await wait(30);
  ok(p.d.getElementById('report').innerHTML === liveHTML && !p.d.body.classList.contains('sap-viewing'), 'back returns to the live result');
  runBtns(p)[0].click(); await wait(80);
  p.d.querySelector('#report [data-sap="again"]').click(); await wait(700);
  ok(p.calls.sample > before.s && !/ניתוח שמור/.test(p.d.getElementById('report').textContent), 'run again makes a fresh analysis');

  // 3. ניתוחים מגרסה קודמת: כל המניות ברשימה, לא רק עשר, ומה שנשמר אז מוצג עם הסבר
  const seed = {}; for (let i = 0; i < 13; i++) seed['T' + i] = { t: 'T' + i, name: 'Old ' + i, watch: i === 0, hist: [oldRec(i), oldRec(i + 50, { verdict: 'עומדת בכללים', vc: 'v-buy' })] };
  p = await page({ seed: { 'sa4.personal': { v: 1, items: seed } } });
  await openHist(p);
  ok(p.d.querySelectorAll('#sapHist .sap-hs').length === 13 && runBtns(p).length === 26, 'history shows every run of every stock', [p.d.querySelectorAll('#sapHist .sap-hs').length, runBtns(p).length]);
  ok(/בלי פרטים/.test(p.d.getElementById('sapHist').textContent) && /ציון/.test(p.d.getElementById('sapHist').textContent) && /(מהשווי|שווה לשווי)/.test(p.d.getElementById('sapHist').textContent), 'rows show score, price against value and missing details');
  runBtns(p)[0].click(); await wait(60);
  rep = p.d.getElementById('report');
  ok(/נשמרו רק המספרים העיקריים/.test(rep.textContent) && rep.querySelector('.verdict') && /\$/.test(rep.textContent), 'old run shows its saved figures and says details were not saved', rep.textContent.slice(0, 300));
  ok(p.calls.sample === 0 && p.calls.fetch === 0, 'old run opens without any search');

  // 4. ניתוח ישן נפתח עם המסקנה שנשמרה, גם אם הכללים השתנו מאז. תוכן לא בטוח מנוקה
  const fake = '<div class="hero"><div><h2>Zed</h2></div><span class="verdict v-out">לא עומדת בכללים</span></div><p onclick="alert(1)">נשמר בגרסה ישנה</p><script>window.hacked=1</script><a href="javascript:alert(1)">x</a><img src=x onerror="window.hacked=2">';
  p = await page({ seed: { 'sa4.personal': { v: 1, items: { ZED: { t: 'ZED', name: 'Zed', watch: false, hist: [oldRec(1, { verdict: 'לא עומדת בכללים', vc: 'v-out', full: 'ZED_x', ver: '0.9.0' })] } } }, 'sa4.full.ZED_x': { v: 1, html: fake, src: '<li>מקור ישן</li>' } } });
  await openHist(p); runBtns(p)[0].click(); await wait(60);
  rep = p.d.getElementById('report');
  ok(rep.querySelector('.verdict').textContent === 'לא עומדת בכללים' && /0\.9\.0/.test(rep.textContent), 'old version run keeps its own verdict');
  ok(!p.w.hacked && !rep.querySelector('script') && !rep.querySelector('[onclick]') && !rep.querySelector('[onerror]') && !/javascript:/.test(rep.innerHTML), 'saved content is cleaned', rep.innerHTML.slice(0, 400));
  // פרטים שנמחקו כדי לפנות מקום
  p = await page({ seed: { 'sa4.personal': { v: 1, items: { GON: { t: 'GON', name: 'Gone', watch: false, hist: [oldRec(1, { gone: 1 })] } } } } });
  await openHist(p); runBtns(p)[0].click(); await wait(60);
  ok(/נמחקו כדי לפנות מקום/.test(p.d.getElementById('report').textContent), 'pruned run says why');

  // 5. תקרה: רק 60 ניתוחים אחרונים עם פרטים מלאים. המספרים העיקריים של הישנים נשארים
  const big = {}, store = {};
  for (let i = 0; i < 60; i++) { const t = 'B' + i; big[t] = { t, name: t, watch: i === 5, hist: [oldRec(i, { full: t + '_f' })] }; store['sa4.full.' + t + '_f'] = { v: 1, html: '<div class="hero"><span class="verdict">ישן</span></div>' }; }
  p = await page({ seed: Object.assign({ 'sa4.personal': { v: 1, items: big } }, store) });
  await analyze(p, 'NEW'); await wait(300);
  const its = items(p);
  ok(fullKeys(p).length === 60 && !fullKeys(p).includes('sa4.full.B0_f') && fullKeys(p).some(k => k.startsWith('sa4.full.NEW_')), 'oldest details pruned, newest kept', fullKeys(p).length);
  ok(Object.keys(its).length === 61 && its.B0.hist.length === 1 && its.B0.hist[0].gone === 1 && !its.B0.hist[0].full, 'pruned run keeps its main figures');
  ok(its.B5.watch === true, 'watchlist kept');

  // 6. מקום שנגמר בדפדפן: מפנים פרטים ישנים ומנסים שוב. אם עדיין אין מקום, נשמרים המספרים העיקריים
  p = await page({ seed: Object.assign({ 'sa4.personal': { v: 1, items: JSON.parse(JSON.stringify(big)) } }, store), failFull: 1 });
  await analyze(p, 'NEW'); await wait(300);
  let n = items(p).NEW, nr = n && n.hist[n.hist.length - 1];
  ok(nr && nr.full && fullKeys(p).length <= 51, 'quota: freed old details and saved the new one', [nr, fullKeys(p).length]);
  p = await page({ seed: { 'sa4.personal': { v: 1, items: { W: { t: 'W', name: 'W', watch: true, hist: [oldRec(1)] } } } }, failAllFull: true });
  await analyze(p, 'NEW'); await wait(300);
  n = items(p).NEW; nr = n && n.hist[n.hist.length - 1];
  ok(nr && !nr.full && nr.miss === 1 && items(p).W.watch, 'no room at all: summary saved, watchlist intact', [nr]);
  await openHist(p); runBtns(p)[0].click(); await wait(60);
  ok(/לא היה מקום לשמור/.test(p.d.getElementById('report').textContent), 'no-room run says so');

  // 7. הורדת ההיסטוריה עדיין עובדת
  p = await page({ seed: { 'sa4.personal': { v: 1, items: seed } } });
  p.d.querySelector('#sapMore [data-sap="csv"]').click(); await wait(80);
  ok(p.w.clip && p.w.clip.split('\n').length === 27, 'export lists every run', p.w.clip && p.w.clip.split('\n').length);
  // מחיקת הכול מוחקת גם את הפרטים
  p = await page({ seed: { 'sa4.personal': { v: 1, items: { ZED: { t: 'ZED', name: 'Zed', watch: false, hist: [oldRec(1, { full: 'ZED_x' })] } } }, 'sa4.full.ZED_x': { v: 1, html: '<p>x</p>' } } });
  const clr = () => p.d.querySelector('#sapMore [data-sap="clear"]').click();
  clr(); await wait(20); clr(); await wait(60);
  ok(!fullKeys(p).length && !Object.keys(items(p)).length, 'clear all removes details too');

  console.log(`v096 tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
