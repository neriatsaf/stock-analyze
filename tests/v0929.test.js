// בדיקות לגרסה 0.9.29: חברה שמדווחת במטבע אחר בדף בקלוד. שער חסר, הפוך, שגוי לגמרי, ומטבע קרוב ל־1.
// הרצה: SA_HTML=path/to/stock-analyzer-vX.html node v0929.test.js   (צריך jsdom)
const { JSDOM } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync(process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) pass++; else { fail++; console.log('FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 500) : ''); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const QIDS = ['competence', 'oneTime', 'noDependence', 'aiSafe', 'founderStays', 'cyclical', 'fcNotWorse', 'predictable', 'noJump', 'noDivTrap', 'leader', 'momentum'];
const hist = (pe = true) => [2022, 2023, 2024, 2025, 2026].map((y, i) => ({ year: y, fiscalYearEnd: `${y}-09-27`, revenue: 390000 + i * 20000, netIncome: 95000 + i * 9000, dilutedEps: 6 + i * 0.6, freeCashFlow: 100000 + i * 8000, operatingCashFlow: 110000 + i * 8000, equity: 60000, ...(pe ? { pe: 27 + i } : {}) }));
const numbers = (o = {}) => {
  const f = { name: { value: 'Testfruit Inc.' }, country: { value: 'us' }, productRevenue: { value: 'yes' }, biotech: { value: 'no' }, price: { value: 342 }, shares: { value: 14532 },
    insiderPct: { value: 0.1 }, revGrowth: { value: 8 }, revGrowth3y: { value: 7 }, profitYears: { value: 10 }, revTTM: { value: 478834 }, revPeak: { value: 478834 }, niTTM: { value: 132175 }, niPeak: { value: 132175 },
    ni1: { value: 135566 }, ni2: { value: 149497 }, ni3: { value: 161204 }, eps1: { value: 9.43 }, eps2: { value: 10.5 }, eps3: { value: 11.49 }, eps4: { value: 11.95 }, eps5: { value: 12.64 }, rev2: { value: 567000 }, dilution: { value: -2.4 }, cash: { value: 56722 }, debt: { value: 80111 }, fcfTTM: { value: 136056 }, sbcTTM: { value: 13789 }, curRatio: { value: 1.5 }, roic: { value: 45 } };
  for (const k of o.drop || []) delete f[k];
  return { ticker: 'TFRT', name: 'Testfruit Inc.', sector: 'it', industry: 'Computer Hardware', sectorName: 'Information Technology', sectorPE: { value: 26, source: 'https://example.com/pe', period: 'Dec 2026' },
    fy1End: '2027-09-25', reportingCurrency: 'USD', marketCap: 4970000, history: hist(!o.noPe), fields: f };
};
const answers = (over = {}) => ({ ticker: 'TFRT', answers: Object.assign(Object.fromEntries(QIDS.map(k => [k, { a: 'yes', sure: 'high', why: 'אין סימן לבעיה', source: 'https://example.com/a' }])), Object.fromEntries(Object.entries(over).map(([k, v]) => [k, 'source' in v ? v : { ...v, source: 'https://example.com/' + k }]))) });


// אותה חברה מומצאת, כשהיא מדווחת בדולר טייוואני: כל הסכומים במטבע הדוחות, מחיר ושווי שוק בדולר, ויחס יחידה 1
const RATE = 0.031, MONEY = ['revTTM', 'revPeak', 'niTTM', 'niPeak', 'niRest', 'cash', 'debt', 'fcfTTM', 'sbcTTM', 'bvps', 'ffoPS', 'ni1', 'ni2', 'ni3', 'ni4', 'ni5', 'rev2'];
function foreign(cur, rate, fx) {
  const n = numbers(); n.reportingCurrency = cur;
  for (const k of MONEY) if (n.fields[k] && typeof n.fields[k].value === 'number') n.fields[k].value = n.fields[k].value / rate;
  for (const k of ['eps1', 'eps2', 'eps3', 'eps4', 'eps5']) delete n.fields[k];
  n.history = n.history.map(h => { const o = Object.assign({}, h); for (const k of ['revenue', 'netIncome', 'freeCashFlow', 'operatingCashFlow', 'operatingIncome', 'equity', 'dilutedEps']) if (typeof o[k] === 'number') o[k] = o[k] / rate; return o; });
  if (Array.isArray(n.revForecast)) n.revForecast = n.revForecast.map(r => Object.assign({}, r, { revenue: r.revenue / rate, netIncome: r.netIncome != null ? r.netIncome / rate : r.netIncome }));
  if (fx !== undefined) n.fx = fx;
  n.adrRatio = { value: 1, source: 'https://example.com/adr' };
  return n;
}
function page() {
  const errs = [], prompts = [], st = { nums: null, ans: answers(), fxReply: null, rc: null };
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', beforeParse(w) {
    w.addEventListener('error', e => errs.push(e.message));
    const RD = w.Date, NOW = Date.parse('2026-12-23T06:00:00Z');
    class FD extends RD { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } }
    w.Date = FD; w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    w.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
    const cp = o => o == null ? o : JSON.parse(JSON.stringify(o));
    w.claude = { use: async () => ({ limits: async () => ({ webSearch: true }), json: async p => { prompts.push(p); await wait(5);
      if (/comprehensive investment analysis/.test(p)) return { error: 'skip' }; if (/judge EVERY/i.test(p)) return cp(st.ans);
      if (/Re-check a few statements/.test(p)) return cp(st.rc); if (/exchange rate between the US dollar/.test(p)) return cp(st.fxReply); if (/Find a few missing figures/.test(p)) return { error: 'not_found' };
      return cp(st.nums); } }) };
  } });
  const w = dom.window, d = w.document;
  const go = async () => { d.getElementById('q').value = 'TFRT'; d.getElementById('goForm').dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(900); };
  const read = () => ({ verdict: (d.querySelector('#report .verdict') || {}).textContent || '', score: ((d.querySelector('#report') || {}).textContent || '').match(/ציון\s*(\d+)/)?.[1] || '',
    msg: (d.getElementById('goMsg') || {}).textContent || '', src: [...d.querySelectorAll('#srcList li')].map(x => x.textContent.replace(/\s+/g, ' ').trim()),
    fair: ((((d.querySelector('#report') || {}).textContent || '').match(/שווי הוגן היום:\s*\$?([\d,.]+)/) || [])[1] || '').replace(/\.$/, '') });
  return { w, d, st, errs, prompts, go, read };
}
const nNum = ps => ps.filter(p => /Search the web/.test(p) && /Return ONLY a JSON object/.test(p) && !/judge EVERY|exchange rate between|Find a few missing|comprehensive/.test(p)).length;
const nFx = ps => ps.filter(p => /exchange rate between the US dollar/.test(p)).length;
(async () => {
  // בסיס: אותה חברה בדולר
  let p = page(); p.st.nums = numbers(); for (const k of ['eps1', 'eps2', 'eps3', 'eps4', 'eps5']) delete p.st.nums.fields[k]; await wait(150); await p.go(); const base = p.read();
  ok(base.verdict && base.score, 'USD baseline runs', base);
  const same = (r, name) => { ok(r.verdict === base.verdict && r.score === base.score, name + ': same verdict and score as in dollars', { r: [r.verdict, r.score], base: [base.verdict, base.score] });
    const a = parseFloat(String(r.fair).replace(/,/g, '')), b = parseFloat(String(base.fair).replace(/,/g, '')); ok(a > 0 && Math.abs(a / b - 1) < 0.01, name + ': same fair value as in dollars', [r.fair, base.fair]); };

  // 1. שער תקין בתשובה: בלי בקשה נוספת
  p = page(); p.st.nums = foreign('TWD', RATE, { usdPerUnit: RATE, date: '2026-12-22', source: 'https://example.com/fx' }); await wait(150); await p.go(); let r = p.read();
  same(r, 'correct rate'); ok(nFx(p.prompts) === 0, 'correct rate: no extra rate request', nFx(p.prompts)); ok(!p.errs.length, 'correct rate: no errors', p.errs);

  // 2. שער חסר: בקשה קצרה אחת לשער, בשני הכיוונים, והניתוח ממשיך
  p = page(); p.st.nums = foreign('TWD', RATE); p.st.fxReply = { fx: { usdPerUnit: RATE, unitsPerUsd: 1 / RATE, date: '2026-12-23', source: 'https://example.com/fx2' } }; await wait(150); await p.go(); r = p.read();
  same(r, 'missing rate'); ok(nFx(p.prompts) === 1, 'missing rate: one rate request', nFx(p.prompts));
  ok(r.src.some(s => /שער המרה/.test(s) && /חיפוש נפרד/.test(s)), 'missing rate: sources say the rate came from a separate search', r.src.filter(s => /שער/.test(s)));

  // 3. שער הפוך בתשובה (דולר טייוואני לדולר): הופכים בלי בקשה נוספת, ומציינים זאת במקורות
  p = page(); p.st.nums = foreign('TWD', RATE, { usdPerUnit: 1 / RATE, date: '2026-12-22', source: 'https://example.com/fx' }); await wait(150); await p.go(); r = p.read();
  same(r, 'inverted rate'); ok(nFx(p.prompts) === 0, 'inverted rate: flipped without another request', nFx(p.prompts));
  ok(r.src.some(s => /הגיע הפוך/.test(s)), 'inverted rate: sources say it was flipped', r.src.filter(s => /שער/.test(s)));

  // 4. שער שגוי לגמרי ובקשה נוספת שלא מצאה: עוצרים, שומרים, וניסיון חוזר מבקש רק את השער
  p = page(); p.st.nums = foreign('TWD', RATE, { usdPerUnit: 3.1, date: '2026-12-22', source: 'https://example.com/fx' }); p.st.fxReply = { fx: {} }; await wait(150); await p.go(); r = p.read();
  ok(/לא מצאתי עכשיו שער המרה אמין/.test(r.msg) && /מה שנאסף נשמר/.test(r.msg) && !r.verdict, 'wrong rate: stops and says the collected data is kept', r.msg);
  const n1 = nNum(p.prompts);
  p.st.fxReply = { fx: { usdPerUnit: RATE, unitsPerUsd: 1 / RATE, date: '2026-12-23', source: 'https://example.com/fx3' } }; await p.go(); r = p.read();
  same(r, 'retry after wrong rate'); ok(nNum(p.prompts) === n1, 'retry: the big search is not sent again', [n1, nNum(p.prompts)]); ok(nFx(p.prompts) === 2, 'retry: one more rate request', nFx(p.prompts));

  // 5. תשובה שבה שני הכיוונים סותרים: לא מנחשים
  p = page(); p.st.nums = foreign('TWD', RATE); p.st.fxReply = { fx: { usdPerUnit: RATE, unitsPerUsd: 20 } }; await wait(150); await p.go(); r = p.read();
  ok(!r.verdict && /שער המרה אמין/.test(r.msg), 'contradicting directions: stops instead of guessing', r.msg);

  // 6. התשובה לבקשה הנפרדת הפוכה, בשני הכיוונים: מתקנים
  p = page(); p.st.nums = foreign('TWD', RATE); p.st.fxReply = { fx: { usdPerUnit: 1 / RATE, unitsPerUsd: 1 / RATE } }; await wait(150); await p.go(); r = p.read();
  same(r, 'separate answer inverted');

  // 7. מטבע קרוב ל־1: לא הופכים ולא מנחשים
  const inv = (c, x) => typeof p.w.fxInvertible === 'function' ? p.w.fxInvertible(c, x) : null;
  ok(inv('TWD', 32.3) === true && inv('TWD', 0.031) === false && inv('JPY', 150) === true, 'flip far-from-1 currencies only when the flip fits');
  ok(inv('EUR', 0.87) === false && inv('GBP', 0.75) === false && inv('CHF', 0.8) === false && inv('CAD', 1.38) === false && inv('XYZ', 32) === false, 'never flip currencies near 1 or unknown ones');
  p = page(); p.st.nums = foreign('EUR', 1.15, { usdPerUnit: 0.4, date: '2026-12-22', source: 'https://example.com/fx' }); p.st.fxReply = null; await wait(150); await p.go(); r = p.read();
  ok(!r.verdict && /שער המרה אמין/.test(r.msg) && nFx(p.prompts) === 1, 'euro with an unreasonable rate: asks once, then stops without guessing', [r.msg, nFx(p.prompts)]);

  // 8. שווי שוק חסר בחברה זרה: נכלל באותה בקשה קצרה
  p = page(); p.st.nums = foreign('TWD', RATE, { usdPerUnit: RATE }); delete p.st.nums.marketCap; p.st.fxReply = { fx: {}, marketCap: numbers().marketCap }; await wait(150); await p.go(); r = p.read();
  same(r, 'missing market cap'); ok(p.prompts.some(x => /exchange rate between the US dollar/.test(x) && /marketCap/.test(x)), 'missing market cap: asked in the short request');

  // 9. חיתוך טקסט: רק בסוף משפט או מילה
  const clip = p.w.clip;
  ok(typeof clip === 'function', 'clip exists');
  if (typeof clip === 'function') {
    const long = 'הטלפון והמערכת נהנים מביקוש חזק. אין איום אמין של טכנולוגיה חדשה שתחליף את המוצר המרכזי, אם כי אסטרטגיית הבינה המלאכותית של החברה מתעכבת יחסית למתחרים ועדיין לא הוכחה.';
    const c1 = clip(long, 60), c2 = clip('מילה '.repeat(40), 50);
    ok(c1 === 'הטלפון והמערכת נהנים מביקוש חזק.', 'clip ends at the last full sentence: ' + c1);
    ok(/מילה…$/.test(c2) && !/ מ…$/.test(c2) && c2.length <= 51, 'clip ends at a word with an ellipsis: ' + c2);
    ok(clip('קצר.', 50) === 'קצר.', 'short text stays whole');
  }
  // 10. תשובה ארוכה בשורת בדיקה: קצרה בשורה, והמלאה בפירוט
  p = page(); p.st.nums = numbers(); const longWhy = 'לקוח אחד אחראי ל־35% מההכנסות לפי הדוח השנתי. ' + 'החברה מוכרת גם דרך חנויות, אתר, מפיצים ומפעילות סלולר, אבל רוב ההכנסות מרוכזות אצל מיליוני לקוחות של אותו מפיץ. '.repeat(3);
  p.st.ans = answers({ noDependence: { a: 'no', sure: 'high', why: longWhy, source: 'https://example.com/10k' } }); await wait(150); await p.go();
  const li = [...p.d.querySelectorAll('#report .ckl li')].find(x => /לקוח/.test(x.textContent) && x.querySelector('.qfull')) || [...p.d.querySelectorAll('#report .ckl li')].find(x => /לקוח אחד|תלות/.test(x.textContent));
  const vv = li ? li.querySelector('.val').cloneNode(true) : null; if (vv && vv.querySelector('.qfull')) vv.querySelector('.qfull').remove(); const shown = vv ? vv.textContent.trim() : '', full = li && li.querySelector('.qfull') ? li.querySelector('.qfull > span').textContent : '';
  ok(shown.length < 260 && (/…$/.test(shown) || longWhy.includes(shown.replace(/^.*?:\s*/, '') + '.')), 'long answer line ends at a full sentence or with an ellipsis: ' + shown.slice(-40));
  ok(full.replace(/\s+/g, ' ').trim().length > shown.length && full.includes('מיליוני לקוחות'), 'full answer available under the short one', [shown.length, full.length]);

  // 11. חיפוש חוזר לשאלות חשובות שנענו בלי מקור: תשובה עם מקור מחליפה, תשובה בלי מקור לא
  p = page(); p.st.nums = numbers(); p.st.ans = answers({ noDependence: { a: 'yes', sure: 'medium', why: 'לפי ההיכרות עם הדוחות אין לקוח גדול', source: '' }, aiSafe: { a: 'yes', sure: 'low', why: 'אין איום ברור' } });
  p.st.rc = { ticker: 'TFRT', answers: { noDependence: { a: 'yes', sure: 'high', why: 'לפי הדוח השנתי לשנה שהסתיימה ב־26.09.2026, אין לקוח מעל 10% מההכנסות', source: 'https://example.com/10k', maxCustomerPct: 6 }, aiSafe: { a: 'yes', sure: 'low', why: 'עדיין לא ברור' } } };
  await wait(150); await p.go(); r = p.read();
  const nRc = p.prompts.filter(x => /Re-check a few statements/.test(x));
  ok(nRc.length === 1 && /noDependence/.test(nRc[0]) && /aiSafe/.test(nRc[0]) && !/- oneTime:/.test(nRc[0]), 'one re-check request, only for the weak vital questions', nRc.length);
  ok(r.src.some(s => /מהחיפוש החוזר/.test(s) && /אין לקוח מעל 10%/.test(s)), 'sourced re-check answer replaces the weak one', r.src.filter(s => /לקוח/.test(s)));
  ok(r.src.some(s => /אין איום ברור/.test(s) && /בביטחון נמוך/.test(s)), 'unsourced re-check answer does not replace the old one, which stays low', r.src.filter(s => /איום|בינה/.test(s)));
  p = page(); p.st.nums = numbers(); await wait(150); await p.go();
  ok(!p.prompts.some(x => /Re-check a few statements/.test(x)), 'no re-check when all vital answers are sourced');

  console.log(`v0929 tests: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
