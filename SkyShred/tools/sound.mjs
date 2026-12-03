// sound check: the game plays (auto-pilot) through flight, combat and the road run; sample the output level and count the one-shots
import puppeteer from 'puppeteer-core';
const [url = 'http://127.0.0.1:8141/?noart=1', OUT] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 422 }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await p.goto(url); await p.waitForFunction(() => window.__game && window.__game.G.hold, { timeout: 60000 });
await p.mouse.click(600, 200);
const lv = async (tag) => console.log(tag.padEnd(12), JSON.stringify(await p.evaluate(() => { const r = window.__game.audioProbe(); return { state: r.state, rms: +(r.rms || 0).toFixed(4), v: Math.round(window.__game.G.v || 0), eng: +(window.__game.rider.engine || 0).toFixed(2) }; })));
await lv('title');
await p.evaluate(() => { window.__game.setAuto(true); window.__begin(); }); await wait(1200); await lv('leap'); await wait(8000); await lv('flight');
await p.evaluate(() => { const G = window.__game.G; G.s = G.world.skate.s0 + 40; }); await wait(5000); await lv('road');
await p.evaluate(() => { const G = window.__game.G; G.s = G.world.skate.kick - 20; }); await wait(1500); await lv('ignition');
await p.click('#pause-btn'); await wait(800); await lv('paused'); await p.click('#set-sound'); await wait(500); await lv('sound off'); await p.click('#set-sound'); await p.screenshot({ path: OUT + '/pause-sound.png' }); await p.click('#resume-btn');
await wait(15000); await lv('later');
console.log('fired', JSON.stringify(await p.evaluate(() => window.__game.audioProbe().fired)));
console.log('errors:', errs.join(' | ') || 'none'); await b.close();
