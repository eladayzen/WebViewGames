// One screenshot of a level N seconds into play, autopilot on, wagon unbreakable.
//   node tools/level-shot.mjs <port> <level> <out.jpg> [secs=8] [extra query, e.g. &env=5]
import puppeteer from 'puppeteer-core';
const [port = '8155', L = '5', out = 'level.jpg', secs = '8', q = ''] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 590 });
await p.goto(`http://127.0.0.1:${port}/index.html?auto=1&level=${L}${q}`);
await p.waitForFunction(() => window.__game && window.__game.G.state === 'play', { timeout: 60000 });
await p.evaluate(() => { window.__game.G.god = true; document.querySelector('.lil-gui')?.remove(); });
await new Promise((r) => setTimeout(r, +secs * 1000));
await p.screenshot({ path: out, type: 'jpeg', quality: 88 });
await b.close();
