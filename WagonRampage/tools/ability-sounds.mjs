// Does every ability reach its own clip in real play? Starts each power in turn on level 6 with
// the autopilot and counts which clips actually played (Chrome is muted; the graph still runs).
//   node tools/ability-sounds.mjs [port]
import puppeteer from 'puppeteer-core';
const [port = '8155'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 412, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://127.0.0.1:${port}/index.html?auto=1&level=6`);
await p.waitForFunction(() => window.__game && window.__game.G.state === 'play' && window.__game.G.time > 2, { timeout: 60000 });
await p.evaluate(() => {
  const g = window.__game, a = g.audio; g.G.god = true; a.start();
  window.__played = {}; window.__missed = {};
  const orig = a._clip.bind(a);
  window.__hov = { on: 0, off: 0 }; setInterval(() => { window.__hov[a.hovOn ? 'on' : 'off']++; }, 100);
  a._clip = (n, ...r) => { const ok = orig(n, ...r); (ok ? window.__played : window.__missed)[n] = ((ok ? window.__played : window.__missed)[n] || 0) + 1; return ok; };
});
await p.waitForFunction(() => Object.keys(window.__game.audio.buf).length >= 18, { timeout: 20000 });
for (const [fn, kind, secs] of [['startBuff', 'raph', 7], ['startBuff', 'mike', 7], ['startBuff', 'donnie', 7], ['startGadget', 'saws', 5], ['startGadget', 'shield', 9], ['startGadget', 'nitro', 4], ['startGadget', 'harpoon', 9]]) {
  await p.evaluate((fn, kind) => { const g = window.__game; for (let i = 0; i < 3; i++) g.spawnEnemy(i ? 'racer' : 'truck', 30 + i * 12); g[fn](kind); }, fn, kind);
  await new Promise((r) => setTimeout(r, secs * 1000));
}
const r = await p.evaluate(() => ({ hoverTenths: window.__hov, played: window.__played, notLoaded: window.__missed, track: window.__game.audio.track, state: window.__game.G.state }));
console.log(JSON.stringify(r), errs.length ? 'ERRORS ' + errs[0] : 'no page errors');
await b.close();
