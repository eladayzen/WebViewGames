// a full unassisted run of the New York leg on autopilot: frame rate per section, errors, the road run's numbers, and that the next leg starts
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 });
const errs = []; p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 200)); }); p.on('pageerror', (e) => errs.push(e.message));
const t0 = Date.now(); await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
console.log('load to playable s:', ((Date.now() - t0) / 1000).toFixed(1));
await p.addStyleTag({ content: '#title,#go{display:none !important}' });
await p.evaluate(() => { const { G, renderer } = window.__game; G.hold = false; window.__game.rider.setMode('glide'); window.__r = 0; const o = renderer.render.bind(renderer); renderer.render = (...a) => { window.__r++; return o(...a); };
  window.__sec = {}; window.__crash = 0; window.__shop = 0; setInterval(() => { if (!document.getElementById('shop').hidden) window.__shop++; }, 200); window.__maxE = 0; let last = 0, lastT = performance.now(), lastE = 0;
  setInterval(() => { const g = window.__game.G; if (!g.leg) return; const k = g.legIdx + ':' + g.leg.sectionAt(g.s).kind, now = performance.now(), fps = (window.__r - last) / 2 / ((now - lastT) / 1000); last = window.__r; lastT = now; const e = window.__sec[k] || (window.__sec[k] = { min: 999, n: 0 }); e.min = Math.min(e.min, Math.round(fps)); e.n++; const en = g.energy || 0; if (en < lastE - 5) window.__crash++; lastE = en; window.__maxE = Math.max(window.__maxE, en); }, 500); });
const start = Date.now(); let done = null;
while (Date.now() - start < 130000) { await new Promise((r) => setTimeout(r, 1500)); const st = await p.evaluate(() => ({ leg: window.__game.G.legIdx, s: Math.round(window.__game.G.s), ph: window.__game.G.phase })); if (st.leg >= 1 && st.s > 400) { done = st; break; } }
const out = await p.evaluate(() => ({ sec: window.__sec, crashes: window.__crash, shopTicks: window.__shop, up: window.__game.G.up, steer: window.__game.G.steer, maxEnergy: Math.round(window.__maxE), info: { calls: window.__game.renderer.info.render.calls, tris: window.__game.renderer.info.render.triangles, geos: window.__game.renderer.info.memory.geometries } }));
console.log('leg 1 took s:', ((Date.now() - start) / 1000).toFixed(0), 'reached next leg:', JSON.stringify(done));
console.log('min fps by section (the post pass renders twice per frame, counted once):', JSON.stringify(Object.fromEntries(Object.entries(out.sec).map(([k, v]) => [k, v.min]))));
console.log('workshop shown for ~s:', (out.shopTicks * 0.2).toFixed(1), 'upgrades:', JSON.stringify(out.up)); console.log('road run: crashes', out.crashes, 'max energy', out.maxEnergy, '| last frame:', JSON.stringify(out.info));
console.log('errors:', [...new Set(errs)].join(' | ') || 'none'); await b.close();
