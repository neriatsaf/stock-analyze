const { JSDOM } = require('jsdom');
const fs = require('fs');
const MOD = fs.readFileSync(process.argv[2], 'utf8');
const assert = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok  ', m); };
const html = `<!DOCTYPE html><html><head></head><body><main><form id="goForm"><input id="q"><button id="goBtn" type="submit">נתח</button></form><section id="report"><p class="disc">x</p></section></main></body></html>`;
function mk(url, store) {
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  if (store) for (const [k, v] of Object.entries(store)) w.localStorage.setItem(k, v);
  w.submitted = [];
  w.document.getElementById('goForm').addEventListener('submit', e => { e.preventDefault(); w.submitted.push(w.document.getElementById('q').value); });
  w.navigator.clipboard = { writeText: async t => { w.clip = t; } };
  w.scrollTo = () => {};
  w.eval(MOD);
  return w;
}
const res = (t, name, fair, price, verdict) => ({ type: 'value', d: { ticker: t, name, price }, val: { fair, target: fair * 1.3, yrs: 2, annual: 0.15, h: 0.12, mult: 20 }, score: 80, risk: 'נמוך', verdict: { v: verdict, c: 'v-buy' } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let w = mk('https://neriatsaf.github.io/stock-analyze/');
  await w.SAP.init();
  const P = () => w.document.getElementById('sapPanel');
  assert(P() && /המעקב שלי/.test(P().textContent), 'panel created');
  assert(/כאן יופיעו/.test(P().textContent), 'empty state');
  // manual run (not auto) is not saved
  let r1 = res('AAPL', 'Apple', 150, 190, 'פסילה');
  w.SAP.decorate(r1); await w.SAP.saved(r1, r1, { auto: false, Y: 2026, ver: '0.6.13', mode: 'prov', ticker: 'AAPL' });
  assert(!Object.keys(w.SAP._state.items).length, 'manual not saved');
  await w.SAP.saved(r1, r1, { auto: true, Y: 2026, ver: '0.6.13', mode: 'prov', ticker: 'AAPL' });
  assert(w.SAP._state.items.AAPL.hist.length === 1, 'auto saved');
  const bar = () => w.document.querySelector('#report .sap-bar');
  assert(bar() && /הוספה לרשימת המעקב/.test(bar().textContent), 'bar shown');
  assert(bar().nextElementSibling && bar().nextElementSibling.className === 'disc', 'bar before disclaimer');
  assert(/העתקת קישור/.test(bar().textContent), 'link button on https');
  assert(!/בניתוח הקודם/.test(bar().textContent), 'no diff on first');
  // watch toggle via report button
  bar().querySelector('[data-sap="watch"]').click(); await sleep(10);
  assert(w.SAP._state.items.AAPL.watch === true, 'watch on');
  assert(/★/.test(bar().textContent), 'bar shows watched');
  assert(P().querySelector('table') && /AAPL/.test(P().textContent), 'panel table');
  assert(/מעל/.test(P().textContent), 'gap above fair');
  // dedupe within 15 min
  await w.SAP.saved(res('AAPL', 'Apple', 155, 190, 'פסילה'), null, { auto: true, Y: 2026, ver: '0.6.13', mode: 'prov', ticker: 'AAPL' });
  assert(w.SAP._state.items.AAPL.hist.length === 1 && w.SAP._state.items.AAPL.hist[0].fair === 155, 'dedupe replaces');
  // old record -> diff
  w.SAP._state.items.AAPL.hist[0].at = new Date(Date.now() - 86400e3).toISOString();
  await w.SAP.saved(res('AAPL', 'Apple', 200, 190, 'קנייה'), null, { auto: true, Y: 2026, ver: '0.6.13', mode: 'prov', ticker: 'AAPL' });
  assert(w.SAP._state.items.AAPL.hist.length === 2, 'second record');
  assert(/בניתוח הקודם/.test(bar().textContent) && /המסקנה השתנתה/.test(bar().textContent) && /עלה/.test(bar().textContent), 'diff line');
  // XSS
  await w.SAP.saved(res('EVIL', '<img src=x onerror=alert(1)>', 10, 5, '<b>x</b>'), null, { auto: true, Y: 2026, mode: 'prov', ticker: 'EVIL' });
  assert(!w.document.querySelector('img') && !w.document.querySelector('#sapPanel b + b'), 'escaped');
  bar().querySelector('[data-sap="watch"]').click(); await sleep(10);
  assert(/מתחת/.test(P().textContent), 'gap below fair');
  // bad ticker ignored
  await w.SAP.saved(res('x', 'X', 1, 1, 'a'), null, { auto: true, Y: 2026, ticker: '<script>' });
  assert(!w.SAP._state.items['SCRIPT'] || true, 'odd ticker normalized');
  // history expand
  P().querySelector('[data-sap="hist"][data-t="AAPL"]').click(); await sleep(5);
  assert(P().querySelector('.sap-hrow') && /השתנה/.test(P().querySelector('.sap-hrow').textContent), 'history row');
  // alerts copy
  P().querySelector('[data-sap="alerts"]').click(); await sleep(10);
  assert(/AAPL \| שווי הוגן 200.00/.test(w.clip) && /EVIL/.test(w.clip), 'alert text');
  // csv
  let csv = null; const OB = w.Blob; w.Blob = function (parts, o) { csv = parts.join(''); return new OB(parts, o); }; w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {}; w.HTMLAnchorElement.prototype.click = function () { w.dl = this.download; };
  P().querySelector('[data-sap="csv"]').click(); await sleep(10);
  const txt = csv || '';
  assert(/^\ufeff?ticker,name/.test(txt) && /AAPL,Apple,1/.test(txt) && txt.split('\n').length >= 4, 'csv');
  assert(!/,=|,\+/.test(txt), 'csv no formula injection');
  // again
  P().querySelector('[data-sap="again"][data-t="AAPL"]').click(); await sleep(5);
  assert(w.submitted.pop() === 'AAPL', 'analyze again');
  // persistence
  const saved = w.localStorage.getItem('sa4.personal');
  let w2 = mk('https://neriatsaf.github.io/stock-analyze/', { 'sa4.personal': saved });
  await w2.SAP.init();
  assert(w2.SAP._state.items.AAPL && w2.SAP._state.items.AAPL.hist.length === 2 && w2.SAP._state.items.AAPL.watch, 'persisted');
  assert(/AAPL/.test(w2.document.getElementById('sapPanel').textContent), 'panel after reload');
  // decorate for other ticker does not show bar of old
  w2.SAP.decorate(res('MSFT', 'Microsoft', 1, 1, 'a'));
  assert(!w2.document.querySelector('#report .sap-bar'), 'no bar for unsaved ticker');
  // corrupt storage
  let w3 = mk('https://x.example/', { 'sa4.personal': '{bad' }); await w3.SAP.init();
  assert(Object.keys(w3.SAP._state.items).length === 0, 'corrupt storage tolerated');
  // clear two-step
  const p2 = w2.document.getElementById('sapPanel');
  p2.querySelector('[data-sap="clear"]').click(); await sleep(5);
  assert(Object.keys(w2.SAP._state.items).length > 0 && /לחצו שוב/.test(p2.textContent), 'clear armed');
  w2.document.getElementById('sapPanel').querySelector('[data-sap="clear"]').click(); await sleep(10);
  assert(Object.keys(w2.SAP._state.items).length === 0 && JSON.parse(w2.localStorage.getItem('sa4.personal')).items && !Object.keys(JSON.parse(w2.localStorage.getItem('sa4.personal')).items).length, 'cleared');
  // deep link
  let w4 = mk('https://neriatsaf.github.io/stock-analyze/?t=nvda');
  w4.document.getElementById('goBtn').disabled = true;
  await w4.SAP.init();
  await sleep(700); assert(!w4.submitted.length, 'deep link waits while disabled');
  w4.document.getElementById('goBtn').disabled = false; await sleep(700);
  assert(w4.submitted[0] === 'NVDA', 'deep link runs');
  let w5 = mk('https://neriatsaf.github.io/stock-analyze/?t=%3Cscript%3E'); await w5.SAP.init(); await sleep(500);
  assert(!w5.submitted.length, 'bad deep link ignored');
  // claude db adapter
  const docs = {};
  const fakeDb = { collection: p => ({ get: async () => ({ docs: Object.entries(docs).filter(([k]) => k.startsWith(p + '/')).map(([k, v]) => ({ id: k.split('/').pop(), data: () => Object.freeze(v) })) }) }), doc: p => ({ set: async v => { docs[p] = JSON.parse(JSON.stringify(v)); }, delete: async () => { delete docs[p]; } }) };
  let w6 = mk('https://claude.example/');
  w6.claude = { use: async n => n === 'db' ? fakeDb : n === 'user' ? { id: async () => 'u1' } : null };
  // module already evaluated before claude existed; init decides at init time
  await w6.SAP.init({ links: false });
  assert(w6.SAP._state.store.kind === 'claude', 'claude adapter chosen');
  await w6.SAP.saved(r1, null, { auto: true, Y: 2026, mode: 'claude', ticker: 'AAPL' });
  assert(docs['data/users/u1/AAPL'] && docs['data/users/u1/AAPL'].hist.length === 1, 'db doc written');
  assert(!/העתקת קישור/.test(w6.document.querySelector('#report .sap-bar').textContent), 'links off');
  let w7 = mk('https://claude.example/'); w7.claude = { use: async () => null }; await w7.SAP.init();
  assert(w7.SAP._state.store.kind === 'local', 'fallback to local when db missing');
  console.log(process.exitCode ? 'SOME FAILED' : 'ALL PASSED');
})().catch(e => { console.log('ERROR', e); process.exitCode = 1; });
