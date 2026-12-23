// חברת אחזקות חדשה בלי דוח שנתי (כמו אקסון מובייל וסיסקו): הנתונים נלקחים מהחברה הקודמת שבקובץ data/edgar-cik-prev.json, ומסומנים prevCik.
// שם בלי חברה קודמת נשאר ״בלי נתונים״.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const here = path.dirname(new URL(import.meta.url).pathname), script = path.resolve(here, '../scripts/edgar.mjs'), mock = path.join(here, 'fixtures/edgar-mock.mjs');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'edgar-prev-'));
fs.writeFileSync(path.join(dir, 'list.json'), JSON.stringify([{ t: 'AAA', ok: true }, { t: 'NEWH', ok: false }, { t: 'NOPE', ok: false }]));
fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
fs.writeFileSync(path.join(dir, 'data/edgar-cik-prev.json'), JSON.stringify({ NEWH: { cik: '0000009999', name: 'Old Co' } }));
const out = execFileSync('node', ['--import', mock, script, 'AAA', 'NEWH', 'NOPE'], { cwd: dir, env: { ...process.env, SEC_UA: 'test', MOCK_LIST: path.join(dir, 'list.json'), FAKE_NOW: String(Date.parse('2026-12-22T03:17:00Z')) } }).toString();
const rd = t => { const p = path.join(dir, 'data/edgar', t + '.json'); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null; };
const n = rd('NEWH');
ok(n && n.prevCik === true && n.cik === '0000009999' && n.years.length === 4, 'new holding company takes the predecessor data: ' + JSON.stringify(n && { cik: n.cik, prev: n.prevCik, y: n.years.length }));
ok(rd('AAA') && !rd('AAA').prevCik, 'ordinary company unchanged');
ok(!rd('NOPE') && /missing 1: NOPE/.test(out), 'name with no data and no predecessor stays missing: ' + out.trim().split('\n').pop());
fs.rmSync(dir, { recursive: true, force: true });
console.log(`edgar predecessor tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
