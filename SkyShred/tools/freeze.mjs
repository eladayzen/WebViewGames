// does the picture keep updating while he approaches the deck? counts renders + console errors during the skate entry
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 140)); });
await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
await p.addStyleTag({ content: '#title,#go{display:none !important}' });
await p.evaluate(() => { const { G, renderer } = window.__game; G.hold = false; G.s = G.world.gates[0].s - 100; window.__r = 0; const o = renderer.render.bind(renderer); renderer.render = (...a) => { window.__r++; return o(...a); }; });
let last = 0, worst = 0, inFrames = [];
for (let i = 0; i < 70; i++) { await new Promise((r) => setTimeout(r, 250)); const s = await p.evaluate(() => ({ r: window.__r, st: window.__game.G.skate && window.__game.G.skate.state })); if (s.st === 'in') { inFrames.push(s.r - last); } last = s.r; if (s.st === 'ride') break; }
console.log('renders per 250 ms while approaching the deck:', JSON.stringify(inFrames), 'min', Math.min(...inFrames)); console.log('console errors:', [...new Set(errs)].join(' | ') || 'none'); await b.close();
