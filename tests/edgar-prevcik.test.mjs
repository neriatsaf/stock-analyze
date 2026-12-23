// חברת אחזקות חדשה בלי דוח שנתי (כמו אקסון מובייל וסיסקו): הנתונים נלקחים מהחברה הקודמת שבקובץ data/edgar-cik-prev.json, ומסומנים prevCik.
// שם בלי חברה קודמת נשאר ״בלי נתונים״.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const here = path.dirname(new URL(import.meta.url).pathname), script = path.resolve(here, '../scripts/edgar.mjs'), mock = path.join(here, 'fixtures/edgar-mock.mjs');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'edgar-prev-'));
fs.writeFileSync(path.join(dir, 'list.json'), JSON.stringify([{ t: 'AAA', ok: true }, { t: 'NEWH', ok: false }, { t: 'NOPE', ok: false }, { t: 'NEWF', ok: true, years: [2025, 2026], rev: 2e9, noNi: true }, { t: 'LATE', ok: true, late: true }]));
fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
fs.writeFileSync(path.join(dir, 'data/edgar-cik-prev.json'), JSON.stringify({ NEWH: { cik: '0000009999', name: 'Old Co' }, NEWF: { cik: '0000009999', name: 'Old Co' } }));
const out = execFileSync('node', ['--import', mock, script, 'AAA', 'NEWH', 'NOPE', 'NEWF', 'LATE'], { cwd: dir, env: { ...process.env, SEC_UA: 'test', MOCK_LIST: path.join(dir, 'list.json'), FAKE_NOW: String(Date.parse('2026-12-22T03:17:00Z')) } }).toString();
const rd = t => { const p = path.join(dir, 'data/edgar', t + '.json'); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null; };
const n = rd('NEWH');
ok(n && n.prevCik === true && n.cik === '0000009999' && n.years.length === 4, 'new holding company takes the predecessor data: ' + JSON.stringify(n && { cik: n.cik, prev: n.prevCik, y: n.years.length }));
ok(rd('AAA') && !rd('AAA').prevCik, 'ordinary company unchanged');
// החברה החדשה כבר הגישה דוח שנתי: ההיסטוריה של הקודמת לא נעלמת, בשנה המשותפת החדשה קובעת ומהקודמת משלימים רק מה שחסר
const nf = rd('NEWF'), yr = y => nf && nf.years.find(r => r.end.startsWith(String(y)));
ok(nf && nf.years.length === 5 && !nf.prevCik && nf.cik !== '0000009999', 'merged history keeps the predecessor years: ' + JSON.stringify(nf && { y: nf.years.map(r => r.end), cik: nf.cik, prev: nf.prevCik }));
ok(yr(2025) && yr(2025).rev === 2000 && yr(2025).ni === 100, 'shared year: new company wins, missing field filled from predecessor: ' + JSON.stringify(yr(2025)));
ok(yr(2022) && yr(2022).rev === 1000 && yr(2026) && yr(2026).rev === 2000 && yr(2026).ni == null, 'old-only and new-only years kept as they are: ' + JSON.stringify([yr(2022), yr(2026)]));
ok(!rd('NOPE') && /missing 1: NOPE/.test(out), 'name with no data and no predecessor stays missing: ' + out.trim().split('\n').pop());
// דוח שנתי שהוגש ולא נכנס ל־companyfacts (קלורוקס 2026): הנתונים שלו נקראים מקובץ ה־XBRL של הדוח, בלי ההקשר המפולח
const lt = rd('LATE'), l26 = lt && lt.years.find(r => r.end === '2026-06-30');
ok(l26 && l26.rev === 3000 && l26.ni === 300 && l26.ltdNc === 2500 && lt.late10K && lt.late10K.rep === '2026-06-30', 'a 10-K missing from companyfacts is read from its XBRL file: ' + JSON.stringify({ y: lt && lt.years.map(r => r.end), l26, late: lt && lt.late10K }));
ok(rd('AAA') && !rd('AAA').late10K, 'no extra read when companyfacts already has the latest 10-K');
fs.rmSync(dir, { recursive: true, force: true });
console.log(`edgar predecessor tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
