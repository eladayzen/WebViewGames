// proof for a distance cull: pause at several points before the road run, screenshot with the road group shown and hidden, count changed pixels
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const OUT = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 });
await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr'); await p.waitForFunction(() => window.__game && window.__game.G.leg, { timeout: 120000 });
await p.addStyleTag({ content: '#pause-overlay,#hud,#corner-btns,#title{display:none !important}' });
await p.evaluate(() => window.__begin && window.__begin()); await new Promise((r) => setTimeout(r, 4500));
const diff = async () => p.evaluate(async () => {
  const c = document.querySelector('#game canvas'); const grab = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => { const t = document.createElement('canvas'); t.width = c.width; t.height = c.height; const x = t.getContext('2d'); x.drawImage(c, 0, 0); r(x.getImageData(0, 0, t.width, t.height).data); })));
  const G = window.__game.G; G.noCull = true; const a = await grab(); G.noCull = false; const bb = await grab(); const culled = !G.world.skate.cars[0].visible;
  let n = 0, mx = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - bb[i]), Math.abs(a[i + 1] - bb[i + 1]), Math.abs(a[i + 2] - bb[i + 2])); if (d) { n++; mx = Math.max(mx, d); } }
  return { culled, changedPixels: n, maxDelta: mx }; });
for (const leg of [0, 1, 2]) {
  if (leg) { await p.evaluate((n) => { const g = window.__game; g.G.paused = false; g.startLeg(n); }, leg); await new Promise((r) => setTimeout(r, 2500)); }
  const sk = await p.evaluate(() => { const G = window.__game.G; return { leg: G.legIdx, s0: G.world.skate.s0 }; });
  for (const gap of [9999, 2000, 1500, 1000, 700]) {
    await p.evaluate((s) => { const G = window.__game.G; G.paused = false; G.hold = false; G.leap = null; G.phase = 'glide'; G.s = s; }, Math.max(5, sk.s0 - gap)); await new Promise((r) => setTimeout(r, 900));
    await p.evaluate(() => { window.__game.G.paused = true; }); await new Promise((r) => setTimeout(r, 300));
    console.log('leg', sk.leg, 'gap', gap, JSON.stringify(await diff()));
  }
}
await b.close();
