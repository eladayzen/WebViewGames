// the comic page before the run, SETTINGS (music / sfx) and PAUSE / X on every screen: lobby, comic, flight, workshop, pause menu (screenshots + button visibility)
import puppeteer from 'puppeteer-core';
const [url = 'http://127.0.0.1:8141/', OUT = '.'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// which button is really on top (clickable) at its own centre
const btns = () => p.evaluate(() => Object.fromEntries(['set-btn', 'pause-btn', 'gb-back'].map((id) => { const e = document.getElementById(id), r = e.getBoundingClientRect(); if (!r.width) return [id, 'hidden'];
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return [id, top && top.closest('#' + id) ? 'ON TOP' : 'covered by ' + (top && (top.id || top.className))]; })));
const shot = async (n) => { await p.screenshot({ path: `${OUT}/${n}.png` }); console.log(n.padEnd(12), JSON.stringify(await btns())); };
await p.goto(url); await p.waitForFunction(() => window.__game && window.__game.G.hold, { timeout: 60000 }); await wait(1200); await shot('1-lobby');
await p.click('#go'); await wait(900); await shot('2-comic');
const t0 = Date.now(); await p.waitForFunction(() => document.getElementById('comic').hidden, { timeout: 8000 }); console.log('comic auto-closed after', Date.now() - t0 + 900, 'ms; leap', await p.evaluate(() => !!window.__game.G.leap || !window.__game.G.hold));
await wait(2500); await shot('3-flight');
const au = () => p.evaluate(() => window.__game.audioProbe());
const a1 = await au(); await wait(1500); const a2 = await au(); console.log('audio', a2.state, 'music steps advanced', a2.musicStep - a1.musicStep, 'rms', a2.rms.toFixed(3));
await p.click('#set-btn'); await wait(300); await shot('3b-settings'); console.log('paused by settings', await p.evaluate(() => window.__game.G.paused));
await p.click('#set-music'); await wait(900); const a3 = await au(); await p.click('#set-sfx'); await wait(900); const a4 = await au();
console.log('music off -> rms', a3.rms.toFixed(3), a3.music, '| both off -> rms', a4.rms.toFixed(4), a4.sfx, '| saved', await p.evaluate(() => [localStorage.getItem('skyshred.music'), localStorage.getItem('skyshred.sfx')]));
await p.click('#set-music'); await p.click('#set-sfx'); await shot('3c-settings-on'); await p.click('#setpop-close'); await wait(200); console.log('resumed', !(await p.evaluate(() => window.__game.G.paused)));
await p.click('#pause-btn'); await wait(300); await shot('4-pause'); await p.click('#resume-btn');
await p.evaluate(() => { window.__game.setAuto(true); const G = window.__game.G; G.s = G.leg.L - 30; }); await p.waitForFunction(() => !document.getElementById('shop').hidden, { timeout: 30000 }); await wait(600); await shot('5-workshop');
await p.evaluate(() => window.__game.setAuto(false)); await p.click('#pause-btn'); await wait(300); await shot('6-pause-in-shop'); await p.click('#resume-btn');
console.log('errors:', errs.join(' | ') || 'none'); await b.close();
