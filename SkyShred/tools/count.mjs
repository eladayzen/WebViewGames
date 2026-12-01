import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
for (const leg of [0, 1, 2]) { const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`http://127.0.0.1:8141/?auto=1&mode=lr&leg=${leg}`); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
  console.log('leg', leg, JSON.stringify(await p.evaluate(() => { const c = {}; for (const s of window.__game.G.leg.structs) c[s.kind] = (c[s.kind] || 0) + 1; return { L: Math.round(window.__game.G.leg.L), ...c }; })), errs.join('|') || 'no errors'); await p.close(); }
await b.close();
