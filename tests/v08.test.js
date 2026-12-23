// בדיקות לגרסה 0.8.0: ענפים, מכפיל משולב, תזרים, מחזוריות לפי שוליים, ריבית, בנקים, נדל״ן, תגמול במניות, תרחישים, מחיר קנייה, נתוני המאגר האמריקאי.
// הכול על נתונים מדומים. הרצה: SA_HTML=path/to/stock-analyzer-vX.html node v08.test.js   (צריך jsdom)
const { JSDOM } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync(process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) pass++; else { fail++; console.log('FAIL', n, x !== undefined ? JSON.stringify(x).slice(0, 500) : ''); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const M = 1e6;
const inc = (y, rev, ni, sh, op, ie, eps, end = '12-31') => ({ date: `${y}-${end}`, fiscalYear: String(y), reportedCurrency: 'USD', revenue: rev * M, netIncome: ni * M, weightedAverageShsOutDil: sh * M, operatingIncome: op * M, interestExpense: ie * M, epsDiluted: eps });
function co(o = {}) {
  const sh = 1000, price = o.price || 100;
  const rows = [inc(2025, 10000, 1500, sh, 2000, 100, 1.5), inc(2024, 9000, 1300, sh, 1800, 100, 1.3), inc(2023, 8200, 1150, sh, 1600, 100, 1.15), inc(2022, 7500, 1000, sh, 1450, 100, 1.0), inc(2021, 7000, 900, sh, 1300, 100, 0.9)];
  if (o.margins) rows.forEach((r, i) => { r.netIncome = r.revenue * [0.2, 0.1, 0.1, 0.1, 0.1][i]; });
  if (o.ie) rows.forEach(r => { r.interestExpense = o.ie * M; });
  if (o.oneOff) { rows[0].netIncome = 150 * M; rows[0].epsDiluted = 0.15; }
  if (o.shGrow) rows.forEach((r, i) => { r.weightedAverageShsOutDil = sh * M * Math.pow(1 + o.shGrow, -i); });
  return {
    'search-symbol': [{ symbol: o.t || 'TEST', name: 'Test Co', exchange: 'NASDAQ', currency: 'USD' }], 'search-name': [],
    profile: [{ companyName: o.name || 'Test Co', price, marketCap: sh * M * price, country: 'US', sector: o.sector || 'Technology', industry: o.industry || 'Software - Application' }],
    'income-statement': rows,
    'balance-sheet-statement': [0, 1, 2, 3, 4].map(i => ({ totalStockholdersEquity: (o.eq || 8000) * M, totalDebt: 2000 * M, cashAndShortTermInvestments: 3000 * M, totalCurrentAssets: 6000 * M, totalCurrentLiabilities: 4000 * M })),
    'cash-flow-statement': rows.map(r => ({ date: r.date, freeCashFlow: r.netIncome * (o.fcfK ?? 1.1), operatingCashFlow: r.netIncome * (o.ocfK ?? 1.3), netIncome: r.netIncome, stockBasedCompensation: (o.sbc ?? 0) * M, depreciationAndAmortization: (o.dna ?? 300) * M })),
    ratios: o.noRatios ? [] : [2025, 2024, 2023, 2022].map(y => ({ date: `${y}-12-31`, priceToEarningsRatio: o.pe || 30 })),
    'analyst-estimates': [{ date: '2026-12-31', netIncomeAvg: 1700 * M, revenueAvg: 11000 * M, epsAvg: 1.7 }, { date: '2027-12-31', netIncomeAvg: 1900 * M, revenueAvg: 12000 * M, epsAvg: 1.9 }, { date: '2028-12-31', netIncomeAvg: 2100 * M, revenueAvg: 13000 * M, epsAvg: 2.1 }, { date: '2029-12-31', netIncomeAvg: 2300 * M, revenueAvg: 14000 * M, epsAvg: 2.3 }],
    'treasury-rates': o.noRate ? [] : [{ date: '2026-12-18', year10: 4.5 }]
  };
}
async function run(f, q, edgar, filings) {
  const errs = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/', beforeParse(w) {
    w.addEventListener('error', e => errs.push(e.message));
    const RD = w.Date, NOW = Date.parse('2026-12-20T12:00:00Z'); class FD extends RD { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } } w.Date = FD;
    w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = function () {};
    w.fetch = async u => {
      if (/data\/filings\//.test(u)) return filings ? { ok: true, status: 200, json: async () => filings } : { ok: false, status: 404, json: async () => ({}) };
      if (/data\/edgar\//.test(u)) return edgar ? { ok: true, status: 200, json: async () => edgar } : { ok: false, status: 404, json: async () => ({}) };
      const ep = (u.match(/stable\/([a-z-]+)/) || [])[1]; const r = /period=quarter/.test(u) ? [] : f[ep]; return { ok: true, status: 200, json: async () => r || [] };
    };
    w.localStorage.setItem('sa.key.fmp', 'fmpKEY1234fmpKEY1234igP5');
  } });
  const w = dom.window, d = w.document, $ = id => d.getElementById(id);
  await wait(150); $('q').value = q || 'TEST'; $('goForm').dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(500);
  const tx = s => [...d.querySelectorAll(s)].map(x => x.textContent.replace(/\s+/g, ' ').trim());
  const fv = k => $('f-' + k).value;
  return { errs, msg: $('goMsg').textContent, verdict: tx('#report .verdict')[0], lead: tx('#report .lead')[0] || '', calc: tx('#report .calc li'), scen: tx('#report .scen > div'), note: tx('#report .calc li').join(' '), rows: tx('#report table.stack tr'), srcs: tx('#srcList li'), impl: tx('#report .calc li').join(' '), kpis: tx('#report .kpi'), fv };
}
(async () => {
  // ענף, מכפיל משולב, ריבית, תרחישים ומחיר קנייה
  const a = await run(co());
  ok(!a.errs.length, 'no errors', a.errs);
  ok(a.fv('industry') === 'תוכנה יישומית' && a.fv('method') === 'pe', 'industry mapped from provider', [a.fv('industry'), a.fv('method')]);
  ok(Math.abs(parseFloat(a.fv('sectorMult')) - 15.6) < 0.2, 'industry multiple = sector multiple x relative', a.fv('sectorMult'));
  ok(a.calc.some(t => /ממוצע הנדסי משוקלל של 3 חישובים/.test(t)) && a.calc.some(t => /^מכפיל הענף:/.test(t)) && a.calc.some(t => /^המכפיל ההיסטורי של החברה:/.test(t)) && a.calc.some(t => /^התאמה לקצב הצמיחה:/.test(t)), 'three multiple parts shown', a.calc);
  ok(a.calc.some(t => /תשואת אג״ח ארה״ב ל־10 שנים \(4\.5%/.test(t)) && a.calc.some(t => /תשואה נדרשת לרמת סיכון בינוני: 9\.5%/.test(t)), 'required return = 10y yield + premium', a.calc.filter(t => /תשואה נדרשת/.test(t)));
  ok(a.scen.length === 3 && /^רע/.test(a.scen[0]) && /^טוב/.test(a.scen[2]), 'three scenarios', a.scen);
  const sv = a.scen.map(t => parseFloat((t.match(/\$([\d,.]+)/) || [])[1].replace(/,/g, '')));
  ok(sv[0] < sv[1] && sv[1] < sv[2], 'bear < base < bull', sv);
  ok(!/מחיר קנייה/.test(a.note) && a.kpis.some(k => /צמיחה שהמחיר מניח|המחיר מול טווח השווי/.test(k)), 'no separate buy price; the first number is implied growth or price vs range', [a.note, a.kpis]);
  ok(/שווי לפי תזרים מזומנים/.test(a.note) && a.rows.some(r => /^שתי שיטות השווי/.test(r)), 'DCF value and gap check', a.note);
  ok(['תזרים חופשי מול רווח', 'תשואה על ההון המושקע', 'כיסוי ריבית', 'נזילות לשנה הקרובה'].every(n => a.rows.some(r => r.startsWith(n))), 'new checks present', a.rows.map(r => r.slice(0, 25)));
  ok(a.rows.some(r => /^תזרים חופשי מול רווח.*110%.*עובר/.test(r)), 'FCF quality passes at 110%', a.rows.find(r => /^תזרים חופשי/.test(r)));
  ok(a.rows.some(r => /^כיסוי ריבית.*פי 20.*עובר/.test(r)), 'interest coverage 20x passes', a.rows.find(r => /^כיסוי ריבית/.test(r)));
  // ריבית חסרה: ברירת מחדל עם תאריך
  const nr = await run(co({ noRate: true }));
  ok(nr.calc.some(t => /4\.84%, ברירת המחדל באתר, 18\.12\.2026/.test(t)), 'default 10y yield with date', nr.calc.filter(t => /תשואה נדרשת/.test(t)));
  // תגמול במניות מנוכה מהרווח ומהתזרים
  const sb = await run(co({ sbc: 300 }));
  ok(sb.calc.some(t => /תגמול במניות .* נוכה מהרווח הצפוי/.test(t)) && /פחות תגמול במניות/.test(sb.calc.find(t => /^שווי לפי תזרים/.test(t)) || ''), 'stock compensation deducted', sb.calc.filter(t => /תגמול/.test(t)));
  // תזרים חלש מול רווח
  const wf = await run(co({ fcfK: 0.4 }));
  ok(wf.rows.some(r => /^תזרים חופשי מול רווח.*40%.*נכשל/.test(r)), 'weak FCF vs profit fails', wf.rows.find(r => /^תזרים חופשי/.test(r)));
  // מחזוריות לפי שולי רווח: ענף מחזורי עם שוליים הרבה מעל הממוצע
  const cy = await run(co({ industry: 'Semiconductors', margins: true }));
  ok(cy.fv('cyc') === 'yes' && cy.calc.some(t => /הענף מחזורי: שולי הרווח הצפויים .* חצי מהפער/.test(t)), 'cyclical cut by margins', cy.calc.filter(t => /מחזורי/.test(t)));
  const nc = await run(co({ industry: 'Software - Application', margins: true }));
  ok(!nc.calc.some(t => /מחזורי/.test(t)), 'no cyclical cut outside cyclical industries', nc.calc.filter(t => /מחזורי/.test(t)));
  // בנק: הון עצמי ותשואה עליו
  const bk = await run(co({ industry: 'Banks - Diversified', sector: 'Financial Services', eq: 10000, price: 15 }));
  ok(bk.fv('method') === 'bank' && bk.calc.some(t => /ההון העצמי למניה/.test(t)) && bk.calc.some(t => /^מכפיל הון:/.test(t)), 'bank valued by book value and return on equity', bk.calc.slice(0, 4));
  ok(bk.rows.some(r => /^תשואה על ההון העצמי/.test(r)) && bk.rows.some(r => /^תשואה על ההון המושקע.*לא רלוונטי/.test(r)), 'bank checks: return on equity instead of return on capital', bk.rows.filter(r => /תשואה על/.test(r)).map(r => r.slice(0, 60)));
  // קרן נדל״ן: תזרים מהנכסים
  const rt = await run(co({ industry: 'REIT - Retail', sector: 'Real Estate', dna: 900, price: 40 }));
  ok(rt.fv('method') === 'reit' && Math.abs(parseFloat(rt.fv('ffoPS')) - 2.4) < 0.01 && rt.calc.some(t => /התזרים מהנכסים/.test(t)), 'REIT valued by funds from operations', [rt.fv('ffoPS'), rt.calc.slice(0, 3)]);
  // נתונים מהמאגר האמריקאי: עשר שנים, שולי רווח ממוצעים ומכפיל בעבר לפי שווי הציבור
  const yrs = []; for (let y = 2016; y <= 2025; y++) yrs.push({ end: `${y}-12-31`, rev: 5000 + (y - 2016) * 600, ni: 500 + (y - 2016) * 110, ocf: 700 + (y - 2016) * 120, capex: 100, sbc: 50, opInc: 800 + (y - 2016) * 130, intExp: 80, eq: 6000, ltd: 2000, cash: 2500, curA: 6000, curL: 4000, eps: 0.5 + (y - 2016) * 0.11 });
  const ed = { t: 'TEST', upd: '2026-12-19', years: yrs, float: [2019, 2020, 2021, 2022, 2023, 2024, 2025].map(y => ({ d: `${y}-06-30`, v: (500 + (y - 2016) * 110) * 25 })) };
  const eg = await run(co({ noRatios: true }), 'TEST', ed);
  ok(eg.srcs.some(s => /דוחות שנתיים מ־2016 עד 2025 מהמאגר של רשות ניירות הערך האמריקאית/.test(s)), 'EDGAR history used and named', eg.srcs.filter(s => /היסטוריה/.test(s)));
  ok(eg.srcs.some(s => /^מכפיל בעבר: לפי \d שנים.*הערכה לפי שווי המניות שבידי הציבור/.test(s)) && parseFloat(eg.fv('histRel')) > 0.8, 'historical multiple from public float', [eg.fv('histRel'), eg.srcs.filter(s => /מכפיל בעבר/.test(s))]);
  const noEd = await run(co(), 'TEST', null);
  ok(noEd.srcs.some(s => /אין עדיין דוחות מהמאגר/.test(s)) && !!noEd.verdict, 'works without EDGAR data', noEd.srcs.filter(s => /היסטוריה/.test(s)));
  // כיול לפי הבדיקה לאחור: כיסוי ריבית נמוך הוא לתשומת לב בלבד, ונזילות ותזרים שוקלים יותר
  const ic = await run(co({ ie: 1000 }));
  ok(ic.rows.some(r => /^כיסוי ריבית.*לתשומת לב בלבד.*פי 2.*נכשל/.test(r)) && ic.verdict === a.verdict, 'low interest coverage is a warning only', [ic.verdict, a.verdict, ic.rows.find(r => /^כיסוי ריבית/.test(r))]);
  ok(a.rows.some(r => /^נזילות לשנה הקרובה.*משקל גבוה בציון/.test(r)) && a.rows.some(r => /^תזרים חופשי מול רווח.*משקל גבוה בציון/.test(r)), 'liquidity and cash flow carry more weight', a.rows.filter(r => /^(נזילות|תזרים חופשי)/.test(r)).map(r => r.slice(0, 120)));
  // גרסה 0.8.2: רווח שמגובה בתזרים, רכישה עצמית או הנפקה, ושווי הוגן כהקשר
  ok(a.rows.some(r => /^רווח שמגובה בתזרים מפעילות.*130%.*עובר/.test(r)) && a.rows.some(r => /^רכישה עצמית או הנפקה.*קטן ב־0%|^רכישה עצמית או הנפקה.*עובר/.test(r)), 'cash-backed profit and share count checks', a.rows.filter(r => /^(רווח שמגובה|רכישה עצמית)/.test(r)).map(r => r.slice(0, 160)));
  const wk = await run(co({ ocfK: 0.6, shGrow: 0.05 }));
  ok(wk.rows.some(r => /^רווח שמגובה בתזרים מפעילות.*60%.*נכשל/.test(r)) && wk.rows.some(r => /^רכישה עצמית או הנפקה.*גדל ב־5%.*נכשל/.test(r)) && wk.verdict !== 'עומדת בכללים', 'weak cash backing and share issuance fail', [wk.verdict, wk.rows.filter(r => /^(רווח שמגובה|רכישה עצמית)/.test(r)).map(r => r.slice(0, 160))]);
  const ex = await run(co({ price: 60 }));
  ok(ex.rows.some(r => /^תשואה צפויה מול הנדרש.*הקשר בלבד/.test(r)) && ex.verdict === a.verdict, 'an expensive price is context, not the verdict', [ex.verdict, a.verdict, ex.lead]);
  // גרסה 0.8.3: מדידות מהדוחות השנתיים
  const flOk = { v: 3, t: 'TEST', years: { 2025: { filed: '2025-02-20', riskSim: 0.997, riskLen: 50000, exec: 1 }, 2026: { filed: '2026-02-20', riskSim: 0.996, exec: 2 } } };
  const f1 = await run(co(), 'TEST', null, flOk);
  ok(f1.rows.some(r => /^שינוי בגורמי הסיכון בדוח השנתי.*שינוי של 0\.4%.*עובר/.test(r)) && !f1.rows.some(r => /^שינויים במנהלים הבכירים/.test(r)), 'risk-factor change read from filings; executive changes no longer shown (0.8.7)', f1.rows.filter(r => /^(שינוי בגורמי|שינויים במנהלים)/.test(r)).map(r => r.slice(0, 160)));
  const flBad = { v: 3, t: 'TEST', years: { 2025: { filed: '2025-02-20', riskSim: 0.99, riskLen: 50000, exec: 2 }, 2026: { filed: '2026-02-20', riskSim: 0.97, exec: 7 } } };
  const f2 = await run(co(), 'TEST', null, flBad);
  ok(f2.rows.some(r => /^שינוי בגורמי הסיכון בדוח השנתי.*שינוי של 3%.*נכשל/.test(r)) && f2.verdict !== 'עומדת בכללים', 'big risk-factor change fails', [f2.verdict, f2.rows.filter(r => /^(שינוי בגורמי|שינויים במנהלים)/.test(r)).map(r => r.slice(0, 160))]);
  const f3 = await run(co(), 'TEST', null, { v: 3, t: 'TEST', years: { 2025: { filed: '2025-02-20', riskSim: 0.997, riskLen: 50000, exec: 1 }, 2026: { filed: '2026-02-20', riskSim: 0.996, exec: 9 } } });
  ok(f3.verdict === f1.verdict, 'executive changes alone do not change the verdict', [f3.verdict, f1.verdict]);
  // גרסה 0.8.4: שנה עם הוצאה חד־פעמית לא מוחקת את התחזית, ושווי רחוק מאוד מהמחיר מסומן כבעיה בנתונים
  const one = await run(co({ oneOff: true, sbc: 900 }));
  const fv = s => parseFloat(String(s).replace(/[^0-9.]/g, ''));
  const fair1 = (one.scen.find(t => /רגיל/.test(t)) || '').match(/\$[\d,.]+/), fairA = (a.scen.find(t => /רגיל/.test(t)) || '').match(/\$[\d,.]+/);
  ok(fair1 && fairA && fv(fair1[0]) > fv(fairA[0]) * 0.4, 'a one-off profit drop does not wipe out the fair value', [fair1 && fair1[0], fairA && fairA[0], one.calc.filter(t => /בחלקה|תגמול/.test(t))]);
  const far = await run(co({ price: 4000 }));
  ok(/רחוק מאוד מהמחיר/.test(far.lead) && far.verdict === 'דורשת בדיקה', 'fair value far below price is flagged as a data problem', [far.verdict, far.lead]);
  // גרסה 0.8.5: פיצולי מניות, שנים במכפיל ההיסטורי, רווח בדוחות שנמוך מהתחזית, תזמון שנת היעד וצמיחה שהמחיר מניח
  // פיצול 4 ל־1 ב־2022: עד 2021 הרווח למניה כפי שהוגש גבוה פי 4. בדוח של 2022 שנת 2021 מופיעה מתוקנת (epsR), וכך מזהים את הפיצול
  const yrsS = yrs.map(y => { const yr = Number(y.end.slice(0, 4)); return yr <= 2021 ? { ...y, eps: y.eps * 4, epsR: yr === 2021 ? y.eps : y.eps * 4 } : { ...y, epsR: y.eps }; });
  const egS = await run(co({ noRatios: true }), 'TEST', { ...ed, years: yrsS });
  ok(egS.fv('histG') === eg.fv('histG') && parseFloat(eg.fv('histG')) > 0, 'earnings per share before a split are adjusted', [egS.fv('histG'), eg.fv('histG')]);
  // מיזוג: מספר המניות קפץ פי 1.5, אבל בדוח הבא השנה הקודמת לא תוקנה (shR שווה למקורי). זה לא פיצול, והדילול נשאר
  const yrsM = yrs.map(y => { const yr = Number(y.end.slice(0, 4)); const sh = yr >= 2023 ? 1500e6 : 1000e6; return { ...y, sh, shR: yr < 2025 ? sh : undefined, eps: y.ni / (sh / 1e6) }; });
  const egM = await run(co({ noRatios: true }), 'TEST', { ...ed, years: yrsM });

  // פיצול אמיתי 3 ל־2 עם מספר מניות מתוקן: אין דילול
  const yrsP = yrs.map(y => { const yr = Number(y.end.slice(0, 4)); const sh = yr >= 2023 ? 1500e6 : 1000e6; return { ...y, sh, shR: yr === 2022 ? 1500e6 : yr < 2025 ? sh : undefined, eps: y.ni / (sh / 1e6) }; });
  const egP = await run(co({ noRatios: true }), 'TEST', { ...ed, years: yrsP });
  ok(egP.fv('histG') === eg.fv('histG'), 'a split confirmed by the restated prior year is adjusted', [egP.fv('histG'), eg.fv('histG')]);
  ok(parseFloat(egM.fv('histG')) < parseFloat(egP.fv('histG')) - 3, 'a merger is not read as a split (the drop in earnings per share stays)', [egM.fv('histG'), egP.fv('histG')]);
  const egF = await run(co({ noRatios: true }), 'TEST', { ...ed, float: [2011, 2012, 2013, 2014].map(y => ({ d: `${y}-06-30`, v: 2000 })).concat(ed.float) });
  ok(egF.fv('histRel') === eg.fv('histRel'), 'public float older than the reports is not paired with a later year', [egF.fv('histRel'), eg.fv('histRel')]);
  const egD = await run(co({ noRatios: true }), 'TEST', ed);
  ok(egD.fv('debt') !== '' && egD.fv('cash') !== '', 'debt and cash available', [egD.fv('debt'), egD.fv('cash')]);
  ok(one.calc.some(t => /נמוך מאוד מהתחזית לשנה הנוכחית/.test(t)), 'profit far below the current-year forecast is measured from the forecast', one.calc.filter(t => /תחזית/.test(t)));
  ok(a.calc.some(t => /המחיר בתחילת שנת היעד/.test(t)), 'target year priced at its start with a forward multiple', a.calc.filter(t => /שנת היעד/.test(t)));
  ok(/המחיר מניח שהתזרים יצמח ב־/.test(a.impl) && /חברות בגודל דומה|חברה טיפוסית בשוק/.test(a.impl) && /ששרדו/.test(a.impl + ' ') === /חברות בגודל דומה/.test(a.impl), 'growth implied by the price shown, with base rates', a.impl);
  const pricey = await run(co({ price: 350 }));
  ok(/המחיר מניח שהתזרים יצמח/.test(pricey.impl) && /המחיר שווה פי \d+ מהרווח הצפוי/.test(pricey.impl), 'expensive stock explained by implied growth and multiple', pricey.lead);
  const qa = await run(co({ eq: 5000 }));
  ok(!qa.calc.some(t => /^חברת איכות/.test(t)), 'no quality premium since 0.8.7', qa.calc.filter(t => /איכות|מכפיל/.test(t)));
  // גרסה 0.8.6: שמות ענפים של הספק, בדיקת חוב בבנק, ושווי לפי תזרים בלי ספירה כפולה של רכישה עצמית
  const au = await run(co({ industry: 'Auto - Manufacturers', sector: 'Consumer Cyclical' }));
  ok(au.fv('industry') !== '', 'provider industry names with a dash are recognized', au.fv('industry'));
  ok(bk.rows.some(r => /^חוב.*בבנק החוב הוא חומר הגלם/.test(r)), 'debt check skipped for banks', bk.rows.filter(r => /^חוב/.test(r)).map(r => r.slice(0, 80)));
  const bb = await run(co({ shGrow: -0.05 }));
  const dcfOf = t => { const m = String(t.note).match(/שווי לפי תזרים מזומנים: \$([\d,.]+)/); return m ? parseFloat(m[1].replace(/,/g, '')) : null; };
  ok(dcfOf(bb) != null && dcfOf(a) != null && Math.abs(dcfOf(bb) / dcfOf(a) - 1) < 0.02, 'cash-flow value does not count buybacks twice', [dcfOf(bb), dcfOf(a)]);
  // גרסה 0.8.8: בלי קפיצה בענף מחזורי בהורדה קטנה, תרחיש שמרני בבנק ובקרן נדל״ן, תזרים שלילי, ומכפיל הון כשהצמיחה קרובה לתשואה הנדרשת
  const chem = k => { const c = co({ industry: 'Chemicals', sector: 'Basic Materials', price: 50, noRatios: true });
    c['income-statement'] = [2025, 2024, 2023, 2022].map(y => inc(y, 10000, 1000, 1000, 1300, 80, 1.0));
    c['cash-flow-statement'] = c['income-statement'].map(r => ({ date: r.date, freeCashFlow: r.netIncome, operatingCashFlow: r.netIncome * 1.2, netIncome: r.netIncome, stockBasedCompensation: 0 }));
    c['analyst-estimates'] = [{ date: '2027-12-31', netIncomeAvg: 1000 * M, revenueAvg: 10000 * M, epsAvg: 1.0 }, { date: '2028-12-31', netIncomeAvg: 1000 * k * M, revenueAvg: 10000 * M, epsAvg: 1.0 * k }]; return c; };
  const fairOf = r => { const t = r.calc.find(x => /^שווי הוגן היום/.test(x)); const m = t && t.match(/\$([\d,.]+)/); return m ? parseFloat(m[1].replace(/,/g, '')) : null; };
  const ch0 = await run(chem(1)), ch1 = await run(chem(1.02));
  ok(fairOf(ch0) && fairOf(ch1) && fairOf(ch1) / fairOf(ch0) < 1.06, 'cyclical: a tiny margin step above the average does not jump the value', [fairOf(ch0), fairOf(ch1)]);
  ok(bk.scen.length === 3 && parseFloat(bk.scen[0].replace(/[^\d.]/g, '')) < parseFloat(bk.scen[2].replace(/[^\d.]/g, '')), 'bank: the bad scenario lowers the value (range shown)', bk.scen);
  ok(rt.scen.length === 3 && parseFloat(rt.scen[0].replace(/[^\d.]/g, '')) < parseFloat(rt.scen[2].replace(/[^\d.]/g, '')), 'REIT: the bad scenario lowers the value (range shown)', rt.scen);
  ok(rt.rows.some(r => /^תשואה על ההון המושקע.*התזרים מהנכסים/.test(r)), 'REIT: return on capital row says the value uses funds from operations', rt.rows.filter(r => /^תשואה על/.test(r)).map(r => r.slice(0, 90)));
  const nf = await run(co({ fcfK: -0.3 }));
  ok(nf.rows.some(r => /^שתי שיטות השווי.*תזרים שלילי/.test(r)), 'negative free cash flow shown as a finding, not as missing', nf.rows.filter(r => /^שתי שיטות/.test(r)).map(r => r.slice(0, 120)));
  const bh = await run(co({ industry: 'Banks - Diversified', sector: 'Financial Services', eq: 10000, price: 15, noRate: true }));
  { const m = bh.calc.find(t => /^מכפיל הון:/.test(t)); const v = m && parseFloat(m.replace(/^מכפיל הון:\s*/, '')); ok(v > 0.5, 'bank price-to-book multiple never flips when growth nears the required return', bh.calc.filter(t => /מכפיל/.test(t))); }
  console.log(`v08 tests: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
