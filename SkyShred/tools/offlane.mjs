import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 });
const errs = []; p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 140)); });
for (const lat0 of [26, -26, 0]) {
  await p.goto('http://127.0.0.1:8141/?mode=lr&test=skate'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
  await p.evaluate((lat0) => { const { G } = window.__game; G.hold = false; G.s = G.world.gates[0].s - 80; G.lat = lat0; window.__lat = []; setInterval(() => { const g = window.__game.G; window.__lat.push([g.skate ? g.skate.state : 'fly', +g.lat.toFixed(1)]); }, 50); }, lat0);
  await new Promise((r) => setTimeout(r, 4500));
  const lat = await p.evaluate(() => window.__lat); let maxJump = 0; for (let i = 1; i < lat.length; i++) maxJump = Math.max(maxJump, Math.abs(lat[i][1] - lat[i - 1][1]));
  const at = (st) => lat.find((x) => x[0] === st); console.log(`start lat ${lat0}: at dive start ${at('in') && at('in')[1]}, first ride ${at('ride') && at('ride')[1]}, biggest jump between frames ${maxJump.toFixed(2)} m`);
}
console.log('errors:', errs.join('|') || 'none'); await b.close();
