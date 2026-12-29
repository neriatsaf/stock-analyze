// בדיקות לגרסה 0.9.36: אגף המניות המובילות. הרצה: SA_HTML=path node v0936.test.js
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.env.SA_HTML, 'utf8').replace(/const TOP_SNAP = \{.*\};/, 'const TOP_SNAP = window.__snap || null;');
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, x !== undefined ? JSON.stringify(x).slice(0, 500) : ''); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const row = (t, name, sec, V, Q, M) => ({ t, name, sec, V, Q, M, s: 0.9 });
const list = { date: '2026-12-28', prices: '2026-11-30', scored: 625, pass: 234, top: [row('CF', 'CF INDUSTRIES HOLDINGS, INC.', 'Chems', 1, 0.929, 1), row('ALKS', 'Alkermes plc.', 'Hlth', 0.708, 0.954, 0.892), row('X', '<img src=x onerror=1> Inc', 'Zzz', 0.5, 0.5, 0.994)] };
async function open(l, h, opt = {}) {
  const errs = [], urls = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', beforeParse(w) {
    w.addEventListener('error', e => errs.push(e.message)); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    if (opt.claude) w.claude = { use: async () => null }; if (opt.snap) w.__snap = opt.snap;
    w.fetch = async u => { u = String(u); urls.push(u); const j = /top\/list/.test(u) ? l : /top\/history/.test(u) ? h : null; return { ok: !!j, status: j ? 200 : 404, json: async () => j || {} }; };
    w.localStorage.setItem('sa.key.fmp', 'fmpKEY1234fmpKEY1234igP5');
  } });
  await wait(120); const d = dom.window.document, el = d.getElementById('topSec'); return { d, w: dom.window, el, errs, urls, t: el.textContent.replace(/\s+/g, ' ') };
}
(async () => {
  let r = await open(list, { start: '2026-12-28', cohorts: [{ d: '2026-12-28' }] });
  ok(!r.el.hidden && r.el.querySelectorAll('li').length === 3, 'list shown'); ok(!r.errs.length, 'no errors', r.errs);
  const li = [...r.el.querySelectorAll('li')].map(x => x.textContent);
  ok(li[0].includes('CF Industries') && li[0].includes('כימיה: הזולה ביותר, רווחית מ־93%, עלתה הכי הרבה'), 'first line', li[0]);
  ok(li[1].includes('Alkermes') && li[1].includes('בריאות: זולה מ־71%, רווחית מ־95%, עלתה יותר מ־89%'), 'second line', li[1]);
  ok(!r.el.querySelector('img') && li[2].includes('שירותים ואחר'), 'name is escaped, unknown sector', li[2]);
  ok(r.t.includes('לא הוכח שהרשימה מנבאת עלייה, וזו לא המלצה'), 'caution'); ok(/מחירי 30\.11\.26/.test(r.el.querySelector('.top-h').textContent.replace(/[\u2066-\u2069\u200e\u200f]/g, '')) && !r.el.querySelector('.top-h').textContent.includes('28.12.26') && /חושב לאחרונה ב־28\.12\.26/.test(r.el.querySelector('details').textContent.replace(/[\u2066-\u2069\u200e\u200f]/g, '')) && r.t.includes('עד 30.11.26'), 'the title shows the date of the prices, the details show the day of the ranking', r.t);
  ok(r.t.includes('ועדיין אין תוצאה'), 'no result yet'); ok(!/[A-Za-z]{3}/.test(r.el.querySelector('details').textContent), 'no English in the text');
  let sub = null; r.d.getElementById('goForm').addEventListener('submit', () => { sub = r.d.getElementById('q').value; }, true);
  r.el.querySelector('button[data-t="ALKS"]').click(); await wait(20); ok(sub === 'ALKS', 'press opens the analysis', sub);
  r = await open(list, { start: '2026-12-28', cohorts: [{ d: '2026-12-28', marks: { '202701a': [0.01, 0.02, 10], '202701b': [0.03, 0.01, 10] } }, { d: '2027-01-02', marks: { '202702a': [0.01, 0.03, 10] } }] });
  ok(r.t.includes('הרשימות 2.0%, המדד 2.0%') && r.t.includes('2 רשימות חודשיות'), 'track record', r.t.slice(-260));
  r = await open(null, null); ok(r.el.hidden && !r.errs.length, 'no list, no section');
  r = await open({ ...list, top: [{ t: 'bad"x', V: 1, Q: 1, M: 1 }] }, null); ok(r.el.hidden, 'bad list is not shown');
  r = await open(null, null, { claude: true, snap: { list, history: { start: '2026-12-28', cohorts: [] } } }); ok(!r.el.hidden && !r.urls.some(u => /data\/top/.test(u)), 'Claude page: built-in list, no network');
  r = await open({ ...list, date: '2027-01-05' }, null, { snap: { list, history: { start: '2026-12-28', cohorts: [] } } }); ok(r.t.includes('5.1.27'), 'site: newer list replaces the built-in one');
  console.log(`v0936 tests: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
