// בדיקות לגרסה 0.9.30: תפריט צד, מצב תצוגה, הגרף של השנה הנוכחית (מה שדווח מול התחזית), וחברה מפסידה מול טווח השווי.
// הכול על נתונים מדומים. הרצה: SA_HTML=path/to/stock-analyzer-vX.html node v0930.test.js   (צריך jsdom)
const { JSDOM } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync(process.env.SA_HTML, 'utf8');
const WEB = /manifest\.webmanifest/.test(html);
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, x !== undefined ? JSON.stringify(x).slice(0, 500) : ''); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const M = 1e6;
const inc = (date, rev, ni, sh = 1000) => ({ date, fiscalYear: date.slice(0, 4), reportedCurrency: 'USD', revenue: rev * M, netIncome: ni * M, weightedAverageShsOutDil: sh * M, operatingIncome: Math.abs(ni) * 1.3 * M, interestExpense: 100 * M, epsDiluted: ni / sh });
// חברה שמדווחת בדצמבר: שנים 2021 עד 2025, ורבעונים עד ספטמבר 2026
function co(o = {}) {
  const fy = o.fy || '12-31', y0 = o.y0 || 2025;
  const ni = o.loss ? [-120, -150, -90, -60, -40] : [1500, 1300, 1150, 1000, 900];
  const rows = [0, 1, 2, 3, 4].map(i => inc(`${y0 - i}-${fy}`, 10000 - i * 800, ni[i]));
  const q = o.q || [['2026-09-30', 2900, 450], ['2026-06-30', 2800, 420], ['2026-03-31', 2700, 400], ['2025-12-31', 2600, 380]];
  const est = (o.est || [[2026, 11000, 1700], [2027, 12000, 1900], [2028, 13000, 2100], [2029, 14000, 2300]]).map(([y, r, n]) => ({ date: `${y}-${fy}`, revenueAvg: r * M, netIncomeAvg: n * M, epsAvg: n / 1000 }));
  return {
    'search-symbol': [{ symbol: 'TEST', name: 'Test Co', exchange: 'NASDAQ', currency: 'USD' }], 'search-name': [],
    profile: [{ companyName: 'Test Co', price: o.price || 100, marketCap: 1000 * M * (o.price || 100), country: 'US', sector: 'Technology', industry: 'Software - Application' }],
    'income-statement': rows, quarter: o.noQ ? [] : q.map(([d, r, n]) => inc(d, r, n)),
    'balance-sheet-statement': rows.map(r => ({ date: r.date, totalStockholdersEquity: 8000 * M, totalDebt: 2000 * M, cashAndShortTermInvestments: 3000 * M, totalCurrentAssets: 6000 * M, totalCurrentLiabilities: 4000 * M })),
    'cash-flow-statement': rows.map(r => ({ date: r.date, freeCashFlow: r.netIncome * 1.1, operatingCashFlow: r.netIncome * 1.3, netIncome: r.netIncome, stockBasedCompensation: 0, depreciationAndAmortization: 300 * M })),
    ratios: [2025, 2024, 2023, 2022].map(y => ({ date: `${y}-12-31`, priceToEarningsRatio: 30 })),
    'analyst-estimates': est, 'treasury-rates': [{ date: '2026-12-18', year10: 4.5 }]
  };
}
async function open(f, opts = {}) {
  const errs = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', beforeParse(w) {
    w.addEventListener('error', e => errs.push(e.message));
    const RD = w.Date, NOW = Date.parse('2026-12-20T12:00:00Z'); class FD extends RD { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } } w.Date = FD;
    w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    w.fetch = async u => {
      if (/data\/(filings|edgar)\//.test(u)) return { ok: false, status: 404, json: async () => ({}) };
      const ep = (u.match(/stable\/([a-z-]+)/) || [])[1]; const r = /period=quarter/.test(u) && ep === 'income-statement' ? f.quarter : /period=quarter/.test(u) ? [] : f[ep]; return { ok: true, status: 200, json: async () => r || [] };
    };
    w.localStorage.setItem('sa.key.fmp', 'fmpKEY1234fmpKEY1234igP5');
    if (opts.theme) w.localStorage.setItem('sa.theme', opts.theme);
  } });
  const w = dom.window, d = w.document, $ = id => d.getElementById(id);
  await wait(150);
  return { w, d, $, errs, claude: !!w.claude };
}
async function analyze(f) {
  const p = await open(f); const { w, $ } = p;
  if ($('goBtn').disabled) return Object.assign(p, { skip: true });
  $('q').value = 'TEST'; $('goForm').dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(600);
  const tr = (() => { const el = p.d.querySelector('#report .cols-plot'); try { return el ? JSON.parse(el.dataset.cr) : []; } catch (e) { return []; } })();
  return Object.assign(p, { tr, svg: p.d.querySelector('#report .cols svg'), note: (p.d.querySelector('#report .c-note') || {}).textContent || '', kpis: [...p.d.querySelectorAll('#report .kpi')].map(k => k.textContent.replace(/\s+/g, ' ').trim()) });
}
const row = (r, y) => r.tr.find(x => x.y === String(y));
const paths = (r, y, cls) => r.svg ? [...r.svg.querySelectorAll('path')].filter(p => p.classList.contains(cls) && (p.querySelector('title') || {}).textContent.startsWith(String(y))) : [];
(async () => {
  // תפריט: נפתח מהכפתור, ההגדרות בתוכו ולא במסך הראשי, נסגר בכפתור, בהקשה בחוץ ובכפתור החזור
  {
    const p = await open(co()), { $, d, w } = p;
    ok(!p.errs.length, 'menu page loads without errors', p.errs);
    ok($('infoBtn').getAttribute('aria-label') === 'תפריט' && $('infoBtn').querySelector('path'), 'header button is a menu button');
    ok($('infoDlg').classList.contains('drawer') && $('infoDlg').contains($('setDet')) && !$('editDet').contains($('setDet')), 'rules and thresholds moved from the edit section into the menu');
    ok($('infoDlg').contains($('settings')) && $('infoDlg').contains($('sectBody')) && $('infoDlg').contains($('setReset')), 'settings, sector table and reset are in the menu');
    ok($('infoDlg').contains($('ver')) && /לא ייעוץ השקעות/.test($('infoDlg').textContent) && $('infoDlg').contains($('scoreHow')), 'version, warning and score explanation are in the menu');
    ok(d.querySelectorAll('input[name="theme"]').length === 3, 'three display choices');
    $('infoBtn').click(); await wait(20);
    ok($('infoDlg').hasAttribute('open') && $('infoBtn').getAttribute('aria-expanded') === 'true', 'menu opens from the button');
    if (!p.claude) ok(w.history.state && w.history.state.saMenu === 1, 'opening the menu adds a back step on the site', w.history.state);
    $('infoClose').click(); await wait(60);
    ok(!$('infoDlg').hasAttribute('open') && $('infoBtn').getAttribute('aria-expanded') === 'false', 'close button closes it');
    if (!p.claude) ok(!(w.history.state && w.history.state.saMenu), 'closing removes the back step', w.history.state);
    $('infoBtn').click(); await wait(20);
    $('infoDlg').dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await wait(60);
    ok(!$('infoDlg').hasAttribute('open'), 'tap outside closes it');
    if (!p.claude) {
      $('infoBtn').click(); await wait(20);
      w.history.back(); await wait(150);
      ok(!$('infoDlg').hasAttribute('open'), 'phone back button closes it');
      $('infoBtn').click(); await wait(20); $('keyEdit').click(); await wait(60);
      ok(!$('infoDlg').hasAttribute('open') && !$('keyBox').hidden, 'changing a key closes the menu and opens the key box');
    }
  }
  // מצב תצוגה: נשמר, ושורת המצב באפליקציה בצבע הרקע
  {
    const p = await open(co()), { $, d, w } = p;
    const metas = [...d.querySelectorAll('meta[name="theme-color"]')];
    if (WEB) ok(metas.length === 2 && metas.every(m => /^#(f5f5f7|000000)$/i.test(m.content)) && !metas.some(m => /0071e3/i.test(m.content)), 'bar colors follow the background in light and dark', metas.map(m => m.outerHTML));
    const dk = d.querySelector('input[name="theme"][value="dark"]'); dk.checked = true; dk.dispatchEvent(new w.Event('change', { bubbles: true }));
    ok(d.documentElement.style.colorScheme === 'dark' && w.localStorage.getItem('sa.theme') === 'dark', 'dark display is set and kept', [d.documentElement.style.colorScheme, w.localStorage.getItem('sa.theme')]);
    if (WEB) ok([...d.querySelectorAll('meta[name="theme-color"]')].every(m => m.content === '#000000'), 'bars dark in dark display');
    const au = d.querySelector('input[name="theme"][value=""]'); au.checked = true; au.dispatchEvent(new w.Event('change', { bubbles: true }));
    ok(d.documentElement.style.colorScheme === '' && w.localStorage.getItem('sa.theme') == null, 'back to the device setting');
    if (WEB) ok([...d.querySelectorAll('meta[name="theme-color"]')].map(m => m.content + '|' + m.getAttribute('media')).join(',') === '#f5f5f7|(prefers-color-scheme: light),#000000|(prefers-color-scheme: dark)', 'device setting restores both bar colors', [...d.querySelectorAll('meta[name="theme-color"]')].map(m => m.outerHTML));
    const p2 = await open(co(), { theme: 'light' });
    ok(p2.d.documentElement.style.colorScheme === 'light' && p2.d.querySelector('input[name="theme"][value="light"]').checked, 'saved light display loads');
  }
  // הגרף: 3 רבעונים של 2026 דווחו, ההשלמה לתחזית מקווקוות
  const a = await analyze(co());
  if (!a.skip) {
    ok(!a.errs.length, 'analysis without errors', a.errs);
    const r = row(a, 2026);
    ok(r && r.ytd && r.ytd.k === 3 && Math.abs(r.ytd.rev - 8400) < 1 && Math.abs(r.ytd.ni - 1270) < 1 && Math.abs(r.rev - 11000) < 1, 'current year holds the 3 reported quarters and the forecast', r);
    const rv = paths(a, 2026, 'c-rev');
    ok(rv.length === 2 && rv.filter(p => p.classList.contains('c-f')).length === 1, 'revenue: one solid part and one dashed remainder', rv.map(p => p.getAttribute('class')));
    ok(row(a, 2027) && !row(a, 2027).ytd, 'next year stays forecast only');
    ok([...a.svg.querySelectorAll('text')].some(t => t.textContent === '3 מתוך 4'), 'axis shows 3 of 4 quarters');
    ok(/ב־3 הרבעונים הראשונים/.test(a.note) && /מקווקו/.test(a.note) && /מתואמת/.test(a.note), 'note explains the split and the profit basis', a.note);
    ok([...a.svg.querySelectorAll('text.c-v')].some(t => /^\$8\.4B \/ \$11B$/.test(t.textContent)), 'label: so far out of the forecast', [...a.svg.querySelectorAll('text.c-v')].map(t => t.textContent));
    ok(/עד כה: הכנסות \$8\.4B/.test(a.svg.querySelector('rect.c-hit:nth-of-type(1)') ? [...a.svg.querySelectorAll('rect.c-hit')].map(x => x.dataset.t).join(' ') : ''), 'tooltip has the amount so far');
    // התוויות לא עולות זו על זו
    const box = [...a.svg.querySelectorAll('text.c-v')].map(t => ({ x: +t.getAttribute('x'), y: +t.getAttribute('y'), w: t.textContent.length * 7.2 }));
    ok(!box.some((b, i) => box.some((c, j) => j > i && Math.abs(b.y - c.y) < 13 && b.x < c.x + c.w && c.x < b.x + b.w)), 'labels do not overlap', box);
  }
  // הדיווח כבר עבר את התחזית: רק הדיווח
  const b = await analyze(co({ q: [['2026-09-30', 4000, 700], ['2026-06-30', 4000, 700], ['2026-03-31', 3500, 600], ['2025-12-31', 2600, 380]] }));
  if (!b.skip) {
    const rv = paths(b, 2026, 'c-rev'), nv = paths(b, 2026, 'c-ni');
    ok(rv.length === 1 && !rv[0].classList.contains('c-f') && nv.length === 1 && !nv[0].classList.contains('c-f'), 'reported above forecast: one solid bar, no negative remainder', [rv.length, nv.length]);
  }
  // הפסד עד כה ותחזית לרווח: לא נערמים, כל אחד בצד שלו
  const c = await analyze(co({ q: [['2026-09-30', 2900, -10], ['2026-06-30', 2800, -12], ['2026-03-31', 2700, -9], ['2025-12-31', 2600, 380]] }));
  if (!c.skip) {
    const loss = paths(c, 2026, 'c-loss'), ni = paths(c, 2026, 'c-ni');
    ok(loss.length === 1 && !loss[0].classList.contains('c-f') && ni.length === 1 && ni[0].classList.contains('c-f'), 'loss so far below zero, profit forecast dashed above', [loss.length, ni.length]);
    ok([...c.svg.querySelectorAll('text.c-v')].some(t => /^-\$31M \/ \$1\.7B$/.test(t.textContent)), 'label names the loss so far and the forecast', [...c.svg.querySelectorAll('text.c-v')].map(t => t.textContent));
  }
  // בלי רבעונים: רק התחזית, כמו קודם
  const e = await analyze(co({ noQ: true }));
  if (!e.skip) ok(row(e, 2026) && !e.tr.some(x => x.ytd) && !e.note, 'no quarterly data: forecast only', row(e, 2026));
  // שנת כספים שנגמרת ביוני: רבעון ראשון של 2027 דווח
  const g = await analyze(co({ fy: '06-30', y0: 2026, q: [['2026-09-30', 2900, 450], ['2026-06-30', 2800, 420], ['2026-03-31', 2700, 400], ['2025-12-31', 2600, 380]], est: [[2027, 11000, 1700], [2028, 12000, 1900], [2029, 13000, 2100]] }));
  if (!g.skip) { const r = g.tr.find(x => x.ytd); ok(r && r.ytd.k === 1 && Math.abs(r.ytd.rev - 2900) < 1 && /^2027/.test(r.y), 'fiscal year ending June: first quarter of the new year', g.tr); }
  // חברה מפסידה: המיקום מול הטווח בצבע ניטרלי עם הסבר
  const h = await analyze(co({ loss: true, q: [['2026-09-30', 2600, -10], ['2026-06-30', 2500, -12], ['2026-03-31', 2400, -9], ['2025-12-31', 2300, -15]], est: [[2026, 11000, 100], [2027, 14000, 900], [2028, 18000, 1600], [2029, 22000, 2300]], price: 5 }));
  if (!h.skip) {
    const k = h.d.querySelector('#report .kpi b');
    const tile = h.kpis.find(t => /המחיר מול טווח השווי/.test(t));
    if (tile) ok(/השווי נשען על תחזיות, והחברה הפסידה בשנה האחרונה/.test(tile) && !k.className, 'loss: neutral color and the forecast note', [tile, k.className]);
    else ok(true, 'loss: no range tile shown (implied growth instead)');
  }
  const i2 = await analyze(co());
  if (!i2.skip) ok(!i2.kpis.some(t => /השווי נשען על תחזיות/.test(t)), 'profitable company: no loss note');
  console.log(`v0930 tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
