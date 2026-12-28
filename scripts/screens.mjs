// צילומי מסך של האפליקציה הבנויה: 390 ו־1280 פיקסלים, בהיר וכהה. שימוש: node scripts/screens.mjs HTML OUTDIR
// צריך playwright (NODE_PATH). דפדפן אחר: CHROME=path. הנתונים: הרשימה הרשמית מ־data/top, בלי רשת ובלי מפתחות
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
const [html, out] = process.argv.slice(2); if (!html || !out) { console.error('node scripts/screens.mjs HTML OUTDIR'); process.exit(1); }
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'top'), rd = f => { try { return JSON.parse(fs.readFileSync(path.join(R, f), 'utf8')); } catch (e) { return null; } };
fs.mkdirSync(out, { recursive: true });
const { chromium } = createRequire(import.meta.url)('playwright'), b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {}); let bad = 0;
for (const w of [390, 1280]) for (const colorScheme of ['light', 'dark']) {
  const c = await b.newContext({ viewport: { width: w, height: w < 500 ? 844 : 900 }, colorScheme, deviceScaleFactor: 1, isMobile: w < 500, hasTouch: w < 500 }), p = await c.newPage();
  p.on('pageerror', e => { bad++; console.log('שגיאה בדף:', e.message); });
  await p.addInitScript(([l, h]) => { window.fetch = async u => { const j = /top\/list/.test(u) ? l : /top\/history/.test(u) ? h : null; return { ok: !!j, status: j ? 200 : 404, json: async () => j || {} }; }; }, [rd('list.json'), rd('history.json')]);
  await p.goto('file://' + path.resolve(html)); await p.waitForTimeout(400);
  const shot = n => p.screenshot({ path: path.join(out, `${n}-${w}-${colorScheme}.png`), fullPage: n === 'home' });
  await shot('home'); await p.click('#infoBtn'); await p.waitForTimeout(350); await shot('menu');
  const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 0) { bad++; console.log(`גלילה לרוחב ב־${w}: ${over}`); }
  await c.close();
}
await b.close(); process.exit(bad ? 1 : 0);
