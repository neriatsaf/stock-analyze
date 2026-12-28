// בדיקות לגרסה 0.9.40: לחיצה על חברה באגף המובילות פותחת את הניתוח האחרון ששמור שלה, בשתי הבניות ובשתי הרשימות. הרצה: SA_HTML=path node v0940.test.js
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.env.SA_HTML, 'utf8').replace(/const TOP_SNAP = \{.*\};/, 'const TOP_SNAP = window.__snap || null;').replace("\nloadTop();", "\nwindow.__fresh = o => { TOP.fresh = o; drawTop(); };\nloadTop();");
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, x !== undefined ? JSON.stringify(x).slice(0, 500) : ''); } };
const wait = ms => new Promise(r => setTimeout(r, ms)), row = t => ({ t, name: t + ' Corp', sec: 'Chems', V: 1, Q: 0.9, M: 0.8, s: 0.9 }), H = { start: '2026-12-28', cohorts: [] }, L = ts => ({ list: { date: '2026-12-28', prices: '2026-11-30', scored: 600, pass: 200, top: ts.map(row) }, history: H });
async function open(claude) {
  const errs = [], dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', beforeParse(w) { w.addEventListener('error', e => errs.push(e.message)); w.addEventListener('unhandledrejection', e => errs.push(String(e.reason))); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () { w.__sc = this; }; w.__snap = L(['BRK.B', 'AAA', 'CCC']); if (claude) w.claude = { use: async () => null }; w.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) }); } });
  const w = dom.window, d = w.document; await wait(200); let subs = []; d.getElementById('goForm').addEventListener('submit', e => { e.preventDefault(); e.stopImmediatePropagation(); subs.push(d.getElementById('q').value); }, true);
  const S = w.SAP._state, rec = (at, o) => ({ at, verdict: 'גבולית', vc: 'v-watch', score: 80, price: 100, fair: 120, ver: '0.9.39', ...o });
  S.items['BRK-B'] = { t: 'BRK-B', name: 'Berkshire', hist: [rec('2026-12-01T10:00:00Z', { full: 'old', score: 60 }), rec('2026-12-27T10:00:00Z', { full: 'new' })] }; S.items.CCC = { t: 'CCC', name: 'CCC', hist: [rec('2026-12-20T10:00:00Z', { gone: true })] };
  S.store.getFull = async k => k === 'new' ? { html: '<div class="hero"><h2>ניתוח שמור מלא</h2></div>', src: '<li>מקור</li>' } : k === 'old' ? { html: '<div>ישן</div>' } : null; d.dispatchEvent(new w.CustomEvent('sap:change'));
  const press = async (t, ms = 40) => { d.querySelector(`#topSec button[data-t="${t}"]`).click(); await wait(ms); }, rep = () => d.getElementById('report').textContent.replace(/\s+/g, ' ');
  return { w, d, S, errs, subs, press, rep };
}
(async () => {
  for (const claude of [false, true]) {
    const n = claude ? 'Claude page: ' : 'site: ', r = await open(claude), { d } = r;
    await r.press('BRK.B'); ok(/ניתוח שמור מלא/.test(r.rep()) && /27\.12\.26/.test(r.rep()) && !r.subs.length, n + 'saved analysis opens at once, the last one, with its date and no new search', [r.rep(), r.subs]);
    ok(d.querySelector('#report [data-sap=again]') && d.querySelector('#report [data-sap=closeSaved]'), n + 'can be run again or closed'); ok(d.getElementById('srcList').textContent.includes('מקור'), n + 'its sources too');
    await r.press('CCC'); ok(/נשארו/.test(r.rep()) && /120/.test(r.rep()) && !r.subs.length, n + 'only the main numbers left: they are shown, still with no search', r.rep());
    d.querySelector('#report [data-sap=closeSaved]').click(); await wait(20); ok(!r.rep().trim() && d.activeElement.dataset.t === 'CCC', n + 'back returns to the row in the list', [r.rep(), d.activeElement.outerHTML.slice(0, 80)]);
    await r.press('AAA'); ok(r.subs.join() === 'AAA', n + 'no saved analysis: a new one runs', r.subs);
    r.w.__fresh(L(['CCC', 'AAA'])); await r.press('CCC'); ok(/ניתוח שמור/.test(r.rep()) && r.subs.length === 1, n + 'locked list: the same', r.rep());
    d.querySelector('#report [data-sap=again]').click(); await wait(20); ok(r.subs.join() === 'AAA,CCC' && !d.body.classList.contains('sap-viewing'), n + 'run again starts a new analysis', r.subs);
    ok(/נפתח הניתוח האחרון ששמור שלה/.test(d.querySelector('#topSec details').textContent), n + 'explained in the section');
    // נלחץ לפני שהניתוחים השמורים נקראו
    r.S.store.getFull = async () => null; r.S.ready = false; const it = r.S.items; ok(r.w.SAP.last('CCC') === null, n + 'not loaded yet: nothing is claimed'); r.S.items = it; r.S.ready = true;
    ok(!r.errs.length, n + 'no errors', r.errs);
  }
  console.log(`v0940 tests: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
