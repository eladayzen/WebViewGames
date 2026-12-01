import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
await p.addStyleTag({ content: '#title,#go{display:none !important}' });
const w = (ms) => new Promise((r) => setTimeout(r, ms));
await p.evaluate(() => { const g = window.__game.G; g.hold = false; g.s = g.world.gates[0].s - 100; });
for (let i = 0; i < 200; i++) { await w(200); const st = await p.evaluate(() => { const { G } = window.__game; return { sk: G.skate && G.skate.state, bt: +window.__game.rider.boardT.toFixed(2) }; }); if (st.sk === 'out') break; }
let n = 0;
for (let i = 0; i < 12; i++) { await p.screenshot({ path: `shots/hud2/retract-${String(n++).padStart(2, '0')}.png` }); await w(90); }
console.log(errs.join('|') || 'no errors'); await b.close();
