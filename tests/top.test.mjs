// בדיקות לדירוג ״מניות מובילות״: node tests/top.test.mjs
import assert from 'node:assert';
import { due } from '../scripts/due.mjs';
process.env.TOP_NO_RUN = '1';
import fs from 'node:fs';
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
ok('no profitability figure leaves a company out, a missing free cash flow does not', () => {
  assert.equal(L.measures(mk('A', 3674, 1, null, 1, 5, 5, 10, 0)), null); assert.equal(L.measures(mk('B', 6021, 1, null, null, 5, 5, 10, 0)).q, 0.2);
  const x = L.measures(mk('A', 3674, 1, 2, undefined, 5, 5, 10, 0)); assert.equal(x.fp, null); assert.deepEqual(x.g, ['fcf']); assert.equal(L.measures(mk('A', 3674, null, 2, 1, 5, 5, 10, 0)), null);
});
ok('missing free cash flow never helps: own profit rank, not above the middle of the sector', () => {
  const xs = [5, 4, 3, 2, 1].map((n, i) => mk('ABCDE'[i], 3674, n * 10, 100, 100 - n * 10, 400, 300, 1000, 0)); const full = Object.fromEntries(L.score(xs.map(x => L.measures(x))).map(x => [x.t, x.V]));
  for (const t of ['A', 'E', 'C']) { const ys = xs.map(x => x.t === t ? mk(t, 3674, x.a.years[0].ni, 100, undefined, 400, 300, 1000, 0) : x), v = L.score(ys.map(x => L.measures(x))).find(x => x.t === t).V; assert.ok(v <= full[t], t + v); if (t === 'A') assert.equal(v, 0.75); if (t === 'E') assert.equal(v, 0); }
});
ok('negative equity of a financial company: the lowest profitability', () => {
  const xs = [100, 50, -20, 80, -900].map((eq, i) => L.measures(mk('ABCDE'[i], 6021, 10, 5, null, 400, eq, 1000, 0))); assert.deepEqual(xs[2].g, ['eq']); const s = L.score(xs), q = t => s.find(x => x.t === t).Q; assert.equal(q('C'), q('E')); assert.ok(q('C') < q('A') && q('A') < q('B')); assert.ok(s.every(x => Number.isFinite(x.s)));
  assert.equal(L.measures(mk('Z', 6021, 10, 5, null, 400, undefined, 1000, 0)), null);
});
ok('three annual reports: shares are checked over two years. An unknown debt keeps the company off the list', () => {
  const y = (e, sh, o) => ({ end: e + '-12-31', filed: (+e + 1) + '-02-20', rev: 1000, ni: 100, ocf: 150, capex: 20, opInc: 140, eq: 800, assets: 1500, cash: 50, curA: 300, curL: 200, sh, eps: 100e6 / sh, ltd: 100, intExp: 5, ...o });
  const run = (a, b, o) => { const c = { t: 'T', sic: 3674, years: [y('2023', a, o), y('2024', a, o), y('2025', b, o)], float: [{ d: '2025-06-30', v: 5000 }] }; return L.rules(L.asOf(c, '2026-12-28', true), null, '2026-12-28'); };
  const r = run(100e6, 100e6), g = run(100e6, 110e6), u = run(100e6, 100e6, { ltd: undefined, intExp: 60 }); assert.ok(r.tested.includes('shares') && !r.fails.length && !r.noDebt, JSON.stringify(r)); assert.ok(g.fails.includes('shares')); assert.equal(u.noDebt, true);
  assert.equal(L.measures({ t: 'T', sic: 3674, mcap: 10, mom: 0, a: { years: [y('2025', 1)] }, rules: { ...u, fails: [], tested: ['a', 'b', 'c', 'd'] } }).ok, false);
});
ok('profit of the common holders comes from the filings, only for a gap over 5%', () => { assert.equal(L.niOf({ ni: 496, niA: -54.8, eps: -0.24, sh: 231.8e6 }), -54.8); assert.equal(L.niOf({ ni: 4357, niA: 984 }), 984); assert.equal(L.niOf({ ni: 1054, niA: 1043 }), 1054); assert.equal(L.niOf({ ni: 4152 }), 4152); });
ok('price file', () => {
  const r = P.parse('SETTLEMENT DATE|CUSIP|SYMBOL|QUANTITY (FAILS)|DESCRIPTION|PRICE\n20261102|084670702|BRKB|5|X|500.5\n20261103|084670702|BRKB|5|X|.\n20261104|1|ZZZ|5|X|9\nTrailer record count 3', { BRKB: 'BRK.B' });
  assert.deepEqual(r, { 'BRK.B': [['20261102', 500.5, '084670702']] });
});
ok('a company that changed its ticker is found by the security identifier', () => {
  const f = 'D|CUSIP|SYMBOL|Q|N|P\n20260105|064058100|BK|5|X|110\n20260106|09248L106|BNY|5|X|10\n20260107|438516106|HON|5|X|190\n20260107|438516205|HONW|5|X|460', w = { BNY: 'BNY', HON: 'HON' };
  assert.deepEqual(P.parse(f, w, { '064058100': 'BNY', 438516205: 'HON' }), { BNY: [['20260105', 110, '064058100']], HON: [['20260107', 190, '438516106']] });
});
{ const { capexLines, applyCf } = await import('../scripts/cashflow.mjs'), p = { dates: ['Dec. 31, 2025', 'Dec. 31, 2024'], rows: [{ label: 'Capital expenditures', sec: 'Investing', vals: [-719, -649] }, { label: 'Turnaround — costs', sec: 'Investing', vals: [-990, null] }, { label: 'Capital expenditures', sec: 'Investing | Partners', vals: [-71, -250] }] };
  ok('capital spending from the cash flow statement: named lines only, a missing line means no figure', () => {
    assert.deepEqual(capexLines({ all: ['Capital expenditures', 'Turnaround - costs'] }, p), { '2025-12-31': 1780, '2024-12-31': 899 }); assert.deepEqual(capexLines({ first: ['capital expenditures'] }, p), { '2025-12-31': 719, '2024-12-31': 649 }); assert.deepEqual(capexLines({ first: ['Turn*'] }, p)['2025-12-31'], 990);
    assert.equal(capexLines({ first: ['Capital expenditures', 'Software'] }, p), null); assert.equal(capexLines({ first: ['X'] }, { ...p, rows: [{ label: 'X', sec: '', vals: [5, 5] }] }), null);
    const c = { years: [{ end: '2024-12-31' }, { end: '2025-12-31', capex: 3 }] }; assert.equal(applyCf(c, { y: { '2025-12-31': 1780 } }), 1); assert.deepEqual(c.years, [{ end: '2024-12-31' }, { end: '2025-12-31', capex: 1780 }]);
  }); }
ok('half months', () => { assert.deepEqual(P.halves(new Date('2026-01-05'), 4), ['202601b', '202601a', '202512b', '202512a']); assert.equal(T.shift('202611b', -22), '202512b'); assert.equal(T.shift('202601a', -1), '202512b'); });
const e4 = [['2026-05-28', 250e6], ['2026-08-20', 1000e6]], flat = [['2026-05-28', 250e6], ['2026-08-20', 251e6]];
ok('split confirmed by share count, a fall is not a split, unknown is left out', () => {
  assert.deepEqual(T.jumpKind(['20260706', 0.251], e4), { k: 0.25 }); assert.deepEqual(T.jumpKind(['20260706', 0.51], flat), { k: 1 });
  assert.equal(T.jumpKind(['20261106', 0.5], flat), null); assert.deepEqual(T.jumpKind(['20260706', 2.05], flat, [['20250101', 'A']]), { k: 1 });
  assert.deepEqual(T.jumpKind(['20260706', 0.042], [['2026-02-10', 31.7e6], ['2026-07-20', 774.9e6]]), { k: 1 / 25 });
  assert.deepEqual(T.jumpKind(['20260116', 5.0068], [['2025-11-04', 2308e6], ['2026-02-02', 462e6]], [['20250101', 'A1'], ['20260116', 'A2']]), { k: 5 });
});
const X = await import('../scripts/top-splits.mjs');
ok('split ratio is read from the wording of a company notice', () => {
  const r = (t, d = '2026-11-23') => X.ratios(X.plain(t), d);
  assert.deepEqual(r('approved an eight-for-one forward stock split of its common stock'), [8]); assert.deepEqual(r('effect a <b>5</b>&#8209;for&#8209;1 split of the Company common stock'), [5]);
  assert.deepEqual(r('declared a three-for-two stock split'), [1.5]); assert.deepEqual(r('declared a 50% stock dividend payable'), [1.5]); assert.deepEqual(r('reflecting a five (5) to one (1) stock split'), [5]);
  assert.deepEqual(r('a 1-for-10 reverse stock split'), [0.1]); assert.deepEqual(r('a ten-to-one reverse stock split'), [0.1]);
  assert.deepEqual(r('adjusted for the five-for-one stock split, which was effective December 17, 2025'), []); assert.deepEqual(r('one vote for each share. We doubled the plan for one year'), []);
  assert.deepEqual(r('subject to adjustment in the event of a stock split'), []);
});
ok('real split, reverse split and an ordinary sharp fall are told apart by the notices', () => {
  const D = '2026-11-23', n = ['Item 8.01. The Board approved an eight-for-one forward stock split of its common stock.', 'Quarterly results.'], plainQ = ['Third quarter results. Awards are adjusted in the event of a stock split.'];
  assert.deepEqual(X.judge(n, 0.1049, D), { k: 1 / 8, f: 8, i: 0 }); assert.deepEqual(X.judge(['a 1-for-10 reverse stock split of the common stock'], 9.4, D), { k: 10, f: 0.1, i: 0 });
  assert.deepEqual(X.judge(plainQ, 0.7142, D), { k: 1 }); assert.deepEqual(X.judge(['a three-for-one forward stock split of issued common stock, payable in December'], 0.6996, D), { k: 1 }, 'a split that has not happened yet does not explain a fall of 30%');
  assert.deepEqual(X.judge(['our board of directors approved and declared a 5-for-1 split of our common stock (Stock Split), effective December 17, 2025.'], 0.66, '2026-11-02'), { k: 1 }, 'last year split, a fall today');
  assert.equal(X.judge([], 0.5, D), null); assert.equal(X.judge(['The Board of Directors approved a stock split, terms to follow.'], 0.5, D), null, 'declared, ratio unknown');
});
const SECF = (over = {}) => { const calls = [], f = { form: ['8-K', '10-Q', '4', '10-K'], filingDate: ['2026-10-29', '2026-10-25', '2026-10-20', '2025-01-02'], accessionNumber: ['1-26-1', '1-26-2', '1-26-3', '1-25-1'], primaryDocument: ['a.htm', 'q.htm', 'x.xml', 'k.htm'] }; return { calls, get: async u => { calls.push(u); if (u in over) return over[u]; if (/submissions/.test(u)) return JSON.stringify({ filings: { recent: f } }); if (/index\.json$/.test(u)) return JSON.stringify({ directory: { item: [{ name: 'a.htm' }, { name: 'ex99.htm' }, { name: 'R1.htm' }] } }); return /ex99/.test(u) ? '<p>announced a two-for-one stock split</p>' : '<p>results</p>'; } }; };
{ const need = [['ZZZ', 7, '20261106', 0.52], ['ZZZ', 7, '20261020', 0.7]], B = 'https://www.sec.gov/Archives/edgar/data/7/';
  let s = SECF(), DB = {}; await X.evidence(need.slice(0, 1), s.get, DB);
  ok('the notices before a jump are read, exhibits included, and the answer is kept', () => { assert.deepEqual(DB, { ZZZ: { 20261106: { k: 0.5, n: 2, f: 2, at: '2026-10-29', acc: '1-26-1' } } }); assert.ok(!s.calls.some(u => /R1|x\.xml|k\.htm/.test(u))); });
  const n0 = s.calls.length; await X.evidence(need.slice(0, 1), s.get, DB); ok('a settled jump is not asked again', () => assert.equal(s.calls.length, n0));
  s = SECF({ [B + '1261/ex99.htm']: null }); const D2 = {}; await X.evidence(need.slice(0, 1), s.get, D2); ok('a notice that could not be read: unknown, not an ordinary fall', () => assert.deepEqual(D2, {}));
  const px = { files: { '202610b': 1, '202611a': 1 }, px: { ZZZ: { '202610b': [100, '20261030'], '202611a': [52, '20261113'] } }, jumps: { ZZZ: [['20261106', 0.52, 100]] }, cus: { ZZZ: [['20250101', '1']] } };
  ok('without evidence the company stays out, with it the price before the split is adjusted', () => { assert.equal(T.series('ZZZ', px, {}).bad, 'split'); assert.deepEqual(T.unsure(px, {}, { ZZZ: 7 }), [['ZZZ', 7, '20261106', 0.52]]); assert.equal(T.series('ZZZ', { ...px, ev: DB }, {}).p['202610b'][0], 50);
    assert.equal(T.series('ZZZ', { ...px, ev: { ZZZ: { 20261106: { k: 1, n: 2 } } } }, {}).p['202610b'][0], 100); });
  ok('share counts from a later filing win over the notices', () => assert.deepEqual(T.jumpKind(['20261106', 0.52], [['2026-10-20', 10e6], ['2027-01-20', 10.1e6]], [], { 20261106: { k: 1 } }), { k: 1 }));
  { const base = SECF(), many = JSON.parse(await base.get('submissions')).filings.recent, B1 = 'https://data.sec.gov/submissions/', s2 = SECF({ [B1 + 'CIK0000000007.json']: JSON.stringify({ filings: { recent: { form: ['4'], filingDate: ['2026-12-01'], accessionNumber: ['9'], primaryDocument: ['x.xml'] }, files: [{ name: 'p1.json' }, { name: 'p2.json' }] } }), [B1 + 'p1.json']: JSON.stringify(many) }), D3 = {}; await X.evidence(need.slice(0, 1), s2.get, D3);
    ok('a company with many filings: older lists are read until the window is covered', () => { assert.equal(D3.ZZZ[20261106].f, 2); assert.ok(!s2.calls.some(u => /p2/.test(u))); }); }
  // קפיצה שנראית רק במחיר הטרי, לפני שהגיע הקובץ הרשמי או הדוח הבא
  const fr = T.withFresh({ ...px, jumps: {}, px: { ZZZ: { '202611a': [100, '20261113'] } }, files: { '202611a': 1 } }, { ZZZ: [34, '20261224'] }, '2026-12-28'); ok('a jump seen only in the last close waits for evidence too', () => { assert.equal(T.series('ZZZ', fr, {}).bad, 'split'); assert.equal(T.series('ZZZ', { ...fr, ev: { ZZZ: { 20261224: { k: 1 / 3 } } } }, {}).sp[0][1], 1 / 3); }); }
ok('a merger next to a sharp fall is not taken for a three-for-two split', () => { const e = [['2025-03-31', 429e6], ['2026-04-30', 579.5e6]]; assert.equal(T.jumpKind(['20250821', 0.6425], e), null); assert.deepEqual(T.jumpKind(['20250821', 0.6425], e, [], { 20250821: { k: 1 } }), { k: 1 }); });
const K = await import('../scripts/top-classes.mjs');
{ const F = (k, m, v, s = '2026-01-01', e = '2026-09-30') => ({ k, m, s, e, v }), cov = (m, v) => F('EntityCommonStockSharesOutstanding', m, v, '', '2026-10-28'), eps = (m, v) => F('EarningsPerShareBasic', m, v), ni = v => F('NetIncomeLoss', '', v), W = (m, v) => F('WeightedAverageNumberOfSharesOutstandingBasic', m, v), n = (t, ...f) => K.countShares(t, [f]);
  ok('share classes: each class counts by its earnings per share against the traded one', () => { assert.equal(n('BRK.B', F('TradingSymbol', 'CommonClassBMember', 'BRK.B'), cov('CommonClassAMember', 480476), cov('CommonClassBMember', 1403805594), eps('EquivalentClassAMember', 40377), eps('EquivalentClassBMember', 26.92), ni(57885e6)).n, 2124.47); });
  ok('share classes: a class with no right to profit is not counted', () => { assert.equal(n('RYAN', cov('CommonClassAMember', 119694115), cov('CommonClassBMember', 131887106), eps('CommonClassAMember', 0.77), ni(96.642e6)).n, 119.69); assert.equal(n('TKO', cov('CommonClassAMember', 72440231), cov('CommonClassBMember', 116158615), eps('', 3.86), ni(289.618e6)).n, 72.44); });
  ok('share classes: one earnings figure for all classes', () => { assert.equal(n('RKT', cov('CommonClassAMember', 1913456820), cov('CommonClassLMember', 924439745), eps('', 0.44), ni(1236e6), W('CommonClassAMember', 1297e6), W('CommonClassLMember', 1537e6)).n, 2837.9); });
  ok('depositary shares: the count is divided by the shares each one stands for', () => { const c = [cov('', 1484939031), eps('', 0.58), ni(849.07e6)], T1 = x => F('Security12bTitle', '', x); const r = n('ONC', T1('American Depositary Shares, each representing 13 Ordinary Shares'), ...c); assert.equal(r.n, 114.23); assert.equal(r.ads, 13); assert.equal(n('ONC', T1('American Depositary Shares, each representing two ordinary shares'), ...c).ads, 2); assert.equal(n('ONC', T1('American Depositary Shares for ordinary shares'), ...c).n, undefined); });
  ok('share classes: count and earnings per share that do not agree: unknown', () => { { const g = n('CQP', cov('', 484057704), F('NetIncomeLossPerOutstandingLimitedPartnershipUnitBasicNetOfTax', '', 3.34), ni(1986e6)); assert.deepEqual([g.n, g.units, g.gp, g.why], [594.61, 484.06, 1, undefined]); assert.ok(n('CQP', cov('', 484057704), F('NetIncomeLossPerOutstandingLimitedPartnershipUnitBasicNetOfTax', '', 2), ni(1986e6)).why); }; assert.ok(n('X', cov('', 1e8)).why); assert.ok(n('X', eps('', 1), ni(1e8)).why); });
  ok('facts of a filing: only the company and its share classes', () => { const cx = (id, d) => `<context id="${id}"><entity>${d}</entity><period><startDate>2026-01-01</startDate><endDate>2026-09-30</endDate></period></context>`, mem = (a, m) => `<segment><xbrldi:explicitMember dimension="us-gaap:${a}">us-gaap:${m}</xbrldi:explicitMember></segment>`, x = cx('a', '') + cx('b', mem('StatementClassOfStockAxis', 'CommonClassBMember')) + cx('c', mem('StatementBusinessSegmentsAxis', 'OtherMember')) + ['a', 'b', 'c'].map(c => `<us-gaap:NetIncomeLoss contextRef="${c}" unitRef="u">5</us-gaap:NetIncomeLoss>`).join('') + '<us-gaap:NetIncomeLoss xsi:nil="true" contextRef="a"></us-gaap:NetIncomeLoss>';
    assert.deepEqual(K.facts(x).map(f => [f.m, f.v]), [['', 5], ['CommonClassBMember', 5]]); });
  const s = { p: { '202506b': [100, '20250630'] }, f: d => d < '20260101' ? 0.5 : 1 };
  ok('market value by class: never under the public float, and adjusted to a later split', () => { const x = { n: 90, n2: 91, d: '2026-10-28', f: ['2025-06-30', 10000] }; assert.equal(T.mcapCl(x, s, 200), 18000); assert.equal(T.mcapCl({ ...x, f: ['2025-06-30', 13000] }, s, 200), null); assert.equal(T.mcapCl({ ...x, d: '2025-12-01' }, s, 200), 36000); assert.equal(T.mcapCl({ why: 'x', n: 5 }, s, 200), null); }); }
ok('a reported split that the price does not show', () => {
  const p = { 'a': [200, '20260427'], 'b': [210, '20260630'] }, P = { '202604b': p.a, '202606b': p.b }, S = { px: { HH: P }, jumps: {}, files: {}, cus: { HH: [['20250303', '111111106'], ['20260630', '111111205']] } }, e = [['2026-03-31', 634e6], ['2026-06-30', 317e6]];
  assert.deepEqual(T.series('HH', S, { e, s: [['2026-06-29', 0.5]] }).sp, [['20260630', 2]]); assert.equal(T.series('HH', S, { e, s: [['2026-06-29', 0.5]] }).p['202604b'][0], 400);
  assert.deepEqual(T.series('HH', S, { e }).sp, [], 'a change in the share count alone (a merger) is not a split'); assert.equal(T.series('HH', S, { e: [['2026-03-31', 100e6], ['2026-06-30', 125e6]], s: [['2026-05-10', 1.25]] }).bad, 'split', 'five for four, day unknown');
  assert.deepEqual(T.series('HH', S, { e: [['2026-03-31', 100e6], ['2026-06-30', 101e6]], s: [['2026-05-10', 1.25]] }).sp, []);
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
  assert.equal(b.f, T.RULES); assert.ok(fs.readFileSync(new URL('../scripts/due.mjs', import.meta.url), 'utf8').includes(`fb.f !== '${T.RULES}'`));
  assert.deepEqual(F.unseal(b, ' abcdef0123456789 '), o); assert.throws(() => F.unseal(b, 'abcdef0123456780'));
  assert.deepEqual(Object.keys(b).sort(), ['ct', 'date', 'f', 'it', 'iv', 'salt', 'v']); assert.ok(!JSON.stringify(b).includes('ZZQQ')); assert.equal((Buffer.from(b.ct, 'base64').length - 16) % 4096, 0);
});
const E = await (async () => { process.env.EDGAR_NO_RUN = '1'; return import('../scripts/edgar.mjs'); })();
ok('common profit: minority over 60%, loss after minority, no earnings per share, participating shares, partial concept', () => {
  assert.equal(E.ownProfit({ pl: 4357, nci: 3373, av: 984, ni: 4357, es: 985.4 }).niA, 984); // אינטראקטיב ברוקרס
  assert.equal(E.ownProfit({ nil: 496, pl: 690.7, nci: 194.8, av: -54.8, ni: 496, es: -55.6 }).niA, -54.8); // לייב ניישן
  assert.equal(E.ownProfit({ pl: 4152, nci: 1948, av: 2204, part: 7, ni: 4152, es: null }).niA, 2204); // פריפורט
  assert.equal(E.ownProfit({ nil: 468.4, pl: 912.3, av: 437.8, part: 30.6, ni: 468.4, es: 437.7 }).niA, 468.4); // וירטו: ניירות משתתפים בלבד
  assert.equal(E.ownProfit({ nil: 2697, pl: 2780, av: 3180, ni: 2697, es: 3181.7 }).niA, 2697); // ג׳נרל מוטורס: לא מעל הרווח של החברה האם
  assert.equal(E.ownProfit({ nil: 1062.5, av: 164.3, ni: 1062.5, es: 1058.3 }).niA, undefined); // סעיף חלקי
  assert.equal(E.ownProfit({ pl: 1075, nci: 299, av: 776, ni: 1075, es: 1074 }).niA, 776); // המניות המדוללות כוללות את יחידות המיעוט
  assert.equal(E.ownProfit({ nil: 4433, pl: 5708, pref: 248, ni: 4433, es: null }).niA, 4185); assert.equal(E.ownProfit({ nil: 4433, pl: 5708 }).niF, 5708);
});
const M = 1e6, fl = (v, start, end, form, filed) => ({ val: v * M, start, end, form, filed, accn: filed, fp: form === '10-K' ? 'FY' : 'Q3' }), pt = (v, end, form, filed) => ({ val: v * M, end, form, filed }), U = (...a) => ({ units: { USD: a } });
const alks = { facts: { 'us-gaap': { NetIncomeLoss: U(fl(241.7, '2025-01-01', '2025-12-31', '10-K', '2026-02-20'), fl(192.3, '2025-01-01', '2025-09-30', '10-Q', '2026-11-01'), fl(-49.7, '2026-01-01', '2026-09-30', '10-Q', '2026-11-01'), fl(16.3, '2026-07-01', '2026-09-30', '10-Q', '2026-11-01')), LongTermDebtNoncurrent: U(pt(1471.2, '2026-09-30', '10-Q', '2026-11-01')), CashAndCashEquivalentsAtCarryingValue: U(pt(388.6, '2025-12-31', '10-K', '2026-02-20'), pt(631.3, '2026-09-30', '10-Q', '2026-11-01')) } } };
ok('last four quarters: full year plus this year to date minus the same period last year, missing data stays missing', () => {
  const q = E.compact('X', '1', alks).q; assert.deepEqual(q, { end: '2026-09-30', filed: '2026-11-01', ni: -0.3, ltdNc: 1471.2, cash: 631.3 });
  const part = JSON.parse(JSON.stringify(alks)); part.facts['us-gaap'].NetIncomeLoss.units.USD.splice(1, 1); assert.equal(E.compact('X', '1', part).q.ni, undefined);
});
const yr = (end, o) => ({ end, ni: 100, ocf: 150, capex: 20, opInc: 140, intExp: 5, eq: 500, ltdNc: 200, cash: 100, curA: 300, curL: 150, assets: 1000, sh: 1e8, eps: 1, rev: 1000, ...o });
const base = q => ({ t: 'X', cik: '1', sic: 3674, years: ['2020', '2021', '2022', '2023', '2024', '2025'].map(y => yr(y + '-12-31')), float: [{ d: '2025-06-30', v: 5000 }], q });
const Qy = o => ({ end: '2026-09-30', filed: '2026-11-01', ni: 100, ocf: 150, capex: 20, opInc: 140, eq: 500, ltdNc: 200, cash: 100, curA: 300, curL: 150, assets: 1000, shG: 1, ...o });
ok('entry gate: the debt rule without large one-off items, and nothing else changes', () => {
  const g = (q, y) => { const b = base(q); Object.assign(b.years[5], y || {}); const a = L.asOf(b, '2026-12-28', true), an = L.rules(a, null, '2026-12-28'); return [an.fails, (L.rulesQ(a, '2026-12-28', an) || { fails: null }).fails]; };
  assert.deepEqual(g(Qy({ ltdNc: 450, oo: [['sale', -50, -40]] })), [[], ['lev']]); // 350 מול 60, במקום מול 100
  assert.deepEqual(g(Qy({ ltdNc: 900, oo: [['rd', 200, 158]] })), [[], []]); // 800 מול 258
  assert.deepEqual(g(Qy({ ni: -58, ltdNc: 400, oo: [['rd', 200, 158]] }))[1], ['loss']); // ההפסד עצמו עדיין מכשיל, והחוב לא
  assert.deepEqual(g(undefined, { ltdNc: 900, oo: [['imp', 158, 158]] })[0], []); assert.deepEqual(g(undefined, { ltdNc: 900 })[0], ['lev']);
});
ok('entry gate: investment banks and brokers like banks, asset managers and other codes not', () => {
  const g = (t, sic, eq) => { const b = { ...base(undefined), t, sic }; Object.assign(b.years[5], { ltdNc: 90000 }); if (eq) b.years.forEach(y => { y.eq = eq; }); const r = L.rules(L.asOf(b, '2026-12-28', true), null, '2026-12-28'); return [r.fails.includes('lev'), r.tested.includes('roe'), r.fails.includes('roe')]; };
  assert.deepEqual(g('GS', 6211), [false, true, false]); assert.deepEqual(g('GS', 6211, 1e6), [false, true, true]); assert.deepEqual(g('BLK', 6211), [true, false, false]); assert.deepEqual(g('LPLA', 6200), [true, false, false]);
});
ok('entry gate: the same rules on the last four quarters', () => {
  const g = q => { const a = L.asOf(base(q), '2026-12-28', true), an = L.rules(a, null, '2026-12-28'); assert.deepEqual(an.fails, []); return L.rulesQ(a, '2026-12-28', an); };
  assert.deepEqual(g(Qy()).fails, []); assert.deepEqual(g(Qy({ ni: -1 })).fails.includes('loss'), true); assert.deepEqual(g(Qy({ ltdNc: 900 })).fails, ['lev']); assert.deepEqual(g(Qy({ curA: 100 })).fails, ['liq']); assert.deepEqual(g(Qy({ shG: 1.4 })).fails, ['shares']);
  assert.equal(g(undefined), null); assert.equal(g(Qy({ end: '2025-12-31' })), null); // בלי נתונים רבעוניים: רק הדוח השנתי
  const r = g(Qy({ ltdNc: 900, cash: undefined })); assert.ok(!r.fails.includes('lev') && !r.tested.includes('lev')); // מזומן שלא דווח לא נחשב אפס
  const x = (a, rq) => L.measures({ t: 'X', sic: 3674, a, mcap: 1000, mom: 0.1, rules: { tested: ['a', 'b', 'c', 'd'], fails: [] }, rq }), a = L.asOf(base(), '2026-12-28', true);
  assert.equal(x(a, { fails: ['lev'] }).ok, false); assert.equal(x(a, { fails: [] }).ok, true); assert.equal(x(a, null).ok, true);
});
ok('formula v2: the last four quarters, one period in each ratio', () => {
  const D = '2026-12-28', Q0 = Qy({ ni: 200, ocf: 300, capex: 50, assets: 1200, eq: 800 }), b = (q, fin) => { const x = L.basis(L.asOf(base(q), D, true), D, fin); return [x.ni, x.ocf, x.capex, x.qn, x.qd, x.per].join(); };
  assert.equal(b(Q0), '200,300,50,300,1200,q'); assert.equal(b(Q0, true), '200,300,50,200,800,q');
  assert.equal(b({ ...Q0, capex: undefined }), '200,150,20,150,1000,m'); assert.equal(b({ ...Q0, ocf: undefined }), '200,150,20,150,1000,m'); // התזרים זוג, והנכסים מאותה תקופה
  assert.equal(b({ ...Q0, assets: undefined }), '200,300,50,150,1000,m'); assert.equal(b({ ...Q0, eq: undefined }, true), '200,300,50,100,500,m');
  for (const q of [undefined, { ...Q0, ni: undefined }, { ...Q0, end: '2025-12-31' }, { ...Q0, filed: '2027-01-02' }]) assert.equal(b(q), '100,150,20,150,1000,y');
  assert.equal(b({ ...Q0, niA: 120 }).split(',')[0], '120'); // הרווח של בעלי המניות הרגילות גם ברבעונים
  const m = D => L.measures({ t: 'X', sic: 3674, a: L.asOf(base(Q0), '2026-12-28', true), mcap: 1000, mom: 0, rules: { tested: ['a', 'b', 'c', 'd'], fails: [] }, D }); assert.deepEqual([m(D).ep, m(D).fp, m(D).q, m(D).per], [0.2, 0.25, 0.25, 'q']); assert.deepEqual([m().ep, m().q, m().per], [0.1, 0.15, 'y']); // בלי יום: v1
});
ok('one share class is chosen before ranking', () => assert.deepEqual(L.oneClass([{ t: 'GOOGL', cik: 1 }, { t: 'GOOG', cik: 1 }, { t: 'X', cik: 2 }]).map(x => x.t).sort(), ['GOOG', 'X']));
ok('a saved day is never overwritten, and a new gate starts a separate record', () => {
  const H = { days: [] }; T.addDay(H, '2026-12-28', 'p', ['A']); T.addDay(H, '2026-12-28', 'p', ['B']); assert.deepEqual(H.days.map(d => d.ids), [['A']]);
  const n = T.record({ formula: 'v1', start: '2026-12-28', days: H.days, cohorts: [1] }, '2026-12-29'); assert.deepEqual([n.gate, n.start, n.days.length, n.prev[0].days.length], [T.GATE, '2026-12-29', 0, 1]); assert.equal(T.record(n, '2027-01-02'), n);
  const v1 = { formula: 'v1', gate: T.GATE, start: '2026-12-28', days: [1] }, m = T.record(v1, '2026-12-29'); assert.deepEqual([m.formula, m.days.length, m.prev[0].formula], ['v2', 0, 'v1']);
});
ok('a company that stopped trading keeps its last price in the record', () => {
  const g = (...v) => Object.fromEntries(['202701a', '202701b', '202702a', '202702b'].map((k, i) => [k, v[i] && [v[i], k.slice(0, 6) + '10']]).filter(x => x[1])), ids = 'ABCDEFGHIJ'.split('');
  const S = { files: { '202701a': 1, '202701b': 1, '202702a': 1, '202702b': 1 }, jumps: {}, cus: {}, px: { SPY: g(100, 100, 100, 100), ...Object.fromEntries(ids.map(t => [t, g(10, 10, 10, 10)])), A: g(10, 5) } };
  const H = T.track({ days: [{ d: '2026-12-30', ids }] }, S, {}); assert.deepEqual(H.cohorts[0].marks['202702b'], [-0.05, 0, 10]);
});
ok('last close: the day is set by dates, never by comparing prices', () => {
  const want = new Set(['A', 'BRK.B', 'OLD']), days = [{ date: '2026-12-23T00:00:00.000Z', close: 689.99 }, { date: '2026-12-24T00:00:00.000Z', close: 690 }];
  const r = (ts, prev = 690) => [{ ticker: 'spy', prevClose: prev, tngoLast: 700, timestamp: ts }, { ticker: 'A', prevClose: 10, tngoLast: 11, timestamp: ts }, { ticker: 'BRK-B', prevClose: 500, tngoLast: 505, timestamp: ts }, { ticker: 'OLD', prevClose: 5, tngoLast: 5, timestamp: '2026-12-22T15:00:00Z' }, { ticker: 'NOTOURS', prevClose: 5, tngoLast: 5, timestamp: ts }];
  assert.deepEqual(F.closes(r('2026-12-28T15:00:00Z'), want, days), { A: [10, '20261224'], 'BRK.B': [500, '20261224'] });
  // אחרי הסגירה של 24.12, כשהמדד כמעט לא זז: המחירים הם של 23.12 וכך הם גם רשומים. בגרסה הקודמת הם נרשמו כ־24.12
  assert.deepEqual(F.closes(r('2026-12-24T23:00:00Z', 689.99), want, days).A, [10, '20261223']);
  assert.deepEqual(F.closes(r('2026-12-25T00:30:00Z', 689.99), want, days).A, [10, '20261223']); // עדיין 24.12 בניו יורק
  assert.deepEqual(F.closes(r('2026-12-28T15:00:00Z', 688.2), want, days).A, [10, '20261224']); // סגירה קודמת שהותאמה לדיבידנד
  assert.deepEqual(F.closes(r('2026-12-28T15:00:00Z', 720), want, days), {}); assert.deepEqual(F.closes(r('2026-12-28T15:00:00Z'), want, []), {}); assert.deepEqual(F.closes(r('x'), want, days), {});
});
ok('what is still due today', () => {
  const D = (now, o = {}) => due({ now, upd: '2026-12-29T09:00:00Z', list: '2026-12-29', fresh: '2026-12-28', ...o });
  assert.deepEqual(D('2026-12-29T21:50:00Z', { fresh: '2026-12-29' }), { edgar: false, list: false, fresh: false }); // 23:50 בישראל, הכול עודכן
  assert.deepEqual(D('2026-12-29T22:10:00Z', { fresh: '2026-12-29' }), { edgar: true, list: true, fresh: false }); // אחרי חצות בישראל
  assert.deepEqual(D('2026-12-30T00:40:00Z', { upd: '2026-12-29T22:15:00Z', list: '2026-12-30', fresh: '2026-12-29' }), { edgar: false, list: false, fresh: false }); // ריצה שנייה באותו לילה
  assert.equal(D('2026-12-29T15:20:00Z').fresh, false); assert.equal(D('2026-12-29T15:37:00Z').fresh, true); // 10:20 ו־10:37 בניו יורק
  assert.equal(D('2026-12-30T01:00:00Z').fresh, true); assert.equal(D('2026-12-30T08:40:00Z', { fresh: '2026-12-29' }).fresh, false); // איחור גדול: עדיין יום המסחר הקודם. בבוקר: מוקדם מדי
  assert.equal(D('2027-01-02T18:00:00Z').fresh, false); assert.equal(D('2026-07-01T14:35:00Z', { fresh: '2026-06-30' }).fresh, true); // שבת. שעון קיץ
  assert.equal(D('2026-12-29T10:00:00Z', { manual: true }).edgar, true); assert.equal(D('2026-12-29T10:00:00Z', { manual: true }).fresh, false); // הפעלה ידנית לא פונה לטיינגו לפני הזמן
  assert.deepEqual(due({ now: '2026-12-29T16:00:00Z' }), { edgar: true, list: true, fresh: true }); // אין קבצים
});
console.log(`top: ${n} passed`);
