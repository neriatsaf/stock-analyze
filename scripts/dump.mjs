import fs from 'node:fs';
const UA = process.env.SEC_UA, H = { headers: { 'User-Agent': UA } }, out = [];
for (const [cik, dir, f] of [[1070423, '000107042326000058', 'paa-20260930_htm.xml'], [1070423, '000107042326000014', 'paa-20251231_htm.xml']]) {
  const x = await (await fetch(`https://www.sec.gov/Archives/edgar/data/${cik}/${dir}/${f}`, H)).text(); const ctx = {};
  for (const m of x.matchAll(/<(?:xbrli:)?context id="([^"]+)">([\s\S]*?)<\/(?:xbrli:)?context>/g)) ctx[m[1]] = [(m[2].match(/startDate>([^<]+)/) || [])[1], (m[2].match(/(?:endDate|instant)>([^<]+)/) || [])[1], [...m[2].matchAll(/dimension="([^"]+)">([^<]+)/g)].map(z => z[1] + '=' + z[2]).join(';')];
  for (const m of x.matchAll(/<([a-z-]+:[A-Za-z0-9]+) contextRef="([^"]+)"[^>]*>(-?[\d.]+)</g)) if (/Common|Unitholder|Participating|Preferred|EarningsPer|NetIncomeLoss$/.test(m[1])) out.push([f, m[1], m[3], ...(ctx[m[2]] || [])].join('|'));
}
fs.rmSync('dump', { recursive: true, force: true }); fs.mkdirSync('dump'); fs.writeFileSync('dump/paa.txt', out.join('\n')); console.log(out.length);
