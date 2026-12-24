// בדיקות לגרסה 0.9.31 בדף בקלוד: שם השאלה החשובה הפתוחה מופיע במשפט המסקנה. התשתית מועתקת מ־v0929.test.js.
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
(async () => {
  // כל התשובות עם מקור, חוץ מאירועים חד־פעמיים שלא נענתה: המסקנה גבולית, והשאלה בשם
  let p = page(); p.st.nums = numbers(); const an = answers(); delete an.answers.oneTime; p.st.ans = an; await wait(150); await p.go();
  const lead = (p.d.querySelector('#report .lead') || {}).textContent || '', verdict = (p.d.querySelector('#report .verdict') || {}).textContent || '';
  ok(!p.errs.length, 'no errors', p.errs);
  ok(verdict === 'גבולית' && /שאלו?ת? חשוב/.test(lead), 'important question open: borderline', [verdict, lead]);
  ok(/״אירועים חד־פעמיים״/.test(lead), 'the open important question is named in the sentence', lead);
  // שתי שאלות חשובות פתוחות: שתיהן בשם
  p = page(); p.st.nums = numbers(); const an2 = answers(); delete an2.answers.oneTime; delete an2.answers.cyclical; p.st.ans = an2; await wait(150); await p.go();
  const lead2 = (p.d.querySelector('#report .lead') || {}).textContent || '';
  if (/שאלות חשובות/.test(lead2)) ok(/״אירועים חד־פעמיים״/.test(lead2) && /״/.test(lead2.replace('״אירועים חד־פעמיים״', '')), 'two open important questions are both named', lead2);
  console.log(`v0931c tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
