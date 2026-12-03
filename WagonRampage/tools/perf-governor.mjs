// The quality governor's decisions, driven with made-up frame times (the real loop keeps
// running at 60 fps underneath, which only adds fast samples: each case feeds 40 fakes per real
// frame so the fakes dominate).
//   A: 30 ms frames that get better after a step (GPU-bound)   -> steps down, stays
//   B: 33 ms frames that never get better (a 30 Hz display)    -> steps down once, undoes it, locks
//   C: 16.7 ms frames                                          -> never steps
// Also checks the drawing buffer really shrinks with the step, and ?q=N.
//   node tools/perf-governor.mjs [port]
import puppeteer from 'puppeteer-core';
const [port = '8155'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal'] });
const run = async (name, url, fn) => {
  const p = await b.newPage(); await p.setViewport({ width: 915, height: 412, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`http://127.0.0.1:${port}/index.html?auto=1&level=1${url}`);
  await p.waitForFunction(() => window.__game && window.__game.G.state === 'play' && window.__game.G.time > 2.5, { timeout: 60000 });
  const r = await p.evaluate(fn);
  console.log(name, JSON.stringify(r), errs.length ? 'ERRORS ' + errs[0] : '');
  await p.close();
};
const feed = `const g = window.__game, gl = g.renderer.getContext(); g.G.god = true;
  const buf = () => gl.drawingBufferWidth + 'x' + gl.drawingBufferHeight;
  const feed = (ms, secs) => { for (let i = 0; i < secs * 1000 / ms; i++) g.govern(ms); };`;
await run('A gpu-bound ', '', new Function(`${feed} const b0 = buf(); feed(30, 3); const t1 = g.Q.tier, b1 = buf(); feed(22.5, 3); const t2 = g.Q.tier; feed(16.7, 4); return { start: b0, afterSlow: t1, buf: b1, afterBetter: t2, locked: g.Q.locked, end: g.Q.tier, endBuf: buf() };`));
await run('B 30Hz panel ', '', new Function(`${feed} const b0 = buf(); feed(33.3, 2.2); const t1 = g.Q.tier; feed(33.3, 6); return { start: b0, afterSlow: t1, end: g.Q.tier, locked: g.Q.locked, endBuf: buf() };`));
await run('C fast       ', '', new Function(`${feed} feed(16.7, 10); return { end: g.Q.tier, locked: g.Q.locked, buf: buf() };`));
await run('D ?q=2       ', '&q=2', new Function(`${feed} return { tier: g.Q.tier, locked: g.Q.locked, buf: buf() };`));
await b.close();
