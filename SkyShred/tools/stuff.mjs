import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
await p.addStyleTag({ content: '#title,#go{display:none !important}' });
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const gate = await p.evaluate(() => { const g = window.__game.G; g.hold = false; const gt = g.world.gates[0]; g.s = gt.s - 100; return gt.s; });
let shot = 0, maxScrap = 0, melee = 0;
for (let i = 0; i < 160; i++) { await w(250);
  const st = await p.evaluate(() => { const { G, rider } = window.__game; const K = G.world.skate; return { sk: G.skate && G.skate.state, s: Math.round(G.s), scrap: G.scrap || 0, atk: !!rider.attackOn, left: K ? K.items.filter((x) => x.kind === 'stuff' && x.alive).length : -1, deb: K ? K.debris.filter((d) => d.on).length : 0 }; });
  maxScrap = Math.max(maxScrap, st.scrap); if (st.atk) melee++;
  if (st.sk === 'ride' && st.deb > 3 && shot < 3 && i % 2 === 0) { await p.screenshot({ path: `shots/hud2/stuff-${shot++}.png` }); }
  if (st.sk === null && i > 20 && st.s > gate + 700) break;
  if (i % 20 === 0) console.log(JSON.stringify(st));
}
console.log('maxScrap', maxScrap, 'attackFrames', melee, 'shots', shot, errs.join('|') || 'no errors'); await b.close();
