// What a stalled frame is made of. Wraps requestAnimationFrame before the page loads, so every
// frame reports: the gap since the last frame, the time inside the game's own callback, and how
// much of that was inside renderer.render (GPU submission). Frames with a gap over 34 ms are
// listed with what the game was doing (new shader programs, enemies alive, particles).
//   node tools/perf-stall.mjs [port] [level] [secs]
import puppeteer from 'puppeteer-core';
const [port = '8155', L = '4', secs = '25'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 412, deviceScaleFactor: 2 });
await p.evaluateOnNewDocument(() => {
  const P = (window.__st = { frames: [], renderMs: 0 });
  const raf = window.requestAnimationFrame.bind(window);
  let last = 0;
  window.requestAnimationFrame = (cb) => raf((now) => {
    const t0 = performance.now(); P.renderMs = 0;
    cb(now);
    const cbMs = performance.now() - t0, g = window.__game;
    if (g) {
      const pr = g.renderer.info.programs, seen = (P.seen ??= new Set()), fresh = [];
      for (const q of pr) if (!seen.has(q.id)) { seen.add(q.id); fresh.push(q.name); }
      if (fresh.length && g.G.state === 'play' && g.G.time > 0.5) {
        const mats = new Set(); (P.known ??= new Set());
        g.scene.traverse((o) => { if (o.material && !P.known.has(o.uuid)) { P.known.add(o.uuid); let n = o, path = []; while (n && path.length < 4) { path.push(n.name || n.type); n = n.parent; } mats.add(o.material.type + (o.material.transparent ? '/T' : '') + ' <' + path.join('<')); } });
        (P.newProgs ??= []).push({ t: +g.G.time.toFixed(1), fresh, newObjects: [...mats].slice(0, 12) });
      } else if (g.scene) g.scene.traverse((o) => { if (o.material) (P.known ??= new Set()).add(o.uuid); });
    }
    if (g && g.G.state === 'play') P.frames.push({ gap: now - last, cb: cbMs, render: P.renderMs, t: g.G.time, progs: g.renderer.info.programs.length, geo: g.renderer.info.memory.geometries, tex: g.renderer.info.memory.textures, alive: g.enemies.filter((e) => e.active).length });
    last = now;
  });
});
await p.goto(`http://127.0.0.1:${port}/index.html?auto=1&level=${L}`);
await p.waitForFunction(() => window.__game && window.__game.G.state === 'play', { timeout: 60000 });
await p.evaluate(() => {
  const g = window.__game; g.G.god = true;
  const r = g.renderer, orig = r.render.bind(r);
  r.render = (...a) => { const t = performance.now(); orig(...a); window.__st.renderMs += performance.now() - t; };
});
await new Promise((r) => setTimeout(r, +secs * 1000));
const r = await p.evaluate(() => {
  const F = window.__st.frames.slice(10), out = [];
  for (let i = 1; i < F.length; i++) if (F[i].gap > 34 || F[i].cb > 12) out.push({ t: +F[i].t.toFixed(1), gap: Math.round(F[i].gap), cb: +F[i].cb.toFixed(1), render: +F[i].render.toFixed(1), prevCb: +F[i - 1].cb.toFixed(1), prevRender: +F[i - 1].render.toFixed(1), dProgs: F[i].progs - F[i - 1].progs, dGeo: F[i].geo - F[i - 1].geo, dTex: F[i].tex - F[i - 1].tex, alive: F[i].alive });
  const m = (k) => +(F.reduce((s, f) => s + f[k], 0) / F.length).toFixed(2);
  return { newProgs: window.__st.newProgs, n: F.length, meanGap: m('gap'), meanCb: m('cb'), meanRender: m('render'), stalls: out };
});
console.log('L' + L, JSON.stringify(r, null, 0).replace(/\},\{/g, '},\n {'));
await b.close();
