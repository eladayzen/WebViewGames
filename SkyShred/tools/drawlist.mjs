// what is drawn: every visible mesh in the camera frustum, grouped by name / parent, with triangle counts and instancing
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 });
await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr'); await p.waitForFunction(() => window.__game && window.__game.G.leg, { timeout: 120000 });
await p.evaluate(async () => { const T = await import('/node_modules/.vite/deps/three.js'); window.__frustum = (pm) => { const f = new T.Frustum().setFromProjectionMatrix(pm); return (o) => f.intersectsObject(o); }; window.__begin && window.__begin(); }); await new Promise((r) => setTimeout(r, 4000));
for (const frac of [0.05, 0.4, 0.8]) {
  if (frac > 0.05) { await p.evaluate((f) => { const G = window.__game.G; G.s = G.leg.L * f; }, frac); await new Promise((r) => setTimeout(r, 1500)); }
  const r = await p.evaluate(() => { const { scene, camera, G } = window.__game; const T = window.__game.THREE || null;
    const cam = camera; cam.updateMatrixWorld(); const pm = cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse);
    const fr = new (Object.getPrototypeOf(cam.frustum || {}).constructor === Object ? Object : Object)(); const out = {}; let total = 0, tris = 0;
    const F = window.__frustum(pm);
    scene.traverseVisible((o) => { if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return; if (o.frustumCulled && o.geometry && !F(o)) return;
      const g = o.geometry, n = g ? (g.index ? g.index.count : (g.attributes.position?.count || 0)) / 3 : 0, inst = o.isInstancedMesh ? o.count : 1;
      let top = o, path = []; while (top.parent && top.parent !== scene) { top = top.parent; } const ti = scene.children.indexOf(top);
      let d2 = o.parent; for (let i = 0; i < 2 && d2 && d2 !== top; i++) d2 = d2.parent;
      const wp = o.getWorldPosition(new o.position.constructor()); const dist = wp.distanceTo(cam.position);
      const key = 'top#' + ti + '(' + (top.name || top.type) + ',' + top.children.length + 'ch) | ' + (o.material?.type || '') + (o.isInstancedMesh ? ' x' + inst : '') + (o.material?.transparent ? ' T' : '') + (o.material?.color ? ' #' + o.material.color.getHexString() : '');
      const e = out[key] || (out[key] = { n: 0, tris: 0, dmin: 1e9, dmax: 0 }); e.n++; e.tris += n * inst; e.dmin = Math.min(e.dmin, dist); e.dmax = Math.max(e.dmax, dist); total++; tris += n * inst; });
    return { fog: scene.fog && { type: scene.fog.type, near: scene.fog.near, far: scene.fog.far, density: scene.fog.density }, far: cam.far, s: Math.round(G.s), total, tris: Math.round(tris), top: Object.entries(out).sort((a, b) => b[1].n - a[1].n).slice(0, 25).map(([k, v]) => `${v.n} draws, ${Math.round(v.tris)} tris, ${Math.round(v.dmin)}-${Math.round(v.dmax)} m : ${k}`) }; });
  console.log('s=' + r.s, 'draws', r.total, 'tris', r.tris, 'fog', JSON.stringify(r.fog), 'camFar', r.far); for (const l of r.top) console.log('  ' + l);
}
await b.close();
