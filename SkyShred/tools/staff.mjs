import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422, deviceScaleFactor: 3 });
const errs = []; p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 140)); });
await p.goto('http://127.0.0.1:8141/?mode=lr&test=skate'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
await p.addStyleTag({ content: '#title,#go,#hud,#corner-btns{display:none !important}' });
await p.evaluate(() => { const { G } = window.__game; G.hold = false; G.s = G.world.gates[0].s - 90; });
for (let i = 0; i < 300; i++) { const st = await p.evaluate(() => { const g = window.__game.G; return g.skate && g.skate.state; }); if (st === 'ride') break; await new Promise((r) => setTimeout(r, 30)); }
await new Promise((r) => setTimeout(r, 700));
const pos = await p.evaluate(() => { const { rider, camera } = window.__game; const v = rider.root.position.clone(); v.y += 1; v.project(camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }; });
for (let n = 0; n < 3; n++) { await p.screenshot({ path: `shots/hud2/staff-${n}.png`, clip: { x: pos.x - 70, y: pos.y - 70, width: 140, height: 120 } }); await new Promise((r) => setTimeout(r, 350)); }
console.log(JSON.stringify(pos), errs.join('|') || 'no errors'); await b.close();
