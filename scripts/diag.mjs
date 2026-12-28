import fs from 'node:fs'; import crypto from 'node:crypto';
const H = { Authorization: `Token ${process.env.TIINGO_KEY}` }, o = { now: new Date().toISOString(), iex: await (await fetch('https://api.tiingo.com/iex/?tickers=cf,mu,aapl,brk-b,spy', { headers: H })).json(), daily: {} };
for (const t of ['cf', 'mu', 'aapl']) o.daily[t] = await (await fetch(`https://api.tiingo.com/tiingo/daily/${t}/prices?startDate=2026-12-18`, { headers: H })).json();
const k = crypto.randomBytes(32), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv);
fs.writeFileSync('data/top/check.json', JSON.stringify({ k: crypto.publicEncrypt({ key: Buffer.from(process.env.TOP_CHECK_PUB, 'base64').toString(), oaepHash: 'sha256' }, k).toString('base64'), iv: iv.toString('base64'), ct: Buffer.concat([c.update(JSON.stringify(o)), c.final(), c.getAuthTag()]).toString('base64') }));
