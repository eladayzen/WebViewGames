// the jump off the tower and the engine take-off at the end of the road: screenshots of each beat, on autopilot, through to the next leg's jump
import puppeteer from 'puppeteer-core';
const OUT = process.argv[2] || '.';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 });
const errs = []; p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 200)); }); p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr'); await p.waitForFunction(() => window.__game && window.__game.G.leap, { timeout: 60000 });
const shot = (n) => p.screenshot({ path: OUT + '/' + n + '.png' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (const [ms, n] of [[150, 'a1-runup'], [550, 'a2-edge'], [450, 'a3-leap'], [450, 'a4-wings'], [900, 'a5-dive']]) { await wait(ms); await shot(n); }
const st = async () => p.evaluate(() => { const g = window.__game.G; return { leg: g.legIdx, s: Math.round(g.s), sk: g.skate && g.skate.state, leap: !!g.leap, roof: !!g.roof, eng: +(window.__game.rider.engine || 0).toFixed(2), y: +g.pos.y.toFixed(1) }; });
const t0 = Date.now(); let got = {};
while (Date.now() - t0 < 160000) {
  const s = await st();
  if (s.sk === 'ride' && !got.ride) { got.ride = 1; await shot('b0-road'); }
  if (s.sk === 'ign' && !got.ign) { got.ign = 1; await shot('b1-ignition'); await wait(350); await shot('b2-liftoff'); console.log('ignition', JSON.stringify(await st())); }
  if (s.sk === 'out' && !got.out) { got.out = 1; await wait(300); await shot('b3-climb'); console.log('out', JSON.stringify(await st())); await wait(1200); await shot('b4-boost'); console.log('boost', JSON.stringify(await st())); }
  if (s.leg >= 1 && s.leap && !got.leap2) { got.leap2 = 1; await wait(500); await shot('c1-leg2-runup'); await wait(700); await shot('c2-leg2-leap'); console.log('leg 2 leap ok'); break; }
  await wait(60);
}
console.log('beats seen:', JSON.stringify(got)); console.log('errors:', [...new Set(errs)].join(' | ') || 'none'); await b.close();
