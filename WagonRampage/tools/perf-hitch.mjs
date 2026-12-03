// Hitches. Plays a level for `secs` with the autopilot and reports: the cost of every chunk the
// world builds (count, mean, worst), and the frame-time distribution (mean, p95, p99, worst,
// frames over 25 ms and 34 ms).
//   node tools/perf-hitch.mjs [port] [level] [secs]
import puppeteer from 'puppeteer-core';
const [port = '8155', L = '4', secs = '30'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 412, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://127.0.0.1:${port}/index.html?auto=1&level=${L}`);
await p.waitForFunction(() => window.__game && window.__game.G.state === 'play', { timeout: 60000 });
await p.evaluate(() => {
  const g = window.__game, w = g.world; g.G.god = true;
  const P = (window.__perf = { chunk: [], frame: [] });
  const orig = w._chunk.bind(w);
  w._chunk = (...a) => { const t = performance.now(); orig(...a); P.chunk.push(performance.now() - t); };
  let last = performance.now();
  P.big = []; let progs = g.renderer.info.programs.length;
  const tick = (now) => { const d = now - last; P.frame.push(d); const n = g.renderer.info.programs.length; if (d > 34) P.big.push({ ms: Math.round(d), t: +g.G.time.toFixed(1), state: g.G.state, newPrograms: n - progs, paused: !!g.G.paused, hidden: document.hidden }); progs = n; last = now; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
await new Promise((r) => setTimeout(r, +secs * 1000));
const r = await p.evaluate(() => {
  const P = window.__perf, st = (a) => { const s = [...a].sort((x, y) => x - y), q = (f) => +(s[Math.min(s.length - 1, Math.floor(s.length * f))] || 0).toFixed(2); return { n: s.length, mean: +(s.reduce((x, y) => x + y, 0) / (s.length || 1)).toFixed(2), p95: q(0.95), p99: q(0.99), max: q(1) }; };
  const f = P.frame.slice(5);
  return { chunk: st(P.chunk), frame: st(f), over25: f.filter((x) => x > 25).length, over34: f.filter((x) => x > 34).length, big: P.big, state: window.__game.G.state };
});
console.log('L' + L, JSON.stringify(r), errs.length ? 'ERRORS ' + errs.slice(0, 2) : '');
await b.close();
