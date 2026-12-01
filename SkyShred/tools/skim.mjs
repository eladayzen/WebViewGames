import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr&leg=1'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
await p.addStyleTag({ content: '#title,#go{display:none !important}' });
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const info = await p.evaluate(() => { const g = window.__game.G; g.hold = false; const sec = g.leg.sections.find((x) => x.kind === 'skim'); g.s = sec.s0 - 20; return { s0: Math.round(sec.s0), s1: Math.round(sec.s1) }; });
console.log(JSON.stringify(info)); let n = 0, kills = 0;
for (let i = 0; i < 60; i++) { await w(300); const st = await p.evaluate(() => { const { G, combat } = window.__game; return { s: Math.round(G.s), h: +G.h.toFixed(1), smalls: combat.drones.filter((d) => d.small && d.alive).length, kills: combat.kills }; }); kills = st.kills; if (i % 6 === 3 && n < 2) await p.screenshot({ path: `shots/hud2/skim-${n++}.png` }); if (st.s > info.s1 + 10) break; }
console.log('kills', kills, errs.join('|') || 'no errors'); await b.close();
