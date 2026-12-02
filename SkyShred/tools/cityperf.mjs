import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text().slice(0, 150)); });
const t0 = Date.now(); await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr&env=city'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 90000 });
console.log('load to playable:', ((Date.now() - t0) / 1000).toFixed(1), 's');
await p.addStyleTag({ content: '#title,#go{display:none !important}' });
await p.evaluate(() => { const { G, renderer } = window.__game; G.hold = false; window.__r = 0; const o = renderer.render.bind(renderer); renderer.render = (...a) => { window.__r++; return o(...a); }; });
for (const [name, s] of [['freefall', 120], ['pullout', 950], ['canyon', 1500], ['canyon2', 2600]]) {
  await p.evaluate((s) => { window.__game.G.s = s; }, s); await new Promise((r) => setTimeout(r, 1500));
  const a = await p.evaluate(() => window.__r); await new Promise((r) => setTimeout(r, 2000)); const c = await p.evaluate(() => ({ r: window.__r, info: JSON.parse(JSON.stringify({ calls: window.__game.renderer.info.render.calls, tris: window.__game.renderer.info.render.triangles })) }));
  console.log(name, 'fps≈', ((c.r - a) / 2).toFixed(0), 'draw calls', c.info.calls, 'triangles', c.info.tris);
}
console.log('errors:', errs.join('|') || 'none'); await b.close();
