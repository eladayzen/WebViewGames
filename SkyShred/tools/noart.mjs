// the no-art look (what every build shows): title over the live city, portrait + comm emblem, transformation panels
import puppeteer from 'puppeteer-core';
const [url = 'http://127.0.0.1:8141/?noart=1', OUT] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const errs = [];
for (const [w, h] of [[915, 422], [740, 360]]) {
  const p = await b.newPage(); await p.setViewport({ width: w, height: h }); p.on('pageerror', (e) => errs.push(e.message));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await p.goto(url); await p.waitForFunction(() => window.__game && window.__game.G.hold, { timeout: 60000 }); await wait(1500); await p.screenshot({ path: `${OUT}/title-${w}.png` });
  await p.evaluate(() => { window.__game.setAuto(true); window.__begin(); }); await wait(7000); await p.screenshot({ path: `${OUT}/hud-${w}.png` });
  await p.evaluate(() => { document.getElementById('xform').classList.add('on'); }); await wait(1400); await p.screenshot({ path: `${OUT}/xform-${w}.png` });
  await p.close();
}
console.log('errors:', errs.join(' | ') || 'none'); await b.close();
