// per-FRAME cost (all render passes summed, post pass included): draw calls, triangles, programs, textures, geometries, JS ms per frame
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const t0 = Date.now(); await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr' + (process.argv[2] || '')); await p.waitForFunction(() => window.__game && window.__game.G.hold, { timeout: 90000 });
console.log('load to title:', ((Date.now() - t0) / 1000).toFixed(1), 's');
await p.evaluate(() => { const { renderer } = window.__game; renderer.info.autoReset = false; window.__f = []; let cur = null;
  const o = renderer.render.bind(renderer); renderer.render = (...a) => { const t = performance.now(); const r = o(...a); if (cur) cur.ms += performance.now() - t; return r; };
  const tick = () => { const i = renderer.info; if (cur) { cur.calls = i.render.calls; cur.tris = i.render.triangles; window.__f.push(cur); } i.reset(); cur = { ms: 0 }; requestAnimationFrame(tick); }; requestAnimationFrame(tick); window.__begin(); });
const stat = async (name) => { await p.evaluate(() => { window.__f = []; }); await new Promise((r) => setTimeout(r, 2500));
  const s = await p.evaluate(() => { const f = window.__f, n = f.length, avg = (k) => f.reduce((a, x) => a + x[k], 0) / n, mx = (k) => Math.max(...f.map((x) => x[k])); const m = window.__game.renderer.info.memory;
    return { frames: n, calls: Math.round(avg('calls')), callsMax: mx('calls'), tris: Math.round(avg('tris')), trisMax: mx('tris'), renderMs: +avg('ms').toFixed(2), geos: m.geometries, texs: m.textures, progs: window.__game.renderer.info.programs.length, s: Math.round(window.__game.G.s), state: window.__game.G.skate?.state || window.__game.G.phase }; });
  console.log(name.padEnd(10), JSON.stringify(s)); };
await new Promise((r) => setTimeout(r, 3000)); await stat('start');
for (const frac of [0.25, 0.5, 0.7, 0.85]) { await p.evaluate((f) => { const G = window.__game.G; G.s = G.leg.len * f; }, frac); await new Promise((r) => setTimeout(r, 800)); await stat('at ' + frac); }
console.log('errors:', errs.join(' | ') || 'none'); await b.close();
