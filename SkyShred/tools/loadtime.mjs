// load timeline: navigation -> DOMContentLoaded -> game object -> title ready, plus what was fetched (url, bytes, ms)
import puppeteer from 'puppeteer-core';
const url = process.argv[2] || 'http://127.0.0.1:8141/';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const t0 = Date.now(); await p.goto(url, { waitUntil: 'domcontentloaded' }); const tDom = Date.now() - t0;
await p.waitForFunction(() => window.__game, { timeout: 120000, polling: 50 }); const tGame = Date.now() - t0;
await p.waitForFunction(() => window.__game.G.hold, { timeout: 120000, polling: 50 }); const tHold = Date.now() - t0;
const res = await p.evaluate(() => performance.getEntriesByType('resource').filter((r) => r.duration > 50 || r.transferSize > 100000).map((r) => [r.name.replace(location.origin, ''), r.transferSize, Math.round(r.startTime), Math.round(r.duration)]));
const marks = await p.evaluate(() => window.__loadMarks || null);
console.log(JSON.stringify({ tDom, tGame, tHold, marks })); for (const r of res) console.log(' ', JSON.stringify(r));
console.log('errors:', errs.join(' | ') || 'none'); await b.close();
