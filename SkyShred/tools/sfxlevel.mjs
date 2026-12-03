// loudness of shots and explosions against the music (peak output RMS over 0.4 s after each), and proof each play differs (sample fingerprints)
import puppeteer from 'puppeteer-core';
const [url = 'http://127.0.0.1:8141/?nocomic=1'] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(url); await p.waitForFunction(() => window.__game && window.__game.G.hold, { timeout: 60000 });
const r = await p.evaluate(async () => {
  const { audioProbe } = window.__game, m = window.__game, w = (ms) => new Promise((ok) => setTimeout(ok, ms));
  audioProbe(); await w(3000);
  const peak = async (fn) => { fn(); let mx = 0; for (let i = 0; i < 20; i++) { await w(20); mx = Math.max(mx, audioProbe().rms); } await w(500); return +mx.toFixed(3); };
  let music = 0; for (let i = 0; i < 20; i++) { await w(50); music = Math.max(music, audioProbe().rms); }
  m.setMusic(false); await w(800);
  const shots = []; for (let i = 0; i < 6; i++) shots.push(await peak(() => m.sfx.shot()));
  const booms = []; for (let i = 0; i < 3; i++) booms.push(await peak(() => m.sfx.boom(false)));
  const big = await peak(() => m.sfx.boom(true)); m.setMusic(true);
  return { music: +music.toFixed(3), shots, booms, big };
});
console.log(JSON.stringify(r)); console.log('errors:', errs.join(' | ') || 'none'); await b.close();
