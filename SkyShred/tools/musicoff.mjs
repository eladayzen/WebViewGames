// MUSIC OFF must stay off through pause/unpause, the settings gear and a fresh touch (the audio-unlock path).  Sound FX off so the meter hears music only.
import puppeteer from 'puppeteer-core';
const [url = 'http://127.0.0.1:8141/?nocomic=1'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const lvl = () => p.evaluate(async () => { const a = window.__game.audioProbe; let m = 0; for (let i = 0; i < 12; i++) { await new Promise((r) => setTimeout(r, 40)); m = Math.max(m, a().rms); } return +m.toFixed(4); });
await p.goto(url); await p.waitForFunction(() => window.__game && window.__game.G.hold, { timeout: 60000 });
await p.evaluate(() => { localStorage.setItem('skyshred.sfx', 'off'); localStorage.setItem('skyshred.music', 'off'); }); await p.reload(); await p.waitForFunction(() => window.__game && window.__game.G.hold, { timeout: 60000 });
await p.evaluate(() => { window.__game.audioProbe(); window.__game.setAuto(true); window.__begin(); }); await wait(4000);
const r = { saved_off_playing: await lvl() };
await p.click('#pause-btn'); await wait(300); r.paused = await lvl(); await p.click('#resume-btn'); await wait(500); r.unpaused = await lvl();
await p.mouse.click(450, 300); await wait(500); r.after_touch = await lvl();
await p.click('#set-btn'); await wait(200); await p.click('#setpop-close'); await wait(500); r.after_settings = await lvl();
await p.click('#set-btn'); await wait(200); await p.click('#set-music'); await p.click('#setpop-close'); await wait(1500); r.switched_on = await lvl();
await p.click('#set-btn'); await wait(200); await p.click('#set-music'); await p.click('#setpop-close'); await wait(800); r.switched_off_again = await lvl();
await p.click('#pause-btn'); await wait(300); await p.click('#resume-btn'); await wait(500); r.unpaused_again = await lvl();
await p.evaluate(() => { localStorage.removeItem('skyshred.sfx'); localStorage.removeItem('skyshred.music'); });
console.log(JSON.stringify(r)); console.log('errors:', errs.join(' | ') || 'none'); await b.close();
