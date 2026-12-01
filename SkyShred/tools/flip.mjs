import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422, deviceScaleFactor: 2 });
const errs = []; p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 140)); });
await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr&test=skate'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
await p.addStyleTag({ content: '#title,#go,#hud,#corner-btns{display:none !important}' });
await p.evaluate(() => { const { G } = window.__game; G.hold = false; G.s = G.world.gates[0].s - 90; });
// step the dive deterministically: pause, then advance the game loop by hand in small steps and photograph the rider
await p.evaluate(() => { window.__game.G.paused = false; });
let n = 0; const out = [];
for (let i = 0; i < 400 && n < 8; i++) {
  const s = await p.evaluate(() => { const { G, rider } = window.__game; return { st: G.skate && G.skate.state, fl: rider.flip ? +(rider.flip.t / rider.flip.dur).toFixed(2) : -1 }; });
  if (s.fl >= 0 && s.st === 'in') { await p.screenshot({ path: `shots/hud2/flip-${n}.png`, clip: { x: 300, y: 130, width: 320, height: 260 } }); out.push(s.fl); n++; } else await new Promise((r) => setTimeout(r, 25));
}
console.log('flip progress at each shot:', out.join(' '), '| errors:', errs.join('|') || 'none'); await b.close();
