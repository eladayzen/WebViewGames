import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.goto('http://127.0.0.1:8141/?noart=1'); await p.waitForFunction(() => window.__game && window.__game.G.hold, { timeout: 60000 });
await p.evaluate(() => { window.__game.setAuto(true); window.__begin(); }); await new Promise((r) => setTimeout(r, 6000));
const m = () => p.evaluate(() => +window.__game.audioProbe().rms.toFixed(4));
console.log('flight', await m());
const r = await p.evaluate(async () => { const out = []; for (let i = 0; i < 10; i++) { window.__game.rider.engine = 1; await new Promise((r) => setTimeout(r, 100)); } out.push(+window.__game.audioProbe().rms.toFixed(4)); return out; });
console.log('engine forced on', r); await b.close();
