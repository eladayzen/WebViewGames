// The X button, end to end: in play it pauses and asks; RESUME carries on; EXIT opens the level
// list with locked and unlocked levels; picking a level starts it; the X on the level list calls
// GoBalance's native Back. Also: a win unlocks the next level and survives a reload.
//   node tools/exit-flow.mjs [port] [outdir]
import puppeteer from 'puppeteer-core';
const [port = '8155', out = '.'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.evaluateOnNewDocument(() => { window.__nav = []; window.Unity = { call: (m) => window.__nav.push(m) }; });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const vis = (id) => p.evaluate((id) => !document.getElementById(id).classList.contains('hidden'), id);
const st = async (label) => console.log(label.padEnd(30), JSON.stringify(await p.evaluate(() => { const g = window.__game; return {
  state: g.G.state, paused: !!g.G.paused, level: g.LV.n, exit: !document.getElementById('exit-overlay').classList.contains('hidden'),
  lobby: !document.getElementById('lobby').classList.contains('hidden'), story: !document.getElementById('story').classList.contains('hidden'),
  cards: [...document.querySelectorAll('.lv')].map((c) => c.classList.contains('locked') ? 'L' : 'o').join(''), audio: g.audio.ctx ? g.audio.ctx.state : '-', nav: window.__nav }; })));
const url = `http://127.0.0.1:${port}/index.html`;
await p.goto(url + '?auto=1&level=1');
await p.waitForFunction(() => window.__game && window.__game.G.state === 'play' && window.__game.G.time > 1, { timeout: 60000 });
await p.evaluate(() => { localStorage.removeItem('wr_progress'); window.__game.audio.start(); });
await st('playing');
await p.click('#gb-back'); await wait(300); await st('X in play'); await p.screenshot({ path: `${out}/exit-confirm.png` });
await p.click('#exit-resume'); await wait(300); await st('RESUME');
await p.click('#gb-back'); await wait(200); await p.click('#exit-go'); await wait(400); await st('EXIT -> level list'); await p.screenshot({ path: `${out}/lobby-fresh.png` });
await p.click('.lv.locked').catch(() => {}); await wait(200); await st('tap a locked level');
await p.click('#gb-back'); await wait(200); await st('X on the level list');
// win level 1 for real (autopilot), then look at the list again
await p.goto(url + '?auto=1&level=1');
await p.waitForFunction(() => window.__game && window.__game.G.state === 'over' && window.__game.G.won, { timeout: 120000 });
await wait(2500);
await p.click('#gb-back'); await wait(400); await st('X on the end screen'); await p.screenshot({ path: `${out}/lobby-after-win.png` });
await p.goto(url); await p.waitForFunction(() => window.__game && window.__game.G.state !== 'loading', { timeout: 60000 }); await wait(800);
await st('reload, no parameters');
await p.click('.lv[data-n="2"]'); await wait(1200); await st('picked level 2');
await p.click('#gb-back'); await wait(400); await st('X on the story screen');
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await b.close();
