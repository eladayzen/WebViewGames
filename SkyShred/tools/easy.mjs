// difficulty check: the autopilot plays leg 0 (mode from --mode=lr|pitch) and we measure what a player would face.
// usage: node tools/easy.mjs --mode=lr [--leg=0] [--max=150]
import puppeteer from 'puppeteer-core';
const a = Object.fromEntries(process.argv.slice(2).map((x) => x.replace(/^--/, '').split('=')));
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://127.0.0.1:8141/?auto=1&mode=${a.mode || 'lr'}&leg=${a.leg || 0}`);
await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
await p.addStyleTag({ content: '#title,#go{display:none !important}' });
await p.evaluate(() => { window.__game.G.hold = false; const m = (window.__m = { seen: new Set(), maxGot: 0, maxTot: 0, maxRed: 0, maxDrones: 0, lockMs: 0, samples: 0, shootable: new Map(), kills0: window.__game.combat.kills, esc0: window.__game.combat.escaped });
  setInterval(() => { const { G, combat } = window.__game; if (G.phase !== 'glide') return; m.samples++; if (G.world) { m.maxTot = Math.max(m.maxTot, G.world.rings.length); m.maxGot = Math.max(m.maxGot, G.world.rings.filter((r) => r.got).length); } for (const d of combat.drones) m.seen.add(d);
    const red = [...document.querySelectorAll('#brackets > div')].filter((d) => d.style.display === 'block').length; m.maxRed = Math.max(m.maxRed, red);
    const live = combat.drones.filter((d) => d.alive && d.on && d.dist > 10 && d.dist < 210); m.maxDrones = Math.max(m.maxDrones, live.length);
    for (const d of live) m.shootable.set(d, (m.shootable.get(d) || 0) + 0.2);
    if (combat.candidate) m.lockMs += 200; }, 200); });
const t0 = Date.now(); let last = -1, stuck = 0;
while (Date.now() - t0 < (+a.max || 150) * 1000) {
  await new Promise((r) => setTimeout(r, 2000));
  const st = await p.evaluate(() => { const { G, combat } = window.__game; return { ph: G.phase, s: Math.round(G.s), leg: G.legIdx, rings: G.rings, tot: G.world ? G.world.rings.length : 0, kills: combat.kills, hp: Math.round(G.hp), L: G.leg ? Math.round(G.leg.L) : 0 }; });
  if (st.ph !== 'glide' || st.leg !== +(a.leg || 0)) { console.log('left glide/leg', JSON.stringify(st)); break; }
  if (st.s === last) { if (++stuck > 5) break; } else stuck = 0; last = st.s;
}
const r = await p.evaluate(() => { const { G, combat } = window.__game, m = window.__m; const t = [...m.shootable.values()].sort((x, y) => x - y);
  return { mode: G.mode, s: Math.round(G.s), L: Math.round(G.leg.L), rings: `${m.maxGot}/${m.maxTot}`, droneKills: [...m.seen].filter((d) => !d.alive && d.hp <= 0).length, dronesSeen: m.seen.size, hp: Math.round(G.hp), maxRedBrackets: m.maxRed, maxLiveDrones: m.maxDrones, shootableSecondsPerDrone: t.map((x) => +x.toFixed(1)) }; });
console.log(JSON.stringify(r)); console.log(errs.join('|') || 'no errors'); await b.close();
