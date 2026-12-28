// בדיקות לדירוג ״מניות מובילות״: node tests/top.test.mjs
import assert from 'node:assert';
process.env.TOP_NO_RUN = '1';
const L = await import('../scripts/top-lib.mjs'), P = await import('../scripts/top-prices.mjs'), T = await import('../scripts/top-daily.mjs');
let n = 0; const ok = (name, f) => { f(); n++; };
ok('rank with ties', () => assert.deepEqual(L.rank01([3, 1, 2, 2]), [1, 0, 0.5, 0.5]));
ok('sectors', () => assert.deepEqual([6798, 3674, 2834, 4911, null].map(L.ff12), ['Money', 'BusEq', 'Hlth', 'Utils', null]));
ok('as-of drops late filings, late values and future floats', () => {
  const c = { sic: 1, years: [{ end: '2020-12-31', filed: '2021-02-20', ni: 1 }, { end: '2021-12-31', filed: '2022-02-20', ni: 2, gp: 5, fd: { gp: '2022-06-01' } }, { end: '2022-12-31', filed: '2023-02-20', ni: 3 }], float: [{ d: '2021-06-30', f: '2022-02-20', v: 10 }, { d: '2022-06-30', f: '2023-02-20', v: 12 }] };
  const a = L.asOf(c, '2022-03-31'); assert.equal(a.years.length, 2); assert.equal(a.years[1].gp, undefined); assert.equal(a.years[1].ni, 2); assert.equal(a.float.length, 1);
  assert.equal(L.asOf(c, '2022-06-30').years[1].gp, 5);
});
const mk = (t, sic, ni, ocf, capex, assets, eq, mcap, mom, ok = true) => ({ t, sic, mcap, mom, a: { cik: t, years: [{ end: '2026-01-01', ni, ocf, capex, assets, eq }] }, rules: { tested: ['a', 'b', 'c', 'd'], fails: ok ? [] : ['a'] } });
ok('score: cheap, profitable and rising company is first, a failed rule only blocks the list', () => {
  const xs = [mk('A', 3674, 100, 120, 10, 400, 300, 1000, 0.5), mk('B', 3674, 50, 60, 10, 400, 300, 1000, 0.1), mk('C', 3674, 40, 50, 10, 400, 300, 1000, 0), mk('D', 3674, 30, 40, 10, 400, 300, 1000, -0.1), mk('E', 3674, 20, 30, 10, 400, 300, 1000, -0.2, false)].map(L.measures);
  const s = L.score(xs); assert.equal(s[0].t, 'A'); assert.equal(s[0].s, 1); assert.equal(s[4].t, 'E'); assert.equal(s[4].ok, false);
});
ok('missing cash flow leaves a regular company out, but not a bank', () => { assert.equal(L.measures(mk('A', 3674, 1, null, 1, 5, 5, 10, 0)), null); assert.equal(L.measures(mk('B', 6021, 1, null, null, 5, 5, 10, 0)).q, 0.2); });
ok('profit without the minority share', () => { assert.equal(Math.round(L.niOf({ ni: 1798, eps: 8.97, sh: 162.2e6 })), 1455); assert.equal(L.niOf({ ni: 84969, eps: 74.33, sh: 1143e6 }), 84969); assert.equal(L.niOf({ ni: 100, eps: 50, sh: 100 }), 100); assert.equal(Math.round(L.niOf({ ni: 1798, eps: 8.97, sh: 162.2 })), 1455); });
ok('one share class', () => assert.deepEqual(L.oneClass([{ t: 'GOOGL', cik: 1 }, { t: 'GOOG', cik: 1 }, { t: 'X', cik: 2 }]).map(x => x.t), ['GOOGL', 'X']));
ok('price file', () => {
  const r = P.parse('SETTLEMENT DATE|CUSIP|SYMBOL|QUANTITY (FAILS)|DESCRIPTION|PRICE\n20261102|084670702|BRKB|5|X|500.5\n20261103|084670702|BRKB|5|X|.\n20261104|1|ZZZ|5|X|9\nTrailer record count 3', { BRKB: 'BRK.B' });
  assert.deepEqual(r, { 'BRK.B': [['20261102', 500.5, '084670702']] });
});
ok('half months', () => { assert.deepEqual(P.halves(new Date('2026-01-05'), 4), ['202601b', '202601a', '202512b', '202512a']); assert.equal(T.shift('202611b', -22), '202512b'); assert.equal(T.shift('202601a', -1), '202512b'); });
const e4 = [['2026-05-28', 250e6], ['2026-08-20', 1000e6]], flat = [['2026-05-28', 250e6], ['2026-08-20', 251e6]];
ok('split confirmed by share count, a fall is not a split, unknown is left out', () => {
  assert.deepEqual(T.jumpKind(['20260706', 0.251], e4), { k: 0.25 }); assert.deepEqual(T.jumpKind(['20260706', 0.51], flat), { k: 1 });
  assert.equal(T.jumpKind(['20261106', 0.5], flat), null); assert.deepEqual(T.jumpKind(['20260706', 2.05], flat, [['20250101', 'A']]), { k: 1 });
  assert.deepEqual(T.jumpKind(['20260706', 0.042], [['2026-02-10', 31.7e6], ['2026-07-20', 774.9e6]]), { k: 1 / 25 });
  assert.deepEqual(T.jumpKind(['20260116', 5.0068], [['2025-11-04', 2308e6], ['2026-02-02', 462e6]], [['20250101', 'A1'], ['20260116', 'A2']]), { k: 5 });
});
ok('series adjusts prices before a split, and drops a former owner of the ticker', () => {
  const S = { px: { X: { '202606b': [400, '20260630'], '202607a': [101, '20260714'] }, Y: { '202604b': [10.2, '20260430'], '202606a': [139, '20260612'] } }, jumps: { X: [['20260706', 0.25, 400]], Y: [['20260601', 13.6, 10.2]] }, cus: { X: [['20250101', '111111111']], Y: [['20250101', '222222222'], ['20260601', '333333333']] }, files: {} };
  assert.equal(T.series('X', S, { e: e4 }).p['202606b'][0], 100); assert.deepEqual(Object.keys(T.series('Y', S, null).p), ['202606a']);
});
ok('market value: share count before a split is multiplied, and a wrong share class is rejected', () => {
  const s = { p: { '202606b': [100, '20260630'] }, f: d => d < '20260706' ? 0.25 : 1 }, a = { years: [{ end: '2025-12-31', sh: 260e6 }], float: [{ d: '2026-06-30', v: 95000 }] };
  assert.equal(T.mcapOf({}, a, s, { e: [['2026-05-28', 250e6]] }, 110), 110000); assert.equal(Math.round(T.mcapOf({}, a, s, { e: [['2026-08-01', 1e6]] }, 110)), 114400);
});
ok('forward record: first list of the month, bought at the first price after it, against SPY', () => {
  const g = (a, b, c) => ({ '202612b': [a, '20261231'], '202701a': [b, '20270114'], '202701b': [c, '20270129'] }), ids = 'ABCDEFGHIJ'.split('');
  const S = { files: { '202612b': 1, '202701a': 1, '202701b': 1 }, jumps: {}, cus: {}, px: { SPY: g(100, 100, 102), ...Object.fromEntries(ids.map(t => [t, g(50, 10, 11)])) } };
  const H = T.track({ days: [{ d: '2026-12-28', ids }, { d: '2026-12-29', ids }, { d: '2027-01-02', ids }] }, S, {});
  assert.equal(H.cohorts.length, 2); assert.equal(H.cohorts[0].k, '202701a'); assert.deepEqual(H.cohorts[0].marks, { '202701b': [0.1, 0.02, 10] }); assert.equal(H.cohorts[1].k, '202701b');
});
const F = await import('../scripts/top-fresh.mjs');
ok('locked list opens only with its key, and shows nothing without it', () => {
  const o = { list: { top: [{ t: 'ZZQQ' }] }, history: { days: [] } }, b = F.seal(o, 'AbCdEf0123456789', '2026-12-28');
  assert.deepEqual(F.unseal(b, ' abcdef0123456789 '), o); assert.throws(() => F.unseal(b, 'abcdef0123456780'));
  assert.deepEqual(Object.keys(b).sort(), ['ct', 'date', 'it', 'iv', 'salt', 'v']); assert.ok(!JSON.stringify(b).includes('ZZQQ')); assert.equal((Buffer.from(b.ct, 'base64').length - 16) % 4096, 0);
});
ok('last close: yesterday before and during trading, today after it, nothing when unclear', () => {
  const now = new Date('2026-12-28T15:00:00Z'), ts = '2026-12-28T14:59:00Z', want = new Set(['A', 'BRK.B', 'OLD']), ref = { date: '2026-12-24T00:00:00.000Z', close: 690 };
  const r = (spyPrev, spyLast) => [{ ticker: 'spy', prevClose: spyPrev, tngoLast: spyLast, timestamp: ts }, { ticker: 'A', prevClose: 10, tngoLast: 11, timestamp: ts }, { ticker: 'BRK-B', prevClose: 500, tngoLast: 505, timestamp: ts }, { ticker: 'OLD', prevClose: 5, tngoLast: 5, timestamp: '2026-12-10T14:59:00Z' }, { ticker: 'NOTOURS', prevClose: 5, tngoLast: 5, timestamp: ts }];
  assert.deepEqual(F.closes(r(690, 700), want, now, ref), { A: [10, '20261224'], 'BRK.B': [500, '20261224'] });
  assert.deepEqual(F.closes(r(680, 690.5), want, now, ref).A, [11, '20261224']);
  assert.deepEqual(F.closes(r(680, 720), want, now, ref), {}); assert.deepEqual(F.closes(r(690, 700), want, now, null), {});
});
ok('small earnings per share: rounding is not a minority share', () => { assert.equal(L.niOf({ ni: 3.1, eps: 0.02, sh: 138.2e6 }), 3.1); assert.ok(L.niOf({ ni: 78.8, eps: 0.1, sh: 661.9e6 }) < 70); });
console.log(`top: ${n} passed`);
