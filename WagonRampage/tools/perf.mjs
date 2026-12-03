// Where a frame goes. For each level: play ~9 s with the autopilot, pause, then on that frozen
// scene time the full render and the same render with one part switched off (mirror, bloom,
// shadows), each ended with gl.finish() so the GPU work is counted. Also reports draw calls and
// triangles per pass, and the CPU cost of one game step.
//   node tools/perf.mjs [port] [levels 1,3,5] [width] [height] [deviceScaleFactor]
import puppeteer from 'puppeteer-core';
const [port = '8155', lv = '1,3,4,6', w = '915', h = '412', dsf = '2'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal'] });
for (const L of lv.split(',').map(Number)) {
  const p = await b.newPage(); await p.setViewport({ width: +w, height: +h, deviceScaleFactor: +dsf });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`http://127.0.0.1:${port}/index.html?auto=1&level=${L}`);
  await p.waitForFunction(() => window.__game && window.__game.G.state === 'play', { timeout: 60000 });
  await p.evaluate(() => { window.__game.G.god = true; });
  await p.waitForFunction(() => window.__game.G.time > 9, { timeout: 90000, polling: 100 });
  const r = await p.evaluate(async () => {
    const g = window.__game, gl = g.renderer.getContext(), info = g.renderer.info;
    g.G.paused = true;
    await new Promise((r) => setTimeout(r, 200));
    const time = (n = 40) => { g.render(); gl.finish(); const t0 = performance.now(); for (let i = 0; i < n; i++) { g.render(); gl.finish(); } return +((performance.now() - t0) / n).toFixed(2); };
    const out = {};
    out.full = time();
    window.__noRefl = true; out.noMirror = time(); window.__noRefl = false;
    g.bloom.enabled = false; out.noBloom = time(); g.bloom.enabled = true;
    g.renderer.shadowMap.enabled = false; g.sun.castShadow = false; out.noShadow = time(); g.sun.castShadow = true; g.renderer.shadowMap.enabled = true;
    out.full2 = time();
    info.autoReset = false; info.reset(); g.render(); out.calls = info.render.calls; out.tris = info.render.triangles;
    info.reset(); window.__noRefl = true; g.render(); window.__noRefl = false; out.callsNoMirror = info.render.calls; out.trisNoMirror = info.render.triangles; info.autoReset = true;
    out.geoms = info.memory.geometries; out.tex = info.memory.textures; out.programs = info.programs.length;
    let n = 0; g.scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine) n++; }); out.objects = n;
    g.G.paused = false;
    const t0 = performance.now(); for (let i = 0; i < 120; i++) g.step(1 / 60, 1 / 60); out.stepMs = +((performance.now() - t0) / 120).toFixed(3);
    out.px = gl.drawingBufferWidth + 'x' + gl.drawingBufferHeight;
    return out;
  });
  console.log('L' + L, JSON.stringify(r), errs.length ? 'ERRORS ' + errs.slice(0, 2) : '');
  await p.close();
}
await b.close();
