// The settings panel: opens from the gear, pauses play, each switch drives its own audio bus and
// is remembered after a reload, closing resumes. Saves a screenshot of the open panel.
//   node tools/settings-check.mjs [port] [out.png]
import puppeteer from 'puppeteer-core';
const [port = '8155', out = 'settings.png'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const url = `http://127.0.0.1:${port}/index.html?auto=1&level=1`;
const play = () => p.waitForFunction(() => window.__game && window.__game.G.state === 'play' && window.__game.G.time > 1, { timeout: 60000 });
const st = () => p.evaluate(() => { const g = window.__game, a = g.audio, r = (id) => document.getElementById(id).getBoundingClientRect();
  return { paused: !!g.G.paused, open: !document.getElementById('settings-overlay').classList.contains('hidden'), musicOn: a.musicOn, sfxOn: a.sfxOn,
    musicBus: a.musicBus?.gain.value, sfxBus: a.sfx?.gain.value, gearLeftOfPause: r('settings-btn').right <= r('pause-btn').left,
    engine: a.engO ? a.engO.map((o) => +o.frequency.value.toFixed(1)) : null, engGain: a.eng ? +a.eng.gain.value.toFixed(3) : null }; });
await p.goto(url); await play();
await p.evaluate(() => window.__game.audio.start());
await new Promise((r) => setTimeout(r, 1500));
console.log('playing ', JSON.stringify(await st()));
await p.click('#settings-btn'); console.log('opened  ', JSON.stringify(await st()));
await p.click('#set-music'); console.log('music off', JSON.stringify(await st()));
await p.screenshot({ path: out });
await p.click('#set-sfx'); await p.click('#set-music'); console.log('sfx off, music on', JSON.stringify(await st()));
await p.click('#settings-close'); console.log('closed  ', JSON.stringify(await st()));
await p.reload(); await play(); await p.evaluate(() => window.__game.audio.start());
console.log('reloaded', JSON.stringify(await st()));
await p.evaluate(() => { window.__game.audio.setSfx(true); });
console.log(errs.length ? 'ERRORS ' + errs[0] : 'no page errors');
await b.close();
