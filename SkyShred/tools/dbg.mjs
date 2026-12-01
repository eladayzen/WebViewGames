import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 });
await p.goto('http://127.0.0.1:8141/?mode=lr'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
await p.evaluate(() => { const { G } = window.__game; G.hold = false; const sec = G.leg.sections.filter((x) => x.kind === 'fight')[0]; G.s = sec.s0 - 5; });
for (let i = 0; i < 14; i++) { await new Promise((r) => setTimeout(r, 1000)); console.log(JSON.stringify(await p.evaluate(() => { const { G, combat } = window.__game; const sec = G.leg.sections.find((x) => G.s < x.s1); return { s: Math.round(G.s), sec: sec.kind, ph: G.phase, d: combat.drones.filter((d) => !d.static).map((d) => ({ dist: Math.round(d.dist), on: d.on, flee: +(d.fleeT || 0).toFixed(1), lat: +d.lat.toFixed(1), sw: +(d.swing||0).toFixed(0), dx: Math.round(d.sx - 457), dy: Math.round(d.sy - 211), cd: d.fireCD && +d.fireCD.toFixed(1), tele: d.tele })), cand: !!combat.candidate }; }))); }
await b.close();
