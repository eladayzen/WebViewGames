// PAUSE stops the music where it is; RESUME carries on from the same spot.  Sound FX off so the meter hears the music alone.
import puppeteer from 'puppeteer-core';
const [url = 'http://127.0.0.1:8141/?nocomic=1'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const lvl = () => p.evaluate(async () => { const a = window.__game.audioProbe; let m = 0; for (let i = 0; i < 10; i++) { await new Promise((r) => setTimeout(r, 40)); m = Math.max(m, a().rms); } const q = a(); return { rms: +m.toFixed(3), pos: q.musicPos, paused: q.musicPaused }; });
await p.goto(url); await p.waitForFunction(() => window.__game && window.__game.G.hold, { timeout: 60000 });
await p.evaluate(() => { localStorage.setItem('skyshred.sfx', 'off'); }); await p.reload(); await p.waitForFunction(() => window.__game && window.__game.G.hold, { timeout: 60000 });
await p.evaluate(() => { window.__game.audioProbe(); window.__game.setAuto(true); window.__begin(); }); await wait(5000);
console.log('playing     ', JSON.stringify(await lvl()));
await p.click('#pause-btn'); await wait(300); const a = await lvl(); console.log('paused      ', JSON.stringify(a));
await wait(3000); const c = await lvl(); console.log('paused +3 s ', JSON.stringify(c));
await p.click('#resume-btn'); await wait(400); const d = await lvl(); console.log('resumed     ', JSON.stringify(d), '-> carried on from', a.pos, 's');
await p.click('#set-btn'); await wait(300); console.log('settings    ', JSON.stringify(await lvl())); await p.click('#setpop-close'); await wait(400); console.log('settings done', JSON.stringify(await lvl()));
await p.evaluate(() => localStorage.removeItem('skyshred.sfx'));
console.log('errors:', errs.join(' | ') || 'none'); await b.close();
