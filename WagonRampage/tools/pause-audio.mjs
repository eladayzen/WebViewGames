// Pause must stop the music and every sound, resume must bring them back; also through the
// settings panel, where flipping a switch must not restart the audio while paused.
//   node tools/pause-audio.mjs [port]
import puppeteer from 'puppeteer-core';
const [port = '8155'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.setViewport({ width: 915, height: 412, deviceScaleFactor: 2 });
await p.goto(`http://127.0.0.1:${port}/index.html?auto=1&level=1`);
await p.waitForFunction(() => window.__game && window.__game.G.state === 'play' && window.__game.G.time > 1, { timeout: 60000 });
await p.evaluate(() => window.__game.audio.start());
await p.waitForFunction(() => window.__game.audio.musicSrc, { timeout: 20000 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const st = async (label) => {
  await wait(400);
  const a = await p.evaluate(() => { const c = window.__game.audio.ctx; return { state: c.state, t: c.currentTime }; });
  await wait(600);
  const t2 = await p.evaluate(() => window.__game.audio.ctx.currentTime);
  console.log(label.padEnd(34), a.state.padEnd(10), 'clock moving:', t2 - a.t > 0.3);
};
await st('playing');
await p.click('#pause-btn'); await st('pause button');
await p.click('#resume-button'); await st('resume button');
await p.keyboard.press('KeyP'); await st('P key pause');
await p.keyboard.press('KeyP'); await st('P key resume');
await p.click('#settings-btn'); await st('settings open');
await p.click('#set-music'); await st('music switched off while paused');
await p.click('#set-music'); await st('music switched on while paused');
await p.click('#settings-close'); await st('settings closed');
await b.close();
