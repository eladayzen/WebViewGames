// every screen a player sees, from a given build URL: title, flight HUD, road run, pause, tuner, workshop, results
import puppeteer from 'puppeteer-core';
const [url = 'http://127.0.0.1:8142/', OUT] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
await p.goto(url); await p.waitForFunction(() => window.__game && window.__game.G.hold, { timeout: 60000 }); await wait(1200); await shot('1-title');
await p.evaluate(() => { window.__game.setAuto(true); window.__begin(); }); await wait(1500); await shot('2-leap'); await wait(6000); await shot('3-flight');
await p.evaluate(() => { const G = window.__game.G; G.s = G.world.skate.s0 + 40; }); await wait(4000); await shot('4-road');
await p.click('#pause-btn'); await wait(300); await shot('5-pause'); await p.click('#resume-btn');
await p.evaluate(() => { const G = window.__game.G; G.s = G.leg.L - 30; }); await wait(9000); await shot('6-after-leg');
await wait(5000); await shot('7-later');
console.log('errors:', errs.join(' | ') || 'none'); await b.close();
