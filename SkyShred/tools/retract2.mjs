import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422, deviceScaleFactor: 4 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
await p.addStyleTag({ content: '#hud,#corner-btns,#title,#go{display:none !important}' });
const w = (ms) => new Promise((r) => setTimeout(r, ms));
await p.evaluate(() => { const g = window.__game.G; g.hold = false; g.s = g.world.gates[0].s - 100; });
for (let i = 0; i < 200; i++) { await w(200); const st = await p.evaluate(() => { const { G } = window.__game; return G.skate && G.skate.state; }); if (st === 'ride') break; }
await p.evaluate(() => { window.__game.G.paused = true; window.__game.rider.setMode('skate'); });
await w(300);
// step the retract manually
for (let i = 0; i < 10; i++) {
  await p.evaluate((i) => { const { rider, G, renderer, scene, camera } = window.__game; if (i === 0) rider.setMode('glide'); rider.update(0.03, G.t += 0.03, { yaw: G.yaw, pitch: 0, roll: 0 }, 1); renderer.render(scene, camera); }, i);
  await p.screenshot({ path: `shots/hud2/rt-${i}.png`, clip: { x: 350, y: 250, width: 90, height: 70 } });
}
console.log(errs.join('|') || 'no errors'); await b.close();
