// tour of the New York leg: node tools/city.mjs  -> shots/hud2/c2-*.png + a contact sheet
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 });
const errs = []; p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 200)); }); p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr&env=city'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
await p.addStyleTag({ content: '#title,#go{display:none !important}' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(900); await p.screenshot({ path: 'shots/hud2/c2-00-roof.png' });
const secs = await p.evaluate(() => window.__game.G.leg.sections.map((s) => [s.kind, Math.round(s.s0), Math.round(s.s1), !!s.low]));
console.log(JSON.stringify(secs));
const stops = process.argv[2] ? JSON.parse(process.argv[2]) : [['dive', 60], ['avenue', 330], ['corner1', 700], ['fight', 1050], ['low', 1800], ['descend', 2330], ['road', 2700], ['road2', 2950], ['boost', 3210], ['after', 3500]];
let n = 1; for (const [name, s] of stops) { await p.evaluate((s) => { const g = window.__game.G; g.hold = false; window.__game.rider.setMode(g.skate ? 'skate' : 'glide'); g.s = s; }, s); await wait(name.startsWith('road') ? 2600 : 1500); await p.screenshot({ path: `shots/hud2/c2-${String(n++).padStart(2, '0')}-${name}.png` }); }
console.log('errors:', [...new Set(errs)].join(' | ') || 'none'); await b.close();
