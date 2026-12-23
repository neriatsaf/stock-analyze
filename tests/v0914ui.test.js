// גרסה 0.9.14, תיקונים מסקירת ההתאמה: חיפוש משלים לבדיקות שנשארו בלי נתון, תחזית הכנסות שנמדדת אחרת (בנקים), וניסוחים
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || process.env.SA_HTML, 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const w = new JSDOM(html, { runScripts: 'dangerously', url: 'https://x.test/', beforeParse(w) { w.scrollTo = () => {}; w.fetch = async () => ({ ok: false, json: async () => ({}) }); } }).window;
// 1. החיפוש המשלים מבקש גם נזילות, תשואה על ההון, מספר מניות, אחזקת בעלי עניין, תזרים ותגמול במניות
const need = w.fillNeeds({ fields: {}, history: [] }, 'USD');
for (const k of ['curRatio', 'roic', 'dilution', 'insiderPct', 'fcfTTM', 'sbcTTM']) ok(need.keys.includes(k), 'fill asks for ' + k);
ok(need.cf === true, 'fill asks for cash-flow history when it is missing');
ok(/cashHistory/.test(w.fillPrompt({ name: 'X', ticker: 'X' }, need, 'USD')), 'prompt asks for cashHistory');
// 2. התזרים מהחיפוש המשלים נכנס להיסטוריה בלי לדרוס נתון קיים
const out = { ticker: 'X', fields: {}, history: [{ year: 2024, fiscalYearEnd: '2024-12-31', netIncome: 10, freeCashFlow: 4 }] };
const got = w.mergeFill(out, { ticker: 'X', cashHistory: [{ year: 2024, fiscalYearEnd: '2024-12-31', freeCashFlow: 99, operatingCashFlow: 8 }, { year: 2025, fiscalYearEnd: '2025-12-31', netIncome: 12, freeCashFlow: 6 }] }, need);
ok(got.includes('cashHistory'), 'cash history merged');
ok(out.history[0].freeCashFlow === 4 && out.history[0].operatingCashFlow === 8, 'existing value kept, missing value filled: ' + JSON.stringify(out.history[0]));
ok(out.history.some(h => h.year === 2025 && h.freeCashFlow === 6), 'new year added');
// 3. תחזית ההכנסות לשנה שכבר דווחה רחוקה מאוד מההכנסות בדוח (בנק): אין צמיחה צפויה מהתחזית ואין תחזית בגרף
w.setFiscal(12);
let o = { _fyEndDate: '2025-12-31' };
w.applyEstimates(o, [{ year: 2025, date: '2025-12-31', rev: 184000 }, { year: 2026, date: '2026-12-31', rev: 208000 }, { year: 2027, date: '2027-12-31', rev: 217000 }, { year: 2028, date: '2028-12-31', rev: 228000 }], 280000, 2025, null, 280000);
ok(o.revGrowth3y === undefined && o._revF === undefined, 'no growth from a forecast measured differently: ' + o.revGrowth3y);
o = { _fyEndDate: '2025-12-31' };
w.applyEstimates(o, [{ year: 2025, date: '2025-12-31', rev: 270000 }, { year: 2027, date: '2027-12-31', rev: 300000 }, { year: 2028, date: '2028-12-31', rev: 320000 }], 280000, 2025);
ok(o.revGrowth3y > 0 && o._revF, 'normal company keeps the forecast growth: ' + o.revGrowth3y);
// 4. ניסוחים
ok(/כותבים שם של חברה, בעברית או באנגלית/.test(html), 'intro mentions Hebrew names');
ok(!/ומשמש כמרווח הביטחון/.test(html), 'no margin-of-safety text');
ok(/איך נקבע הציון/.test(html), 'score explanation in the information window');
ok(/גבולית, דורשת בדיקה או לא עומדת בכללים/.test(html), 'page description has the current verdicts');
ok(/nofcfData/.test(html) && /לא נמצא נתון של תזרים חופשי/.test(html), 'missing cash flow worded apart from negative');
ok(/צמחו ב־/.test(html), 'plural revenue wording');
ok(/מהחיפוש ברשת \(כ־5 שנים\)/.test(html), 'Claude page history source');
ok(/מהשווי`/.test(html) && !/'מתחת ל'}שווי/.test(html), 'history gap wording like the watchlist');
ok(/נשמרים עד \$\{L\.t\} מניות/.test(html), 'history window states its limits');
ok(/when: \(\) => MODE !== 'claude'/.test(html), 'risk-factor row hidden on the Claude page');
console.log(`v0914ui tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
