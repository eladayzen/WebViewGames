import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.goto('http://127.0.0.1:8141/?auto=1&mode=lr&leg=0'); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
console.log(JSON.stringify(await p.evaluate(() => { const { G } = window.__game, L = G.leg, t = {}, out = {}; const best = (x, z) => { let bd = 1e9; for (let s = -80; s < L.L + 100; s += 6) { L.at(s, 0, t); bd = Math.min(bd, Math.hypot(t.x - x, t.z - z)); } return bd; };
  for (const st of L.structs) { const g = st.group; if (!g) continue; const k = st.kind === 'ship' ? 'raid/skim ship' : g.userData.rotors ? 'scenery SHIP (' + st.kind + ' slot)' : g.userData.props ? 'zeppelin (' + st.kind + ' slot)' : st.kind + ' (island)'; const d = best(g.position.x, g.position.z); (out[k] = out[k] || []).push(Math.round(d)); }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { n: v.length, minDist: Math.min(...v), median: v.sort((a, c) => a - c)[v.length >> 1] }])); })));
await b.close();
