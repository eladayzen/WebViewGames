// control-tuner check: opens pause > TUNE CONTROLS at phone sizes with a fake board signal, changes values, screenshots, and measures the response
import puppeteer from 'puppeteer-core';
const OUT = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (const [w, h] of [[915, 422], [740, 360]]) {
  await p.setViewport({ width: w, height: h }); await p.goto('http://127.0.0.1:8141/');
  await p.evaluate(() => localStorage.clear());
  await p.goto('http://127.0.0.1:8141/'); await p.waitForFunction(() => window.__game && window.__game.G.hold, { timeout: 60000 });
  await p.evaluate(() => { let t = 0; setInterval(() => { t += 0.033; window.__gbSensor = { x: 0.45 * Math.sin(t * 1.3), y: 0.1 }; }, 33); window.__begin(); }); await wait(2500);
  await p.click('#pause-btn'); await wait(200); await p.screenshot({ path: OUT + '/pause-' + w + '.png' });
  await p.click('#tune-open'); await wait(400); await p.screenshot({ path: OUT + '/tune-' + w + '.png' });
  await p.click('#tune-rec'); await wait(10800); await p.screenshot({ path: OUT + '/tune-rec-' + w + '.png' }); await p.click('#tune-ax');
  await p.click('[data-preset="SHARP"]'); await p.click('#tune-meter'); await wait(300); await p.screenshot({ path: OUT + '/tune-sharp-' + w + '.png' });
  await p.click('#tune-close'); await p.click('#resume-btn'); await wait(1200); await p.screenshot({ path: OUT + '/meter-' + w + '.png' });
}
const r = await p.evaluate(() => { const { input } = window.__game; return { code: document.getElementById('tune-code').textContent, tune: input.tune, saved: localStorage.getItem('skyshred.tune.board'), hz: input.raw.hz }; });
console.log(JSON.stringify(r)); console.log('errors:', errs.join(' | ') || 'none'); await b.close();
