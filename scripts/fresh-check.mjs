// זמני: מצפין את תוצאת הרשימה הנעולה במפתח ציבורי חד־פעמי, לבדיקה. נמחק אחרי ההרצה
import fs from 'node:fs'; import crypto from 'node:crypto';
process.env.TOP_NO_RUN = '1'; const { unseal } = await import('./top-fresh.mjs');
const o = unseal(JSON.parse(fs.readFileSync('data/top/fresh.json', 'utf8')), process.env.TIINGO_KEY), k = crypto.randomBytes(32), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv), t = Buffer.concat([c.update(JSON.stringify(o)), c.final(), c.getAuthTag()]);
fs.writeFileSync('data/top/check.json', JSON.stringify({ k: crypto.publicEncrypt({ key: Buffer.from(process.env.PUB, 'base64').toString(), oaepHash: 'sha256' }, k).toString('base64'), iv: iv.toString('base64'), ct: t.toString('base64') })); console.log('check written');
