// בדיקות לגרסה 0.9.1: תיקונים מהסקירות של הקוד ושל המניות האמיתיות. חלק מהבדיקות מבוססות על הבדיקות של ג׳מיני.
// הרצה: SA_HTML=path/to/stock-analyzer-vX.html node v091.test.js   (צריך jsdom)
const { JSDOM } = require('jsdom');
const fs = require('fs');
// האפליקציה עטופה בבלוק, ולכן כאן מסירים את העטיפה כדי להגיע לפונקציות ולמשתנים מבפנים
const html = fs.readFileSync(process.env.SA_HTML, 'utf8').replace('<script>{\n', '<script>\n').replace('\n}</script>', '\n</script>');
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) pass++; else { fail++; console.log('FAIL', name, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : ''); } };
const errs = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', beforeParse(w) {
  w.addEventListener('error', e => errs.push(e.message)); w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
  w.fetch = async () => ({ ok: true, status: 200, json: async () => [] });
} });
const w = dom.window, E = s => w.eval(s);
setTimeout(() => {
  ok(!errs.length, 'page loads without errors', errs);
  // החלפת יחידה בדוחות (אלפים ליחידות) היא לא פיצול, ופיצול אמיתי עדיין מזוהה
  const cop = E(`splitAdjust([
    { end: '2020-12-31', ni: -2701, eps: -2.51, sh: 1072000, shF: 1072000, shR: 1072000000, epsF: -2.51, epsR: -2.51 },
    { end: '2021-12-31', ni: 8079, eps: 6.07, sh: 1328151, shF: 1328151, shR: 1328151000, epsF: 6.07, epsR: 6.07 },
    { end: '2022-12-31', ni: 18680, eps: 14.57, sh: 1282000000, shF: 1282000000, shR: 1282000000, epsF: 14.57, epsR: 14.57 },
    { end: '2023-12-31', ni: 10957, eps: 9.06, sh: 1210000000, shF: 1210000000, epsF: 9.06 }]).map(y => [y.epsA, y.shA && Math.round(y.shA)])`);
  ok(cop[1][0] === 6.07 && cop[0][0] === -2.51 && Math.abs(cop[1][1] - 1328) < 2, 'a switch from thousands to units is not a 1:1000 split', cop);
  const spl = E(`splitAdjust([{ end: '2022-12-31', ni: 700, eps: 7, sh: 100e6, shF: 100e6, shR: 200e6, epsF: 7, epsR: 3.5 }, { end: '2023-12-31', ni: 800, eps: 4, sh: 200e6, shF: 200e6, epsF: 4 }]).map(y => y.epsA)`);
  ok(spl[0] === 3.5 && spl[1] === 4, 'a real 2:1 split is still adjusted', spl);
  // ריבית זניחה בחברה בלי חוב לא הופכת את החוב ללא ידוע, וריבית גבוהה מול חוב חלקי כן
  // (השנים מוזזות קדימה מ־0.9.21: דוח שנתי בן יותר מ־470 יום לא נותן חוב של היום. המקרה עצמו לא השתנה)
  const panw = E(`(() => { const o = {}; mergeEdgar(o, { years: [
    { end: '2024-07-31', rev: 6893, opInc: 387.3, ni: 439.7, eq: 1748, ltd: 1991.5, ltdCur: 1991.5, cash: 1135.3, sti: 1254.7, intExp: 27.2 },
    { end: '2025-07-31', rev: 8028, opInc: 684, ni: 2578, eq: 5169, ltdCur: 963.9, cash: 1535, sti: 1043.6, intExp: 8.3 },
    { end: '2026-07-31', rev: 9222, opInc: 1243, ni: 1134, eq: 7824, ltdNc: 0, ltdCur: 0, cash: 2269, sti: 635, intExp: 3 }] }); return [o.debt, (o._roicH || []).length, median(o._roicH || [])]; })()`);
  ok(panw[0] === 0 && panw[1] === 3 && panw[2] > 0.15, 'tiny interest with no debt keeps debt known (zero)', panw);
  const part = E(`(() => { const o = {}; mergeEdgar(o, { years: [
    { end: '2024-12-31', rev: 5000, opInc: 1500, ni: 800, eq: 30000, ltdNc: 500, cash: 100, intExp: 900 },
    { end: '2025-12-31', rev: 5300, opInc: 1600, ni: 850, eq: 31000, ltdNc: 600, cash: 100, intExp: 950 }] }); return [o.debt ?? null, (o._roicH || []).length]; })()`);
  ok(part[0] === null && part[1] === 0, 'interest far above the found debt leaves debt unknown', part);
  ok(Math.abs(E(`shOfY({ sh: 716, ni: 8200, eps: 11.45 })`) - 716) < 1, 'shares reported in millions stay in millions');
  ok(Math.abs(E(`shOfY({ sh: 174264, ni: -245, eps: -1.41 })`) - 174.3) < 1, 'shares in thousands of a loss-maker are read right');
  // רווח שלילי השנה ובשנה הבאה, רווח רק בעוד שנתיים: בלי ניפוח
  const blow = E(`(() => { HIST = [{ y: 2023, ni: 20, rev: 3000 }, { y: 2024, ni: -40, rev: 3100 }, { y: 2025, ni: -50, rev: 3200 }]; NIF = null; TTMY = null; BASISK = null; FCFNI = null;
    const d = { price: 40, shares: 100, niTTM: -50, ni1: -10, ni2: 1000, ni3: 1100, fcfTTM: 900, sbcTTM: 200, cash: 500, debt: 1500, sectorMult: 16, histG: 8, country: 'us' };
    const x = derive(d); return dcfVal(d, x, 0.1, 0, null).v; })()`);
  ok(blow < 400, 'no cash-flow blow-up when profit only starts in two years', blow);
  // ענף מחזורי: ההורדה לא מעלה את התרחיש הרע ולא חותכת את הטוב בגלל תקרת התרחיש הרגיל
  const cyc = E(`(() => { HIST = [{ y: 2023, ni: 900, rev: 10000 }, { y: 2024, ni: 1000, rev: 10000 }, { y: 2025, ni: 1100, rev: 10000 }]; NIF = null; SECM = 20; REVF = null;
    const base = { price: 100, shares: 100, niTTM: 1100, ni1: 1500, ni2: 1400, ni3: 1300, rev2: 10000, sectorMult: 10, histRel: 1.5, marginAvg: 10, histG: 5, country: 'us' };
    const r = c => { const d = { ...base, cyc: c }, x = derive(d); return ['bear', null, 'bull'].map(s => valuation(d, x, 'value', {}, 'בינוני', s || undefined).fair); };
    return { no: r('no'), yes: r('yes') }; })()`);
  ok(cyc.yes[0] <= cyc.no[0] + 0.01 && cyc.yes[1] <= cyc.no[1] + 0.01 && cyc.yes[2] <= cyc.no[2] + 0.01, 'a cyclical cut never raises the bad, normal or good scenario', cyc);
  // בדיקות שחסר להן נתון
  ok(E(`CHECKS.find(c => c.id === 'lev').run({ d: { debt: 500, cash: 100, niTTM: null, method: 'pe' }, x: {}, type: 'value' }).s`) === 'na', 'debt check with no profit figure is missing data, not a fail');
  ok(E(`CHECKS.find(c => c.id === 'runway').run({ d: { cash: 10 }, x: { need: 0, needKnown: false, first: 2, f: [] } }).s`) === 'na', 'cash runway with an unknown year of losses is missing data, not a pass');
  ok(E(`excessCash({ cash: 5000, debt: null })`) === 0, 'unknown debt adds no cash to the value');
  ok(E(`spPE(2026)`) > 0, 'the current year has an index multiple');
  ok(E(`derive({ niTTM: -50, eps1: -0.5, eps2: 2, eps3: 3 }).first`) === 2, 'the first profitable year is found from per-share forecasts too');
  // גורמי סיכון רק מהדוחות האחרונים
  E(`window.__o = {}; mergeFilings(window.__o, { years: { 2014: { riskSim: 0.7, riskLen: 50000 }, 2013: { riskLen: 50000 }, 2024: { riskLen: 9 }, 2025: { riskSim: 0.99, riskLen: 50000 } } });`);
  ok(E(`window.__o.riskChg`) == null, 'risk factors are not compared on a 12-year-old filing');
  // צמיחה שהמחיר מניח: נוסח נכון מחוץ ל־5% עד 30%
  ok(/פחות מהחציון/.test(E(`brShort({ c5: 0.02, br: baseRate(0.02, 40000, 0.01) })`)), 'below 5%: compared with the median, no claim that most reached it', E(`brShort({ c5: 0.02, br: baseRate(0.02, 40000, 0.01) })`));
  ok(/30%/.test(E(`brShort({ c5: 0.48, br: baseRate(0.48, 3000, 0.2) })`)), 'above 30%: the share named is the share that reached 30%');
  ok(E(`(() => { const d = { method: 'bank', bvps: 50, roe: 12, price: 60, country: 'us' }; return valuation(d, { shares: 10, f: [], e: [] }, 'value', {}, 'נמוך').implWhy; })()`) === 'method', 'banks explain why there is no implied growth');
  // מטבע: רווח למניה מ־Alpha Vantage בדולר ליחידה בארה״ב מותאם למספר היחידות, ושער רחוק מ־1 לא מכווץ רווח בדולר
  const av = E(`(() => { setFiscal(12); const o = { name: 'AvAdr', _cur: 'EUR', price: 40, marketCap: 40000, shares: 2000, _ordSh: 2000, _niPerSh: 2000, revTTM: 10000, niTTM: 1739, _hist: [{ y: 2025, rev: 10000, ni: 1739 }], ni1: 4400, rev2: 12500 };
    toUsd(o, { rate: 1.15, date: '2026-12-22', src: 'test' }, 'AVADR', 2); return { shares: o.shares, ni1: o.ni1 }; })()`);
  ok(Math.abs(av.ni1 - 2200) < 10, 'per-share forecasts follow the US unit count', av);
  const tw = E(`(() => { const o = { name: 'TwdAdr', _cur: 'TWD', price: 180, marketCap: 933480, _ordSh: 25930, revTTM: 3000000, niTTM: 1200000, _hist: [{ y: 2024, rev: 2800000, ni: 1100000 }, { y: 2025, rev: 3000000, ni: 1200000 }], _past: [{ year: 2025, rev: 3000000 }], rev2: 3800000, _revF: { 2027: 3400000, 2028: 3800000 }, ni1: 42000, ni2: 48000 };
    toUsd(o, { rate: 0.031, date: '2026-12-22', src: 'test' }, 'TSM'); return o.ni1; })()`);
  ok(tw > 30000, 'USD profit forecasts are not shrunk by a local-currency revenue forecast', tw);
  const z = E(`(() => { const o = { name: 'BEU', _cur: 'EUR', price: 20, marketCap: 2000, _ordSh: 100, revTTM: 500, niTTM: 50, ni1: 0, ni2: 100, ni3: 150 }; toUsd(o, { rate: 1.15, date: '2026-12-22', src: 'test' }, 'BEU', 1); return [o.ni1, o.ni2]; })()`);
  ok(z[0] === 0 && z[1] > 0, 'a break-even forecast does not delete the other forecasts', z);
  const fn = E(`(() => { const o = { name: 'T', _cur: 'TWD', price: 180, marketCap: 933480, _ordSh: 25930, revTTM: 3000000, niTTM: 1200000, _fcfNi: 1200000, fcfTTM: 900000 }; toUsd(o, { rate: 0.031, date: '2026-12-22', src: 'test' }, 'TSM'); return o._fcfNi / o.fcfTTM; })()`);
  ok(Math.abs(fn - 1200 / 900) < 0.01, 'the profit of the cash-flow year is converted with the cash flow', fn);
  // הדגמה אחרי חברה עם שנת כספים אחרת חוזרת לדצמבר
  ok(E(`(() => { setFiscal(1); loadDemo('DEMO-V'); return FISC.m; })()`) === 12, 'a demo resets the fiscal calendar');
  console.log(`v091 tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}, 400);
