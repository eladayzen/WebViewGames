import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
for (const [w, h] of [[1500, 760], [915, 422]]) { const p = await b.newPage(); await p.setViewport({ width: w, height: h }); const errs = []; p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 120)); });
  await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 }); await p.addStyleTag({ content: '#title,#go{display:none !important}' });
  await p.evaluate(() => { const g = window.__game.G; g.hold = false; g.s = g.world.gates[0].s - 100; });
  for (let i = 0; i < 80; i++) { await new Promise((r) => setTimeout(r, 150)); if (await p.evaluate(() => document.getElementById('xform').classList.contains('on'))) break; }
  await new Promise((r) => setTimeout(r, 1300)); await p.screenshot({ path: `shots/hud2/cut-${w}.png` }); console.log(w, errs.join('|') || 'no errors'); await p.close(); }
await b.close();
