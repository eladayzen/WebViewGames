// Sound check without speakers (Chrome is muted, the audio graph still runs). Reports which clips
// decoded, which music track plays on a level and where it loops, and the music gain in play and
// on the end screen.
//   node tools/audio-check.mjs [port] [level]
import puppeteer from 'puppeteer-core';
const [port = '8155', L = '1'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 412, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const bad = []; p.on('response', (r) => { if (r.url().includes('/audio/') && r.status() >= 400) bad.push(r.url()); });
await p.goto(`http://127.0.0.1:${port}/index.html?auto=1&level=${L}`);
await p.waitForFunction(() => window.__game && window.__game.G.state === 'play', { timeout: 60000 });
await p.evaluate(() => window.__game.audio.start());
await p.waitForFunction(() => window.__game.audio.musicSrc, { timeout: 20000 });
const snap = () => p.evaluate(() => { const a = window.__game.audio; return { ctx: a.ctx.state, clips: Object.keys(a.buf).map((k) => k + ':' + a.buf[k].duration.toFixed(2)), track: a.track, dur: +a.musicSrc.buffer.duration.toFixed(2), loopEnd: +a.musicSrc.loopEnd.toFixed(2), musicGain: +a.musicGain.gain.value.toFixed(3) }; });
console.log('play', JSON.stringify(await snap()));
await p.evaluate(() => { const g = window.__game; g.audio.crunch(1); g.audio.boom(); g.audio.pickup(); g.audio.raph(); g.audio.win(); g.G.hp = 0; });
await p.waitForFunction(() => window.__game.G.state === 'over', { timeout: 30000 }).catch(() => {});
await new Promise((r) => setTimeout(r, 1500));
console.log('over', JSON.stringify(await snap()), 'state', await p.evaluate(() => window.__game.G.state), bad.length ? 'MISSING ' + bad : '', errs.length ? 'ERRORS ' + errs[0] : 'no page errors');
await b.close();
