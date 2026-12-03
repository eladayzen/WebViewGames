// Do enemy cars vanish in view? Plays a level and reports every car that went from alive and
// active to gone while within 70 m of the wagon (wrecks don't count: those die first), plus how
// many forks were taken. Also saves a screenshot of the play screen and of the story screen.
//   node tools/vanish.mjs [port] [level] [secs] [outdir]
import puppeteer from 'puppeteer-core';
const [port = '8155', L = '4', secs = '40', out = '.'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal'] });
const p = await b.newPage(); await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://127.0.0.1:${port}/index.html?level=${L}`);
await p.waitForFunction(() => window.__game && window.__game.G.state === 'story', { timeout: 60000 });
await new Promise((r) => setTimeout(r, 1500));
await p.screenshot({ path: `${out}/x-story.png` });
await p.goto(`http://127.0.0.1:${port}/index.html?auto=1&level=${L}`);
await p.waitForFunction(() => window.__game && window.__game.G.state === 'play', { timeout: 60000 });
await p.evaluate(() => {
  const g = window.__game; g.G.god = true;
  const V = (window.__van = { gone: [], forks: 0, heldAtFork: 0 }), was = new Map(); let hadJ = false;
  const tick = () => {
    const J = g.path.junction; if (hadJ && !J) V.forks++; hadJ = !!J;
    for (const e of g.enemies) {
      const now = e.active && e.alive, rel = e.s - g.player.s;
      const w = was.get(e);
      if (w && w.on && !e.active && e.alive && Math.abs(w.rel) < 70) V.gone.push({ t: +g.G.time.toFixed(1), rel: +w.rel.toFixed(0), nearFork: !!w.J });
      if (now && J && e.s > J.s) V.heldAtFork++;
      was.set(e, { on: now, rel, J: !!J });
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
await new Promise((r) => setTimeout(r, 6000));
await p.screenshot({ path: `${out}/x-play.png` });
await new Promise((r) => setTimeout(r, (+secs - 6) * 1000));
console.log('L' + L, JSON.stringify(await p.evaluate(() => ({ ...window.__van, state: window.__game.G.state, t: +window.__game.G.time.toFixed(1) }))), errs.length ? 'ERRORS ' + errs[0] : 'no page errors');
await b.close();
