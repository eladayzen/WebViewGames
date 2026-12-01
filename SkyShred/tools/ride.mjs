import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422, deviceScaleFactor: 2 });
const errs = []; p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 140)); });
await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr&test=skate'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
await p.addStyleTag({ content: '#title,#go{display:none !important}' });
await p.evaluate(() => { const { G } = window.__game; G.hold = false; G.s = G.world.gates[0].s - 90; });
for (let i = 0; i < 300; i++) { const st = await p.evaluate(() => { const g = window.__game.G; return g.skate && g.skate.state; }); if (st === 'ride') break; await new Promise((r) => setTimeout(r, 30)); }
await new Promise((r) => setTimeout(r, 1500)); await p.screenshot({ path: 'shots/hud2/ride-0.png' }); await new Promise((r) => setTimeout(r, 1800)); await p.screenshot({ path: 'shots/hud2/ride-1.png' });
console.log(errs.join('|') || 'no errors'); await b.close();
