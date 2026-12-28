// בדיקות לגרסה 0.9.37: רשימה נעולה לפי הסגירה האחרונה, תוצאה שמורה ליד חברה ברשימה, ודוחות מצורפים לדף בקלוד. הרצה: SA_HTML=path node v0937.test.js
const { JSDOM } = require('jsdom'); const fs = require('fs'); const crypto = require('crypto');
const html = fs.readFileSync(process.env.SA_HTML, 'utf8').replace(/const TOP_SNAP = \{.*\};/, 'const TOP_SNAP = window.__snap || null;').replace('\nasync function edgarFor(', '\nwindow.__coFor = coFor;\nasync function edgarFor(');
let pass = 0, fail = 0; const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, x !== undefined ? JSON.stringify(x).slice(0, 500) : ''); } };
const wait = ms => new Promise(r => setTimeout(r, ms)), KEY = 'abcdef0123456789abcdef0123456789abcdef01';
const row = t => ({ t, name: t + ' Corp', sec: 'Chems', V: 1, Q: 0.9, M: 0.8, s: 0.9 }), list = (date, prices, ts) => ({ date, prices, scored: 625, pass: 234, top: ts.map(row) }), H = { start: '2026-12-28', cohorts: [] };
function seal(o, key) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), it = 1000, c = crypto.createCipheriv('aes-256-gcm', crypto.pbkdf2Sync(key, salt, it, 32, 'sha256'), iv); const t = Buffer.concat([Buffer.from(JSON.stringify(o)), Buffer.alloc(50, 32)]); return { v: 1, date: '2026-12-28', it, salt: salt.toString('base64'), iv: iv.toString('base64'), ct: Buffer.concat([c.update(t), c.final(), c.getAuthTag()]).toString('base64') }; }
const pub = { list: list('2026-12-28', '2026-11-30', ['AAA', 'BBB']), history: H }, fresh = seal({ list: list('2026-12-28', '2026-12-24', ['BBB', 'CCC']), history: H }, KEY);
async function open(opt = {}) {
  const errs = [], urls = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', beforeParse(w) {
    w.addEventListener('error', e => errs.push(e.message)); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    Object.defineProperty(w.crypto, 'subtle', { value: crypto.webcrypto.subtle, configurable: true }); w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; w.Uint8Array = Uint8Array;
    if (opt.claude) w.claude = { use: async () => null }; w.__snap = pub;
    w.fetch = async (u, o) => { u = String(u); urls.push(u + JSON.stringify(o || '')); const j = /top\/fresh/.test(u) ? (opt.noFile ? null : fresh) : /top\/list/.test(u) ? pub.list : /top\/history/.test(u) ? H : null; return { ok: !!j, status: j ? 200 : 404, json: async () => j || {} }; };
    if (opt.key) w.localStorage.setItem('sa.key.tiingo', opt.key);
  } });
  const w = dom.window, d = w.document; await wait(250); const el = d.getElementById('topSec');
  return { w, d, el, errs, urls, tk: () => [...el.querySelectorAll('.tk')].map(x => x.textContent.trim()).join(' '), t: () => el.textContent.replace(/\s+/g, ' '), type: async k => { if (d.getElementById('topKeyBox').hidden) el.querySelector('[data-lk=ask]').click(); d.getElementById('topKey').value = k; d.getElementById('topKeyBox').dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true })); await wait(250); } };
}
(async () => {
  for (const claude of [false, true]) {
    const n = claude ? 'Claude page: ' : 'site: ', r = await open({ claude });
    ok(r.tk() === 'AAA BBB' && r.t().includes('מחירים רשמיים עד 30.11.26'), n + 'official list without a key', r.t()); ok(!r.urls.some(u => /fresh/.test(u)), n + 'locked file is not asked for without a key');
    ok(r.t().includes('החברות עברו רק את הכללים שנבדקים מהדוחות'), n + 'says what the companies passed'); ok(r.d.getElementById('topKey').type === 'password', n + 'key is hidden while typing');
    await r.type('0123456789abcdef0123'); ok(r.tk() === 'AAA BBB' && r.t().includes('המפתח הזה לא פתח את הרשימה') && !r.w.localStorage.getItem('sa.key.tiingo'), n + 'wrong key opens nothing and is not saved', r.t().slice(-200));
    await r.type(' ' + KEY.toUpperCase() + ' '); ok(r.tk() === 'BBB CCC' && r.t().includes('מחירי 24.12.26') && !r.t().includes('מחירים רשמיים עד'), n + 'right key opens the list by the last close', r.t().slice(-400));
    ok((r.w.localStorage.getItem('sa.key.tiingo') || '').toLowerCase() === KEY, n + 'key kept in this browser'); ok(!r.urls.some(u => u.toLowerCase().includes(KEY)), n + 'key is never sent'); ok(!r.errs.length, n + 'no errors', r.errs);
    r.el.querySelector('[data-lk=off]').click(); await wait(20); ok(r.tk() === 'AAA BBB' && !r.w.localStorage.getItem('sa.key.tiingo'), n + 'back to the official list, key deleted');
  }
  let r = await open({ key: KEY }); ok(r.tk() === 'BBB CCC', 'saved key opens the list on the next visit');
  r = await open({ noFile: true }); await r.type(KEY); ok(r.tk() === 'AAA BBB' && r.t().includes('עוד לא זמינה כאן'), 'no locked file: says so', r.t().slice(-200));
  // תוצאה שמורה של ניתוח מלא
  r = await open(); const S = r.w.SAP._state; S.ready = true; S.items.AAA = { t: 'AAA', name: 'x', hist: [{ at: '2026-12-01T10:00:00Z', verdict: 'ישן', score: 1, vc: 'v-buy' }, { at: '2026-12-28T10:00:00Z', verdict: 'דורשת בדיקה', score: 74, vc: 'v-deep' }] };
  S.items.BBB = { t: 'BBB', name: 'x', hist: [{ at: 'x', verdict: '<img src=x>', score: null, vc: 'a"b' }] };
  r.d.dispatchEvent(new r.w.CustomEvent('sap:change')); const li = [...r.el.querySelectorAll('li')];
  ok(li[0].textContent.includes('הניתוח המלא מ־28.12.26: דורשת בדיקה, 74') && li[0].querySelector('.sv i').className === 'v-deep', 'latest saved result is shown on the row', li[0].textContent);
  ok(!li[1].querySelector('img') && li[1].querySelector('.sv i').className === '', 'saved text is escaped', li[1].innerHTML);
  // הרווח של בעלי המניות הרגילות
  const ni = r.w.eval('niOwn'); ok(ni({ ni: 1798, eps: 8.97, sh: 162.2e6 }) === 1454.9 && ni({ ni: 84969, eps: 74.33, sh: 1143e6 }) === 84969 && ni({ ni: 3.1, eps: 0.02, sh: 138.2e6 }) === 3.1, 'profit of the common holders');
  // הדף בקלוד טוען את הדוחות מהקבצים שליד הדף
  r = await open({ claude: true }); r.w.fetch = async u => { r.urls.push(String(u)); return { ok: true, status: 200, json: async () => ({ CFX: { ed: { years: [{ fy: 2025, end: '2025-12-31', ni: 5 }] }, fl: { x: 1 } } }) }; };
  const co = await r.w.__coFor('CFX'); ok(co && co.ed && co.ed.years.length === 1 && r.urls.some(u => u === 'data/co/C.json'), 'Claude page reads the filings next to it', r.urls.slice(-2));
  // גדלים: אין כפתור מתחת ל־44 ואין טקסט מתחת ל־12 בעיצוב
  const css = html.match(/<style>[\s\S]*?<\/style>/g).join('\n') + (html.match(/st\.textContent = '[^\n]*/) || [''])[0];
  ok(![...css.matchAll(/font-size:(\d+(?:\.\d+)?)px/g)].some(m => +m[1] < 12), 'no text under 12px'); ok(![...css.matchAll(/([^{}]*(?:button|label|summary|\.ibtn|\.sap-go|\.sap-run)[^{}]*)\{[^}]*min-height:(\d+)px/g)].some(m => +m[2] < 44 && +m[2] > 1), 'no control under 44px', [...css.matchAll(/([^{}]*(?:button|label|summary|\.ibtn|\.sap-go|\.sap-run)[^{}]*)\{[^}]*min-height:(\d+)px/g)].filter(m => +m[2] < 44).map(m => m[0].slice(0, 80)));
  console.log(`v0937 tests: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
