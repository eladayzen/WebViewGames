import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422, deviceScaleFactor: 2 });
const errs = []; p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); }); p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
await p.addStyleTag({ content: '#title,#go{display:none !important}' });
await p.evaluate(() => { const { G } = window.__game; G.hold = false; const sec = G.leg.sections.filter((x) => x.kind === 'fight')[0]; G.s = sec.s0 - 5; });
let n = 0; for (let i = 0; i < 80 && n < 3; i++) { await new Promise((r) => setTimeout(r, 300)); const d = await p.evaluate(() => { const c = window.__game.combat; const x = c.drones.find((d) => !d.static && d.alive && d.on && d.dist < 90); return !!x; }); if (d) { await p.screenshot({ path: `shots/hud2/dronefight-${n++}.png` }); await new Promise((r) => setTimeout(r, 700)); } }
console.log('shots', n, errs.join('|') || 'no errors'); await b.close();
