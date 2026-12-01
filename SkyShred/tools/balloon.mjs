import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 });
const errs = []; p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 140)); }); p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
await p.addStyleTag({ content: '#title,#go{display:none !important}' });
const info = await p.evaluate(() => { const { G } = window.__game, w = G.world, L = G.leg, v = []; for (const bl of w.balloons || []) { let best = 0, bd = 1e9; const t = {}; for (let s = 0; s < L.L; s += 8) { L.at(s, 0, t); const d = Math.hypot(t.x - bl.g.position.x, t.z - bl.g.position.z); if (d < bd) { bd = d; best = s; } } v.push({ s: best, d: Math.round(bd) }); } return { n: (w.balloons || []).length, structs: L.structs.filter((x) => x.kind === 'island').length, v: v.slice(0, 12) }; });
console.log(JSON.stringify(info));
const pick = info.v.sort((a, b) => a.d - b.d).slice(0, 3); await p.evaluate(() => { window.__near = true; });
let n = 0; for (const x of pick) { await p.evaluate((s) => { const g = window.__game.G; g.hold = false; g.s = Math.max(5, s - (window.__near ? 40 : 110)); }, x.s); await new Promise((r) => setTimeout(r, 2600)); await p.screenshot({ path: `shots/hud2/balloon-${n++}.png` }); }
console.log('errors:', errs.join('|') || 'none', 'shots', n); await b.close();
