// טעינה מוקדמת ל־scripts/edgar.mjs בבדיקה: שעון מזויף, בלי המתנה, ורשות ניירות ערך מזויפת לפי רשימה (MOCK_LIST)
import fs from 'node:fs';
const NOW = Number(process.env.FAKE_NOW), RD = Date;
globalThis.Date = class extends RD { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } };
const st = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => st(f, 0, ...a);
const L = JSON.parse(fs.readFileSync(process.env.MOCK_LIST, 'utf8'));
const f = (v, y) => ({ start: `${y}-01-01`, end: `${y}-12-31`, val: v, fy: y, fp: 'FY', form: '10-K', filed: `${y + 1}-02-15`, frame: `CY${y}` });
const facts = { entityName: 'X', facts: { 'us-gaap': { Revenues: { units: { USD: [2022, 2023, 2024, 2025].map(y => f(1e9, y)) } }, NetIncomeLoss: { units: { USD: [2022, 2023, 2024, 2025].map(y => f(1e8, y)) } } } } };
globalThis.fetch = async u => { const ok = j => ({ ok: true, status: 200, json: async () => j, text: async () => '' });
  if (/company_tickers/.test(u)) return ok(Object.fromEntries(L.map((x, i) => [i, { cik_str: i + 1, ticker: x.t }])));
  const c = Number((String(u).match(/CIK0*(\d+)/) || [])[1]); const x = L[c - 1] || (c === 9999 ? { ok: true } : null);
  if (/companyfacts/.test(u)) return x && x.ok ? ok(facts) : ok({ facts: { 'ifrs-full': {} } });
  return ok({ sic: 3571 }); };
