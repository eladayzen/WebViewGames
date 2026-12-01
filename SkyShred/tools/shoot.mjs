// do drones shoot, does the shield drop, do they flee when in the aiming zone
import puppeteer from 'puppeteer-core';
const a = Object.fromEntries(process.argv.slice(2).map((x) => x.replace(/^--/, '').split('=')));
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://127.0.0.1:8141/?mode=lr${a.auto ? '&auto=1' : ''}`); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
await p.addStyleTag({ content: '#title,#go{display:none !important}' });
await p.evaluate(() => { const { G, enemy } = window.__game; G.hold = false; const sec = G.leg.sections.filter((x) => x.kind === 'fight')[0]; G.s = sec.s0 - 5; window.__m = { inZ: 0, outZ: 0, fired: 0, hpMin: 100, fled: 0, secs: sec.s0 }; const f = enemy.fire.bind(enemy); enemy.fire = (...r) => { window.__m.fired++; return f(...r); }; setInterval(() => { const { G, combat } = window.__game; for (const d of combat.drones) if (!d.static && !d.small && d.on && d.dist > 40 && d.dist < 185) { if (d === combat.candidate) window.__m.inZ++; else window.__m.outZ++; } window.__m.hpMin = Math.min(window.__m.hpMin, G.hp); window.__m.fled = Math.max(window.__m.fled, combat.drones.filter((d) => d.fleeT > 0).length); }, 100); });
await new Promise((r) => setTimeout(r, (+a.sec || 25) * 1000));
console.log(JSON.stringify(await p.evaluate(() => { const m = window.__m, { G, combat } = window.__game; return { ...m, hp: Math.round(G.hp), s: Math.round(G.s), drones: combat.drones.length }; })), errs.join('|') || 'no errors'); await b.close();
