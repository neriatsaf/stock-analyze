// synthetic prices: mode 'null' = random walk; 'mom' = persistent per-stock drift that changes slowly (momentum)
import fs from 'node:fs'; import path from 'node:path';
const [dir, mode] = process.argv.slice(2);
fs.mkdirSync(dir, { recursive: true });
let s = 7; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const months = []; for (let y = 2014; y <= 2026; y++) for (let m = 1; m <= 12; m++) months.push(`${y}-${String(m).padStart(2, '0')}`);
const list = ['SPY']; const mk = (drift) => { let p = 100, d = 0; const o = {}; for (const ym of months) { d = mode === 'mom' ? 0.9 * d + 0.1 * 0.03 * gauss() * 3 : 0; p *= 1 + 0.007 + (mode === 'mom' ? d : 0) + 0.06 * gauss(); o[ym] = Math.max(p, 0.5); } return o; };
fs.writeFileSync(path.join(dir, 'SPY.json'), JSON.stringify(mk()));
for (let k = 0; k < 200; k++) { const t = 'S' + String.fromCharCode(65 + k % 26) + String.fromCharCode(65 + Math.floor(k / 26)); list.push(t); fs.writeFileSync(path.join(dir, t + '.json'), JSON.stringify(mk())); }
fs.writeFileSync(path.join(dir, '_list.json'), JSON.stringify(list));
