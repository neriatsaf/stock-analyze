// בדיקות לסקריפט הדוחות: חוב שמושג חלקי הסתיר, אפס שהסתיר אגרות חוב, ופיצול שנספר פעמיים. נתונים מומצאים, בלי פנייה למאגר
// הרצה: EDGAR_NO_RUN=1 node tests/edgar-debt-splits.test.mjs
process.env.EDGAR_NO_RUN = '1';
const { compact } = await import('../scripts/edgar.mjs');
const { splitAdjust } = await import('../scripts/splits.mjs');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const F = (end, val, filed, start) => ({ end, val, filed, form: '10-K', fp: 'FY', ...(start ? { start } : {}) });
const yr = y => [`${y - 1}-01-01`, `${y - 1}-12-31`];
function co(ys, extra) {
  const g = { Revenues: { units: { USD: [] } }, NetIncomeLoss: { units: { USD: [] } } };
  for (const y of ys) { const [s, e] = yr(y), f = `${y}-02-15`; g.Revenues.units.USD.push(F(e, 1e10, f, s)); g.NetIncomeLoss.units.USD.push(F(e, 1e9, f, s)); }
  for (const [n, list] of Object.entries(extra)) { const u = n.startsWith('Weighted') ? 'shares' : n.startsWith('Earnings') ? 'USD/shares' : 'USD'; (g[n] ||= { units: {} }).units[u] = list; }
  return { entityName: 'Test', facts: { 'us-gaap': g } };
}
// 1. מושג חלקי (23) לא מסתיר את סך החוב (16,204)
let r = compact('T1', 1, co([2025, 2026], { LongTermDebt: [F('2025-12-31', 23e6, '2026-02-15')], DebtAndCapitalLeaseObligations: [F('2025-12-31', 16204e6, '2026-02-15')], LongTermDebtCurrent: [F('2025-12-31', 1209e6, '2026-02-15')] }));
let y = r.years.find(x => x.end === '2025-12-31');
ok(y && y.debtTot === 16204 && y.ltd === 23, 'total debt kept apart: ' + JSON.stringify(y));
// 2. אפס במושג הראשון לא מסתיר אגרות חוב להמרה
r = compact('T2', 1, co([2025, 2026], { LongTermDebtNoncurrent: [F('2025-12-31', 0, '2026-02-15')], ConvertibleLongTermNotesPayable: [F('2025-12-31', 1130.7e6, '2026-02-15')] }));
y = r.years.find(x => x.end === '2025-12-31');
ok(y && y.ltdNc === 1130.7, 'zero does not hide convertibles: ' + JSON.stringify(y));
const p = r._pit.find(x => x.end === '2025-12-31');
ok(p && p.ltdNc === 1130.7, 'same in point-in-time rows: ' + JSON.stringify(p));
// 3. פיצול 2:1 בסוף 2015. 2013 הוגש לראשונה רק בדוח של 2014, ו־2014 בדוח של 2014. שניהם תוקנו בדוח של 2015
const sh = [F('2013-12-31', 22.4e6, '2015-02-09', '2013-01-01'), F('2013-12-31', 44.8e6, '2016-02-10', '2013-01-01'),
  F('2014-12-31', 23.1e6, '2015-02-09', '2014-01-01'), F('2014-12-31', 46.2e6, '2016-02-10', '2014-01-01'),
  F('2015-12-31', 52.2e6, '2016-02-10', '2015-01-01')];
const eps = [F('2013-12-31', 1.07, '2015-02-09', '2013-01-01'), F('2013-12-31', 0.535, '2016-02-10', '2013-01-01'),
  F('2014-12-31', 1.56, '2015-02-09', '2014-01-01'), F('2014-12-31', 0.78, '2016-02-10', '2014-01-01'), F('2015-12-31', 1.06, '2016-02-10', '2015-01-01')];
r = compact('T3', 1, co([2014, 2015, 2016], { WeightedAverageNumberOfDilutedSharesOutstanding: sh, EarningsPerShareDiluted: eps }));
const a = splitAdjust(r.years);
const y13 = a.find(x => x.end === '2013-12-31'), y14 = a.find(x => x.end === '2014-12-31');
ok(y13 && Math.abs(y13.shA - 44.8) < 0.5 && Math.abs(y13.epsA - 0.535) < 0.01, 'split counted once in 2013: ' + JSON.stringify(y13 && { shA: y13.shA, epsA: y13.epsA }));
ok(y14 && Math.abs(y14.shA - 46.2) < 0.5, 'split counted in 2014: ' + (y14 && y14.shA));
// 6. טבלת הפירעון נשמרת כסכום אחד, ומושג חוב חלקי (חוב מובטח) נשמר גם לבד (0.9.16)
r = compact('T6', 1, co([2025, 2026], { SecuredDebt: [F('2025-12-31', 5503e6, '2026-02-15')], LongTermDebtCurrent: [F('2025-12-31', 15102e6, '2026-02-15')],
  LongTermDebtMaturitiesRepaymentsOfPrincipalInNextTwelveMonths: [F('2025-12-31', 15102e6, '2026-02-15')], LongTermDebtMaturitiesRepaymentsOfPrincipalInYearTwo: [F('2025-12-31', 9000e6, '2026-02-15')],
  LongTermDebtMaturitiesRepaymentsOfPrincipalInYearThree: [F('2025-12-31', 7000e6, '2026-02-15')], LongTermDebtMaturitiesRepaymentsOfPrincipalInYearFour: [F('2025-12-31', 5000e6, '2026-02-15')],
  LongTermDebtMaturitiesRepaymentsOfPrincipalInYearFive: [F('2025-12-31', 3257e6, '2026-02-15')] }));
y = r.years.find(x => x.end === '2025-12-31');
ok(y && y.debtMat === 39359 && y.ltdPart === 5503 && y.ltdNc === 5503 && !('m1' in y), 'repayment table total and part-only debt kept: ' + JSON.stringify(y));
// 7. פחות משלוש שנים בטבלה: אין סכום
r = compact('T7', 1, co([2025, 2026], { LongTermDebtMaturitiesRepaymentsOfPrincipalInNextTwelveMonths: [F('2025-12-31', 100e6, '2026-02-15')] }));
y = r.years.find(x => x.end === '2025-12-31');
ok(y && !('debtMat' in y), 'no total from a single year: ' + JSON.stringify(y));
// 8. הפירעון בשנה הקרובה לא נלקח כחלק השוטף (לרוב הוא כבר בתוך סך החוב), ונשמר לבד (0.9.17)
r = compact('T8', 1, co([2025, 2026], { LongTermDebtNoncurrent: [F('2025-12-31', 6016.9e6, '2026-02-15')], LongTermDebtMaturitiesRepaymentsOfPrincipalInNextTwelveMonths: [F('2025-12-31', 1940e6, '2026-02-15')],
  LongTermDebtMaturitiesRepaymentsOfPrincipalInYearTwo: [F('2025-12-31', 1500e6, '2026-02-15')], LongTermDebtMaturitiesRepaymentsOfPrincipalInYearThree: [F('2025-12-31', 1300e6, '2026-02-15')] }));
y = r.years.find(x => x.end === '2025-12-31');
ok(y && !('ltdCur' in y) && y.curM === 1940 && y.ltdNc === 6016.9, 'next-year repayment kept apart from the current part: ' + JSON.stringify(y));
console.log(`edgar tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
