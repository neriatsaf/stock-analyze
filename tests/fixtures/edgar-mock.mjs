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
  // x.years: שנים משלו (בחברה חדשה), x.rev: הכנסות בכל שנה, x.noNi: בלי רווח נקי, כדי לבדוק שמשלימים אותו מהחברה הקודמת
  const own = x && x.years ? { entityName: 'New', facts: { 'us-gaap': { Revenues: { units: { USD: x.years.map(y => f(x.rev || 2e9, y)) } }, ...(x.noNi ? {} : { NetIncomeLoss: { units: { USD: x.years.map(y => f(2e8, y)) } } }) } } } : facts;
  if (/companyfacts/.test(u)) return x && x.ok ? ok(own) : ok({ facts: { 'ifrs-full': {} } });
  // x.late: דוח שנתי שהוגש (ברשימת ההגשות) ולא נכנס ל־companyfacts. הנתונים שלו בקובץ XBRL של הדוח
  if (/Archives\/edgar\/data\/(\d+)\/\d+\/index\.json/.test(u)) return ok({ directory: { item: [{ name: 'FilingSummary.xml' }, { name: 'late-20260630_htm.xml' }, { name: 'late-20260630_cal.xml' }] } });
  if (/late-20260630_htm\.xml/.test(u)) return { ok: true, status: 200, json: async () => ({}), text: async () => `<?xml version="1.0"?><xbrli:xbrl xmlns:xbrli="http://www.xbrl.org/2003/instance" xmlns:us-gaap="http://fasb.org/us-gaap/2025">
<xbrli:context id="FY26"><xbrli:entity><xbrli:identifier scheme="http://www.sec.gov/CIK">0000000005</xbrli:identifier></xbrli:entity><xbrli:period><xbrli:startDate>2025-07-01</xbrli:startDate><xbrli:endDate>2026-06-30</xbrli:endDate></xbrli:period></xbrli:context>
<xbrli:context id="I26"><xbrli:entity><xbrli:identifier scheme="http://www.sec.gov/CIK">0000000005</xbrli:identifier></xbrli:entity><xbrli:period><xbrli:instant>2026-06-30</xbrli:instant></xbrli:period></xbrli:context>
<xbrli:context id="FY26seg"><xbrli:entity><xbrli:identifier scheme="http://www.sec.gov/CIK">0000000005</xbrli:identifier><xbrli:segment>x</xbrli:segment></xbrli:entity><xbrli:period><xbrli:startDate>2025-07-01</xbrli:startDate><xbrli:endDate>2026-06-30</xbrli:endDate></xbrli:period></xbrli:context>
<xbrli:unit id="usd"><xbrli:measure>iso4217:USD</xbrli:measure></xbrli:unit>
<us-gaap:Revenues contextRef="FY26" unitRef="usd" decimals="-6">3000000000</us-gaap:Revenues>
<us-gaap:Revenues contextRef="FY26seg" unitRef="usd" decimals="-6">99000000</us-gaap:Revenues>
<us-gaap:NetIncomeLoss contextRef="FY26" unitRef="usd" decimals="-6">300000000</us-gaap:NetIncomeLoss>
<us-gaap:LongTermDebtNoncurrent contextRef="I26" unitRef="usd" decimals="-6">2500000000</us-gaap:LongTermDebtNoncurrent>
</xbrli:xbrl>` };
  if (/submissions/.test(u) && x && x.late) return ok({ sic: 2840, filings: { recent: { form: ['10-Q', '10-K', '10-K'], reportDate: ['2026-09-30', '2026-06-30', '2025-12-31'], filingDate: ['2026-11-02', '2026-08-07', '2026-02-15'], accessionNumber: ['0000000005-26-000046', '0000000005-26-000034', '0000000005-26-000010'], isXBRL: [1, 1, 1] } } });
  return ok({ sic: 3571 }); };
