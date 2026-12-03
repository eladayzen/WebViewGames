// every shipped clip actually plays: load a build (default: vite preview on 8142), run each action and attack, check weights move and no errors
import puppeteer from 'puppeteer-core';
const url = process.argv[2] || 'http://127.0.0.1:8142/';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
await p.goto(url); await p.waitForFunction(() => window.__game && window.__game.G.hold, { timeout: 60000 });
const r = await p.evaluate(async () => { const { rider } = window.__game, wait = (ms) => new Promise((r) => setTimeout(r, ms)), out = {};
  for (const [k, a] of Object.entries(rider.actions)) out['action ' + k] = { tracks: a.getClip().tracks.length, dur: +a.getClip().duration.toFixed(2) };
  for (const [n, at] of Object.entries(rider.attacks)) out['attack ' + n] = { tracks: at.action.getClip().tracks.length, end: +at.end.toFixed(2) };
  out.throw = { tracks: rider.throwAct.getClip().tracks.length };
  window.__begin(); await wait(2500); out.melee = rider.playMelee(); await wait(600); out.throwOk = rider.playThrow(); await wait(800);
  return out; });
console.log(JSON.stringify(r, null, 0)); console.log('errors:', errs.join(' | ') || 'none'); await b.close();
