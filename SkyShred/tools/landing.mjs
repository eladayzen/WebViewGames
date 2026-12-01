// the dive + landing: logs speed / height above the deck / when the gear transforms, and grabs frames
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 });
const errs = []; p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 140)); });
await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr&test=skate'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
await p.addStyleTag({ content: '#title,#go{display:none !important}' });
await p.evaluate(() => { const { G, rider } = window.__game; G.hold = false; G.s = G.world.gates[0].s - 90; window.__log = []; const t0 = performance.now();
  setInterval(() => { const K = G.world.skate; if (!G.skate) return; window.__log.push({ t: Math.round(performance.now() - t0), st: G.skate.state, v: Math.round(G.v), above: +(G.pos.y - (K.top(G.s) + 1)).toFixed(1), toDeck: Math.round(K.s0 - G.s), mode: rider.mode, deploy: +rider.deploy.toFixed(2), boardT: +rider.boardT.toFixed(2), fov: +window.__game.camera.fov.toFixed(0) }); }, 60); });
let n = 0;
for (let i = 0; i < 300 && n < 6; i++) { const st = await p.evaluate(() => window.__game.G.skate && window.__game.G.skate.state); if (st === 'in' || (n > 0 && st === 'ride')) { await p.screenshot({ path: `shots/hud2/land-${n++}.png` }); } else await new Promise((r) => setTimeout(r, 40)); }
await new Promise((r) => setTimeout(r, 1500));
const log = await p.evaluate(() => window.__log); const inn = log.filter((x) => x.st === 'in');
console.log('dive samples (every 60ms):', inn.length, 'duration ms ~', inn.length ? inn[inn.length - 1].t - inn[0].t : 0);
console.log(inn.filter((_, i) => i % 3 === 0).map((x) => `${x.t - inn[0].t}ms v${x.v} above${x.above} toDeck${x.toDeck} ${x.mode} wings${x.deploy} board${x.boardT} fov${x.fov}`).join('\n'));
console.log('first ride:', JSON.stringify(log.find((x) => x.st === 'ride'))); console.log('errors:', errs.join('|') || 'none'); await b.close();
