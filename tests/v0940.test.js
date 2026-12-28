// בדיקות לגרסה 0.9.40: לחיצה על חברה באגף המובילות פותחת את הניתוח האחרון ששמור שלה, בשתי הבניות ובשתי הרשימות. הרצה: SA_HTML=path node v0940.test.js
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.env.SA_HTML, 'utf8').replace(/const TOP_SNAP = \{.*\};/, 'const TOP_SNAP = window.__snap || null;').replace("\nloadTop();", "\nwindow.__fresh = o => { TOP.fresh = o; drawTop(); };\nloadTop();");
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, x !== undefined ? JSON.stringify(x).slice(0, 500) : ''); } };
const wait = ms => new Promise(r => setTimeout(r, ms)), row = t => ({ t, name: t + ' Corp', sec: 'Chems', V: 1, Q: 0.9, M: 0.8, s: 0.9 }), H = { start: '2026-12-28', cohorts: [] }, L = (ts, sectors) => ({ list: { ...(sectors ? { sectors } : {}), date: '2026-12-28', prices: '2026-11-30', scored: 600, pass: 200, top: ts.map(row) }, history: H });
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
    // סינון לפי ענף
    const sel = () => d.getElementById('topSel'), tk = () => [...d.querySelectorAll('#topSec .tk')].map(x => x.textContent.trim()).join(' '), dlg = d.getElementById('secDlg'), opts = () => [...dlg.querySelectorAll('[role=option]')], nm = () => sel().textContent.trim(), pick = async v => { sel().click(); await wait(10); opts().find(o => o.dataset.s === v).click(); await wait(10); };
    ok(!sel(), n + 'a list without sectors has no filter'); const secs = { Chems: { n: 12, top: 'ABCDEFGHIJ'.split('').map(row) }, Money: { n: 1, top: [{ ...row('ZZZ'), sec: 'Money' }] }, Utils: { n: 0, top: [] }, Bad: { n: 3, top: [row('QQQ')] } };
    r.w.__fresh(L(['CCC', 'AAA'], secs)); ok(nm() === 'ענף: כל הענפים' && sel().getAttribute('aria-expanded') === 'false' && !dlg.hasAttribute('open'), n + 'picker is closed and shows all sectors', nm());
    sel().click(); await wait(10); ok(dlg.hasAttribute('open') && sel().getAttribute('aria-expanded') === 'true' && opts().map(o => o.dataset.n + o.querySelector('.num').textContent).join('|') === 'כל הענפים200|חשמל, גז ומים0|כימיה12|פיננסים ונדל״ן1', n + 'all first, then sectors by name, each with how many passed', opts().map(o => o.textContent));
    ok(opts().map(o => o.getAttribute('aria-selected')).join() === 'true,false,false,false' && d.activeElement === opts()[0] && /12 חברות עברו/.test(opts()[2].getAttribute('aria-label')) && /חברה אחת עברה/.test(opts()[3].getAttribute('aria-label')) && /אף חברה/.test(opts()[1].getAttribute('aria-label')), n + 'current one is marked and has the focus, counts are read out');
    const key = k => d.activeElement.dispatchEvent(new r.w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); key('ArrowDown'); ok(d.activeElement === opts()[1], n + 'arrow down'); key('End'); ok(d.activeElement === opts()[3], n + 'end'); key('ArrowDown'); ok(d.activeElement === opts()[0], n + 'arrow wraps'); key('כ'); ok(d.activeElement === opts()[2] && opts().filter(o => o.tabIndex === 0).length === 1, n + 'first letter, one tab stop');
    d.getElementById('secClose').click(); await wait(10); ok(!dlg.hasAttribute('open') && nm() === 'ענף: כל הענפים' && d.activeElement === sel() && sel().getAttribute('aria-expanded') === 'false', n + 'closing chooses nothing and returns to the button'); ok(tk() === 'CCC AAA', n + 'all sectors first', tk());
    await pick('Chems'); ok(tk() === 'A B C D E F G H I J' && !d.querySelector('#topSec .few') && !/כימיה:/.test(d.querySelector('#topSec ol').textContent) && d.activeElement === sel(), n + 'ten of one sector', tk()); ok(!dlg.hasAttribute('open') && nm() === 'ענף: כימיה' && ![...Array(r.w.localStorage.length).keys()].some(i => /Chems/.test(r.w.localStorage.getItem(r.w.localStorage.key(i)))), n + 'one tap chooses and closes, nothing is saved', nm());
    await pick('Money'); ok(tk() === 'ZZZ' && /רק חברה אחת בענף הזה עברה/.test(d.querySelector('#topSec .few').textContent), n + 'fewer than ten: says so', tk()); await pick('Utils'); ok(tk() === '' && /אף חברה/.test(d.querySelector('#topSec .few').textContent), n + 'none passed');
    d.dispatchEvent(new r.w.CustomEvent('sap:change')); ok(nm() === 'ענף: חשמל, גז ומים', n + 'choice stays after a redraw'); await pick(''); ok(tk() === 'CCC AAA', n + 'back to all');
    // ניתוח לפי כלל ציון קודם: הציון המלא, או עד 50 בגרסה 0.9.40
    r.S.items.AAA = { t: 'AAA', name: 'AAA', hist: [{ at: '2026-12-20T10:00:00Z', verdict: 'לא עומדת בכללים', vc: 'v-out', score: 69, price: 10, fair: 20, ver: '0.9.39', full: 'new' }] }; d.dispatchEvent(new r.w.CustomEvent('sap:change')); const sv = d.querySelector('#topSec button[data-t="AAA"]').textContent; ok(/לא עומדת בכללים/.test(sv) && !/69/.test(sv), n + 'old score over 50 is not shown next to a failed company', sv);
    await r.press('AAA'); ok(/לפי כלל קודם/.test(r.rep()), n + 'and the saved analysis says why its score is higher', r.rep());
    for (const [ver, old] of [['0.9.40', true], ['', true], ['0.9.41', false], ['0.10.0', false]]) ok(r.w.SAP.oldRule({ verdict: 'לא עומדת בכללים', score: 50, ver }) === old, n + 'old rule by version ' + ver); ok(!r.w.SAP.oldRule({ verdict: 'גבולית', score: 80, ver: '0.9.30' }), n + 'only a failed company');
    // נתון חסר: כתוב ליד החברה מה חסר, ומפתח לא מוכר לא מוצג
    r.w.__fresh({ ...L(['CCC']), list: { ...L(['CCC']).list, top: [{ ...row('CCC'), g: ['fcf', 'y3', 'constructor'] }, { ...row('DDD'), g: ['px', 'eq'] }, row('EEE')] } }); { const li = [...d.querySelectorAll('#topSec ol li')].map(x => x.textContent); ok(/התזרים החופשי לא ידוע/.test(li[0]) && /3 שנות דוחות/.test(li[0].replace(/[\u2066-\u2069\u200e\u200f]/g, '')) && !/function|undefined/.test(li[0]) && /המחיר הקרוב/.test(li[1]) && /שלילי/.test(li[1]) && !/לא ידוע|שלילי|הקרוב/.test(li[2]), n + 'missing data is named next to the company', li); }
    // נלחץ לפני שהניתוחים השמורים נקראו
    r.S.store.getFull = async () => null; r.S.ready = false; const it = r.S.items; ok(r.w.SAP.last('CCC') === null, n + 'not loaded yet: nothing is claimed'); r.S.items = it; r.S.ready = true;
    ok(!r.errs.length, n + 'no errors', r.errs);
  }
  // הדוח האחרון והבא
  { const { w } = await open(false), T = w.eval('repTxt'), D = x => new Date(x + 'T12:00:00Z'), Y = [['2025-09-30', 'Q', '2025-10-31'], ['2025-12-31', 'K', '2026-02-13'], ['2026-03-31', 'Q', '2026-05-01'], ['2026-06-30', 'Q', '2026-07-31'], ['2026-09-30', 'Q', '2026-10-30']];
    ok(T(Y, D('2026-12-28')) === 'הדוח האחרון: הרבעון שנגמר ב־30.9.26, הוגש ב־30.10.26. הבא צפוי בערך באמצע פברואר 2027.', 'next report by the same one a year ago', T(Y, D('2026-12-28')));
    ok(/הבא היה צפוי באמצע פברואר 2027, וייתכן שכבר הוגש/.test(T(Y, D('2027-03-10'))), 'late data says so', T(Y, D('2027-03-10'))); ok(/השנה שנגמרה ב־31\.12\.25/.test(T(Y.slice(0, 2), D('2026-03-01'))) && /בסוף אפריל|בתחילת מאי|באמצע מאי/.test(T(Y.slice(0, 2), D('2026-03-01'))), 'annual report, no earlier year', T(Y.slice(0, 2), D('2026-03-01')));
    ok(T([], D('2026-12-28')) === '' && T(null) === '' && T([['2026-09-30', 'Q', '2026-09-30'], ['x', 'Q', 'y']]) === '', 'no dates: no line'); ok(w.eval('repJoin')([['2026-06-27', 'Q', '2026-07-30']], [['2026-06-30', 'Q', '2026-07-31'], ['2026-09-26', 'K', '2026-10-30']]).length === 2, 'two sources of the same period are one'); }
  console.log(`v0940 tests: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
