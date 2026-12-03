// the far-car cull hands the cars back in time: visible from 600 m before the road run and through it
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr'); await p.waitForFunction(() => window.__game && window.__game.G.leg, { timeout: 120000 });
await p.evaluate(() => window.__begin && window.__begin()); await new Promise((r) => setTimeout(r, 4000));
for (const gap of [800, 590, 300, 0, -200]) {
  const r = await p.evaluate(async (gap) => { const G = window.__game.G, sk = G.world.skate; G.s = sk.s0 - gap; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return { gap, s: Math.round(G.s), cars: sk.cars.length, visible: sk.cars.filter((c) => c.visible).length }; }, gap);
  console.log(JSON.stringify(r));
}
console.log('errors:', errs.join(' | ') || 'none'); await b.close();
