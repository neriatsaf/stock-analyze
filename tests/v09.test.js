// בדיקות לגרסה 0.9.0: תיקוני סקירת השווי (מזומן עודף, בסיס רווח שלילי, בנק עם תשואה שלילית, קרן נדל״ן, הקשר בלבד),
// שיעורי בסיס, ובלי מחיר קנייה. הרצה: SA_HTML=path/to/stock-analyzer-vX.html node v09.test.js   (צריך jsdom)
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
  // מזומן שמול חוב לא מעלה את השווי לפי תזרים ולא מוריד את הצמיחה שהמחיר מניח
  E(`HIST = [{ y: 2023, ni: 900, rev: 9000 }, { y: 2024, ni: 950, rev: 9500 }, { y: 2025, ni: 1000, rev: 10000 }]; NIF = null; TTMY = null; BASISK = null;`);
  const dcfPair = E(`(() => { const x = { shares: 100, f: [1000, 1080, 1160, 1250], e: [] }; const a = { fcfTTM: 1000, sbcTTM: 0, price: 150, cash: 1000, debt: 1000, niTTM: 1000, country: 'us' };
    const b = { ...a, cash: 16000, debt: 16000 }; return [dcfVal(a, x, 0.1, 0, null).v, dcfVal(b, x, 0.1, 0, null).v, impliedG(a, x, { rf: 4.84 }).g, impliedG(b, x, { rf: 4.84 }).g]; })()`);
  ok(Math.abs(dcfPair[0] - dcfPair[1]) < 0.01, 'borrowed cash does not raise the cash-flow value', dcfPair);
  ok(Math.abs(dcfPair[2] - dcfPair[3]) < 0.001, 'borrowed cash does not change the implied growth', dcfPair);
  const netCash = E(`(() => { const x = { shares: 100, f: [1000, 1080], e: [] }; const a = { fcfTTM: 1000, sbcTTM: 0, price: 150, cash: 5000, debt: 1000, niTTM: 1000, country: 'us' }; return dcfVal(a, x, 0.1, 0, null).v - dcfVal({ ...a, cash: 1000 }, x, 0.1, 0, null).v; })()`);
  ok(Math.abs(netCash - 40) < 0.01, 'cash above debt still counts, per share', netCash);
  // רווח שלילי היום עם שנה קטנה וחיובית בעבר: הבסיס הוא התחזית, בלי ניפוח
  const blow = E(`(() => { HIST = [{ y: 2023, ni: 50, rev: 5000 }, { y: 2024, ni: -100, rev: 5200 }, { y: 2025, ni: -200, rev: 5400 }]; NIF = { [fyL(0)]: 1200 };
    const x = { shares: 100, f: [-200, 1500, 1700], e: [] }; const d = { fcfTTM: 1200, sbcTTM: 0, price: 30, cash: 0, debt: 0, niTTM: -200, country: 'us' };
    const v1 = dcfVal(d, x, 0.1, 0, null).v; HIST = [{ y: 2023, ni: -50, rev: 5000 }, { y: 2024, ni: -100, rev: 5200 }, { y: 2025, ni: -200, rev: 5400 }]; const v2 = dcfVal(d, x, 0.1, 0, null).v; return [v1, v2]; })()`);
  ok(blow[0] < blow[1] * 1.5 && blow[0] < 400, 'a small positive year does not blow up the cash-flow value', blow);
  // בנק עם תשואה שלילית על ההון: התרחיש הרע גרוע יותר
  const bank = E(`(() => { HIST = null; NIF = null; const d = { method: 'bank', bvps: 50, roe: -10, price: 30, country: 'us' }, x = { shares: 100, f: [], e: [] };
    return [valuation(d, x, 'value', {}, 'בינוני', 'bear').fair, valuation(d, x, 'value', {}, 'בינוני').fair]; })()`);
  ok(bank[0] <= bank[1], 'bank with a negative return on equity: the bad scenario is not better', bank);
  // קרן נדל״ן: כיסוי ריבית ותזרים מול רווח לא רלוונטיים
  const reit = E(`['icov', 'fcfq', 'ocfq'].map(id => CHECKS.find(c => c.id === id).run({ d: { method: 'reit', intCov: 1.5, fcfConv: -30, ocfConv: 60 }, x: {} }).s)`);
  ok(reit.every(s => s === 'skip'), 'REIT: interest coverage and cash-flow-to-profit checks do not apply', reit);
  ok(E(`CHECKS.find(c => c.id === 'dcfgap').ctx`) === 1, 'the gap between the two value methods is context only');
  ok(!E(`CHECKS.find(c => c.id === 'ocfq').heavy`), 'cash-backed profit has normal weight');
  ok(E(`methodOf(IND_BY['reit - mortgage'])`) === 'bank', 'mortgage REITs are valued by equity');
  ok(E(`indMult(IND_BY['real estate services']).m`) < 30, 'real estate services do not take the REIT sector multiple', E(`indMult(IND_BY['real estate services'])`));
  // שיעורי בסיס
  const br = E(`baseRate(0.16, 10000, 0.08)`);
  ok(br && br.p >= 4 && br.p <= 10 && Math.abs(br.med - 0.069) < 0.001, 'base rate for a mid-size company growing 5-15%', br);
  ok(Math.abs(E(`c5Of(0.2, 0.025)`) - 0.161) < 0.002, '20% fading to 2.5% is about 16% a year over 5 years');
  // מדינה: מפותחת בלי הנחה, מתפתחת עם הנחה
  ok(E(`[ctryOf('IE'), ctryOf('CH'), ctryOf('IL'), ctryOf('TW'), ctryOf('US'), ctryOf(null, 'Ireland'), ctryOf(null, 'China')].join()`) === 'dev,dev,dev,em,us,dev,em', 'country groups');
  ok(E(`emerging({ country: 'other' })`) === true, 'the old "other" value counts as emerging');
  // אין מחיר קנייה ואין תרחיש שמרני נפרד
  ok(E(`typeof conservative`) === 'undefined' && !w.document.getElementById('scen') && !w.document.getElementById('premQs'), 'no separate conservative case, scenario selector or premium questions');
  const fin = E(`finish({ target: 108.6, hz: 0.8, yrs: 1.8, h: 0.1 }, { price: 100 }, 'בינוני')`);
  ok(fin.buy === undefined && fin.pass === (fin.fair >= 100), 'pass follows fair value against the price, and no buy price', fin);
  console.log(`v09 tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}, 400);
