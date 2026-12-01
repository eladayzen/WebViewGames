import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 });
await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
await p.addStyleTag({ content: '#title,#go{display:none !important}' });
const w = (ms) => new Promise((r) => setTimeout(r, ms));
for (const [n, s] of [['ring', 140], ['fight', 700], ['raid', 1500]]) { await p.evaluate((s) => { const g = window.__game.G; g.hold = false; g.s = s; }, s); await w(4500); await p.screenshot({ path: `shots/hud2/easy-${n}.png` }); console.log(n, JSON.stringify(await p.evaluate(() => { const { G, combat } = window.__game; const sec = G.leg.sections.find((x) => G.s < x.s1); return { s: Math.round(G.s), sec: sec.kind, drones: combat.drones.length }; }))); }
await b.close();
