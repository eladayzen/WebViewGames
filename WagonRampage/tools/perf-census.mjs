// What the draw calls are. Counts visible meshes by owner (world chunks, cars, the rest) and, in
// the world, by material, at ~9 s into a level.
//   node tools/perf-census.mjs [port] [level]
import puppeteer from 'puppeteer-core';
const [port = '8155', L = '3'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 412, deviceScaleFactor: 2 });
await p.goto(`http://127.0.0.1:${port}/index.html?auto=1&level=${L}`);
await p.waitForFunction(() => window.__game && window.__game.G.state === 'play', { timeout: 60000 });
await p.evaluate(() => { window.__game.G.god = true; });
await p.waitForFunction(() => window.__game.G.time > 9, { timeout: 90000, polling: 100 });
const r = await p.evaluate(() => {
  const g = window.__game, w = g.world;
  const count = (root) => { let n = 0, t = 0; root.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine) && o.visible) { let q = o, vis = true; while (q) { if (!q.visible) vis = false; q = q.parent; } if (vis) { n += Array.isArray(o.material) ? o.material.length : 1; const ge = o.geometry; t += (ge.index ? ge.index.count : ge.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); } } }); return [n, Math.round(t)]; };
  const out = { scene: count(g.scene), world: count(w.root), chunks: w.chunks.length, previews: w.previews.length, player: count(g.player.group) };
  out.enemies = g.enemies.map((e) => count(e.group)[0] + (e.active ? 'a' : ''));
  const names = {}; for (const [k, m] of Object.entries(w.mat)) names[m.uuid] = k;
  w.uppers.forEach((u, i) => { names[u.m.uuid] = 'upper' + i; }); w.grounds.forEach((m, i) => { names[m.uuid] = 'ground' + i; }); w.neonMats.forEach((m, i) => { names[m.uuid] = 'neon' + i; });
  const by = {}; w.root.traverse((o) => { if (o.isMesh) { const k = names[o.material.uuid] || o.material.type; by[k] = (by[k] || 0) + 1; } });
  out.byMat = by;
  const top = {}; for (const c of g.scene.children) top[c.type + (c.name ? ':' + c.name : '')] = (top[c.type] || 0) + count(c)[0];
  const st = {}; for (const c of g.stage.children) { const k = c.name || c.type; st[k] = (st[k] || 0) + count(c)[0]; }
  out.sceneTop = top; out.stage = st;
  return out;
});
console.log(JSON.stringify(r, null, 1));
await b.close();
