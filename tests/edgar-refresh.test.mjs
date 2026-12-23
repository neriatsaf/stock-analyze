// חזרה של 45 יום על העדכון היומי של נתוני הדוחות: 732 חברות עם נתונים ו־268 שמות בלי נתונים, מעורבבים ברשימה.
// אחרי הריצה המלאה הראשונה, כל חברה עם נתונים צריכה להתעדכן שוב בתוך שבועיים, והשמות בלי נתונים לא תופסים את המקומות.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const here = path.dirname(new URL(import.meta.url).pathname), script = path.resolve(here, '../scripts/edgar.mjs'), mock = path.join(here, 'fixtures/edgar-mock.mjs');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
for (const seed of [1, 2, 3]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'edgar-rh-'));
  let r = seed * 9301; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  const L = [...Array(732)].map((_, i) => ({ t: 'A' + String.fromCharCode(65 + (i % 26)) + String.fromCharCode(65 + Math.floor(i / 26) % 26) + (i >= 676 ? 'X' : ''), ok: true }))
    .concat([...Array(268)].map((_, i) => ({ t: 'Z' + String.fromCharCode(65 + (i % 26)) + String.fromCharCode(65 + Math.floor(i / 26)), ok: false })));
  for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }
  fs.writeFileSync(path.join(dir, 'list.json'), JSON.stringify(L));
  const D0 = Date.parse('2026-12-22T03:17:00Z');
  const run = (day, env) => execFileSync('node', ['--import', mock, script], { cwd: dir, env: { ...process.env, SEC_UA: 'test', MOCK_LIST: path.join(dir, 'list.json'), FAKE_NOW: String(D0 + day * 864e5), ...env } }).toString();
  run(0, { FORCE: '1', MAX: '1000' });
  const last = {}; let maxGap = 0;
  for (const x of L) if (x.ok) last[x.t] = 0;
  for (let d = 1; d <= 45; d++) {
    run(d, { MAX: '150' });
    for (const x of L) if (x.ok) { const u = JSON.parse(fs.readFileSync(path.join(dir, 'data/edgar', x.t + '.json'), 'utf8')).upd; const day = Math.round((Date.parse(u) - Date.parse('2026-12-22')) / 864e5); if (day > last[x.t]) { maxGap = Math.max(maxGap, day - last[x.t]); last[x.t] = day; } }
  }
  const never = Object.values(last).filter(v => v === 0).length;
  const stale = Object.values(last).filter(v => v < 45 - 14).length;
  const mf = path.join(dir, 'data/edgar-missing.json'), miss = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf, 'utf8')) : {};
  ok(never === 0, `seed ${seed}: ${never} companies never refreshed after the first run`);
  ok(stale === 0 && maxGap <= 14, `seed ${seed}: ${stale} companies not refreshed in the last two weeks, longest gap ${maxGap} days`);
  ok(Object.keys(miss).length === 268, `seed ${seed}: ${Object.keys(miss).length} names recorded without data`);
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(`edgar refresh rehearsal: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
