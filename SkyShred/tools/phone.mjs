// phone-without-board check: title and pause screenshots at two phone sizes, and how the BOARD / PHONE sensor settings respond to a hand tremor
import puppeteer from 'puppeteer-core';
const OUT = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
for (const [w, h] of [[915, 422], [740, 360]]) {
  await p.setViewport({ width: w, height: h }); await p.goto('http://127.0.0.1:8141/'); await p.waitForFunction(() => window.__game && window.__game.G.hold, { timeout: 60000 });
  await new Promise((r) => setTimeout(r, 800)); await p.screenshot({ path: OUT + '/title-' + w + '.png' });
  await p.evaluate(() => { window.__begin(); }); await new Promise((r) => setTimeout(r, 2500));
  await p.click('#pause-btn'); await new Promise((r) => setTimeout(r, 300)); await p.click('[data-sensor="phone"]'); await p.screenshot({ path: OUT + '/pause-' + w + '.png' }); await p.click('#resume-btn');
}
// response: steady hand tremor (+-0.25 at 9 Hz) on top of a slow intended lean of 0.6, through each setting
const r = await p.evaluate(async () => { const { input } = window.__game; const res = {};
  for (const mode of ['board', 'phone']) { input.setSensor(mode); input.sx = 0; const xs = []; for (let i = 0; i < 180; i++) { const t = i / 60; window.__gbSensor = { x: 0.6 * Math.min(1, t / 0.5) + 0.25 * Math.sin(t * 2 * Math.PI * 9), y: -1 }; xs.push(input.read(1 / 60)); }
    const tail = xs.slice(90), m = tail.reduce((a, b) => a + b) / tail.length, sd = Math.sqrt(tail.reduce((a, b) => a + (b - m) ** 2, 0) / tail.length); const t90 = xs.findIndex((v) => v >= 0.9 * m);
    input.sx = 0; let full = 0; for (let i = 0; i < 60; i++) { window.__gbSensor = { x: 1, y: -1 }; full = input.read(1 / 60); }
    res[mode] = { fullTilt: +full.toFixed(3), mean: +m.toFixed(3), jitterSD: +sd.toFixed(3), reach90pct_ms: Math.round(t90 / 60 * 1000) }; }
  window.__gbSensor = undefined; input.setSensor('board'); return res; });
console.log(JSON.stringify(r)); console.log('errors:', errs.join(' | ') || 'none'); await b.close();
