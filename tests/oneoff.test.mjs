// בדיקות לסכומים חד־פעמיים בבדיקת החוב: node tests/oneoff.test.mjs
import assert from 'node:assert';
process.env.TOP_NO_RUN = '1'; process.env.EDGAR_NO_RUN = '1';
const { addOneOff } = await import('../scripts/oneoff.mjs');
let n = 0; const ok = (name, f) => { f(); n++; };
const M = 1e6, Y = [2022, 2023, 2024, 2025], fy = (y, v) => ({ start: `${y}-01-01`, end: `${y}-12-31`, val: v * M, form: '10-K', filed: `${y + 1}-02-10` }), qt = (y, v) => ({ start: `${y}-01-01`, end: `${y}-09-30`, val: v * M, form: '10-Q', filed: `${y}-11-01` });
const T = { rd: 'ResearchAndDevelopmentAssetAcquiredOtherThanThroughBusinessCombinationWrittenOff', gw: 'GoodwillImpairmentLoss', all: 'AssetImpairmentCharges', sale: 'GainLossOnSaleOfBusiness', disc: 'IncomeLossFromDiscontinuedOperationsNetOfTax', end: 'GainLossOnContractTermination' };
const run = (f, q = {}, y = {}) => { const c = { years: Y.map(e => ({ end: `${e}-12-31`, ni: 1000, assets: 50000, ...(e === 2025 ? y : {}) })), q: { end: '2026-09-30', ni: 1000, assets: 50000, ...q } }; addOneOff(c, { 'us-gaap': Object.fromEntries(Object.entries(f).map(([k, r]) => [T[k], { units: { USD: r } }])) }); return [c.years[3].oo || null, c.q.oo || null]; };
ok('acquired research: after 21%, in the four quarters', () => assert.deepEqual(run({ rd: [fy(2025, 100), qt(2025, 50), qt(2026, 5000)] }, { ni: -3000 }), [null, [['rd', 5050, 3989.5]]]));
ok('goodwill in full, other impairments after tax and without the goodwill part', () => assert.deepEqual(run({ gw: [fy(2025, 500)], all: [fy(2025, 700)] })[0], [['imp', 700, 658]]));
ok('gains are taken off in the same way', () => { assert.deepEqual(addOneOff({ years: Y.map(e => ({ end: `${e}-12-31`, ni: 1000, assets: 50000 })) }, { "us-gaap": { GainLossOnDispositionOfAssets1: { units: { USD: [fy(2025, 2989)] } }, AssetImpairmentCharges: { units: { USD: [fy(2025, 1000)] } } } }).years[3].oo, [["imp", 1000, 790], ["sale", -2989, -2361.3]]); assert.deepEqual(run({ sale: [fy(2025, 800)] })[0], [['sale', -800, -632]]); assert.deepEqual(run({ sale: [fy(2025, -800)] })[0], [['sale', 800, 632]]); assert.deepEqual(run({ end: [qt(2025, 0), qt(2026, 1472)] })[1], [['end', -1472, -1162.9]]); });
ok("sale tags that disagree on the sign are not counted", () => assert.equal(addOneOff({ years: Y.map(e => ({ end: `${e}-12-31`, ni: 1000, assets: 50000 })) }, { "us-gaap": { GainLossOnDispositionOfAssets1: { units: { USD: [fy(2025, 173)] } }, GainLossOnSaleOfPropertyPlantEquipment: { units: { USD: [fy(2025, -897)] } } } }).years[3].oo, undefined));
ok('small items stay in the profit', () => assert.deepEqual(run({ sale: [fy(2025, 100)] }), [null, null]));
ok('an item of every year is not one-off, only the part above the usual level', () => { assert.equal(run({ rd: [fy(2022, 900), fy(2023, 1000), fy(2024, 1100), fy(2025, 1050)] })[0], null); assert.deepEqual(run({ rd: [fy(2022, 900), fy(2023, 1000), fy(2024, 1100), fy(2025, 3000)] })[0], [['rd', 2000, 1580]]); assert.equal(run({ rd: [fy(2022, 900), fy(2023, 1000), fy(2024, 1100)] })[0], null); });
ok('discontinued operations are after tax, and nothing is counted twice', () => {
  assert.deepEqual(run({ disc: [fy(2025, 600)] })[0], [['disc', -600, -600]]); assert.deepEqual(run({ disc: [fy(2025, 600)], sale: [fy(2025, 500)] })[0], [['disc', -600, -600]]);
  assert.deepEqual(run({ disc: [fy(2025, 200)], sale: [fy(2025, 900)] })[0], [['sale', -900, -711]]); assert.deepEqual(run({ disc: [fy(2025, -300)], sale: [fy(2025, 900)] })[0], [['sale', -900, -711], ['disc', 300, 300]]);
});
ok('only the share of the common holders', () => { assert.deepEqual(run({ end: [qt(2025, 0), qt(2026, 1000)] }, { ni: 1000, niA: 750 })[1], [['end', -1000, -592.5]]); assert.deepEqual(run({ gw: [fy(2025, 400)] }, {}, { ni: 500, niF: 1000 })[0], [['imp', 400, 200]]); });
ok('minority owners who lost money bore part of the cost', () => { assert.deepEqual(run({ gw: [fy(2025, 400)] }, {}, { ni: 1000, niF: 900 })[0], [['imp', 400, 300]]); assert.equal(run({ gw: [fy(2025, 158)] }, {}, { ni: 1000, niF: 900 })[0], null); });
ok('four quarters: nothing is guessed', () => {
  assert.deepEqual(run({ gw: [fy(2025, 500), qt(2025, 500)] }), [[['imp', 500, 500]], null]); // היה לפני תחילת ארבעת הרבעונים
  assert.deepEqual(run({ gw: [fy(2025, 500), qt(2025, 0)] })[1], [['imp', 500, 500]]); assert.equal(run({ gw: [fy(2025, 500)] })[1], null); // לא ידוע מתי בשנה
});
ok('earlier years: each against the three years before it', () => {
  const c = { years: Y.map(e => ({ end: `${e}-12-31`, ni: 1000, assets: 50000 })) }; addOneOff(c, { 'us-gaap': { [T.sale]: { units: { USD: [fy(2023, 2000), fy(2024, 100)] } } } });
  assert.deepEqual(c.years.map(y => y.oo || null), [null, [['sale', -2000, -1580]], null, null]);
});
ok('an amount larger than all the assets, and no tags: the reported profit stays', () => { assert.deepEqual(run({ gw: [fy(2025, 90000)] }), [null, null]); assert.deepEqual(run({}), [null, null]); });
console.log(`oneoff: ${n} passed`);
