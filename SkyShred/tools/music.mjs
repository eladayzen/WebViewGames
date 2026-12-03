// music: which track plays on the lobby and on each leg (by the probe's track counter + the source playing), and that the switches still silence it
import puppeteer from 'puppeteer-core';
const [url = 'http://127.0.0.1:8141/?nocomic=1'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const net = []; p.on('response', (r) => { if (r.url().includes('/audio/')) net.push(r.url().split('/').pop() + ' ' + r.status()); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), au = () => p.evaluate(() => window.__game.audioProbe());
await p.goto(url); await p.waitForFunction(() => window.__game && window.__game.G.hold, { timeout: 60000 }); await wait(2500); await au(); await wait(500);      // the probe's meter starts listening on its first call
console.log('lobby  ', JSON.stringify(await au(), ['state', 'rms', 'musicStep']));
await p.evaluate(() => { window.__game.setAuto(true); window.__begin(); }); await wait(4000);
console.log('leg 1  ', JSON.stringify(await au(), ['state', 'rms', 'musicStep']));
await p.evaluate(() => { window.__game.startLeg(1); window.__game.G.autoJump = 0.1; }); await wait(4000);
console.log('leg 2  ', JSON.stringify(await au(), ['state', 'rms', 'musicStep']));
console.log('fetched:', net.join(', '), '| errors:', errs.join(' | ') || 'none'); await b.close();
