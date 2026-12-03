// the road run's car-chase sound: rides the road on autopilot and counts every chase sound that fired, plus the music level before/after the volume change
import puppeteer from 'puppeteer-core';
const [url = 'http://127.0.0.1:8141/?nocomic=1', OUT = '.'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), au = () => p.evaluate(() => window.__game.audioProbe());
await p.goto(url); await p.waitForFunction(() => window.__game && window.__game.G.hold, { timeout: 60000 }); await wait(800);
await p.evaluate(() => { localStorage.removeItem('skyshred.vol.music'); window.__game.setAuto(true); window.__begin(); }); await wait(5000);
await p.evaluate(() => { const G = window.__game.G; G.s = G.world.gates[0].s - 40; });
await p.waitForFunction(() => window.__game.G.skate && window.__game.G.skate.state === 'ride', { timeout: 30000 }); const f0 = (await au()).fired; console.log('road start hit fired:', f0['chase.start'] || 0);
const rms = []; for (let i = 0; i < 16; i++) { await wait(1000); rms.push((await au()).rms.toFixed(3)); if (i === 4) await p.screenshot({ path: OUT + '/road.png' }); }
const f1 = (await au()).fired, d = {}; for (const k of Object.keys(f1)) if (k.startsWith('chase.') || k === 'smash' || k === 'hurt') d[k] = f1[k] - (f0[k] || 0);
console.log('16 s of road ride:', JSON.stringify(d)); console.log('output rms per s:', rms.join(' '));
await p.click('#set-btn'); await wait(300); await p.screenshot({ path: OUT + '/settings.png' });
console.log('music slider default', await p.$eval('#vol-music', (e) => e.value), 'sfx', await p.$eval('#vol-sfx', (e) => e.value));
console.log('errors:', errs.join(' | ') || 'none'); await b.close();
