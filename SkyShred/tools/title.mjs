import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
for (const [w, h] of [[915, 422], [740, 360]]) { const p = await b.newPage(); await p.setViewport({ width: w, height: h }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('http://127.0.0.1:8141/'); await new Promise((r) => setTimeout(r, 3500)); await p.screenshot({ path: `shots/hud2/title-${w}.png` }); console.log(w, errs.join('|') || 'no errors'); await p.close(); }
await b.close();
