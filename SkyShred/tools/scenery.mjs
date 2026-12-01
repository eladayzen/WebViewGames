import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422, deviceScaleFactor: 1 });
const errs = []; p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 140)); }); p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr&leg=1'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
await p.addStyleTag({ content: '#title,#go,#hud,#corner-btns{display:none !important}' });
const info = await p.evaluate(() => { const { G } = window.__game, L = G.leg, w = G.world, t = {}; const near = (st) => { let best = 0, bd = 1e9; for (let s = 0; s < L.L; s += 8) { L.at(s, 0, t); const d = Math.hypot(t.x - st.x, t.z - st.z); if (d < bd) { bd = d; best = s; } } return { s: best, d: Math.round(bd), kind: st.kind, r: Math.round(st.r) }; };
  const arr = L.structs.filter((x) => ['island', 'pod', 'dome'].includes(x.kind)).map(near); return { counts: { island: arr.filter((x) => x.kind === 'island').length, pod: arr.filter((x) => x.kind === 'pod').length, dome: arr.filter((x) => x.kind === 'dome').length }, arr }; });
console.log(JSON.stringify(info.counts));
let n = 0; for (let sp = 150; sp < 3000 && n < 6; sp += 480) { await p.evaluate((s) => { const g = window.__game.G; g.hold = false; g.s = s; }, sp); await new Promise((r) => setTimeout(r, 2200)); await p.screenshot({ path: `shots/hud2/tour-${n++}.png` }); }
console.log('errors:', errs.join('|') || 'none'); await b.close();
