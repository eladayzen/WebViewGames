// Camera framing check: autopilot runs for 20 s; samples where his feet/head are on screen.
//   node tools/camtest.mjs [seg]      (0 = top of screen, 1 = bottom)
import puppeteer from 'puppeteer-core';
const seg = process.argv[2] || '';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new',
  userDataDir: process.env.PROF || '/private/tmp/camprof-rr', args: ['--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); await p.setViewport({ width: 1600, height: 720 });
await p.goto(`http://127.0.0.1:8170/?dev=1&seed=5${seg ? '&seg=' + seg : ''}`, { waitUntil: 'networkidle0' });
await p.evaluate(() => { window.__tfd.skipCountdown(); window.__tfd.setAutopilot(true); window.__tfd.setInvincible(true); });
const res = await p.evaluate(() => new Promise((ok) => {
  const out = []; const t0 = performance.now();
  const id = setInterval(() => { out.push(window.__tfd.screen()); if (performance.now() - t0 > 20000) { clearInterval(id); ok(out); } }, 33);
}));
const f = res.map((r) => r.feet), h = res.map((r) => r.head), q = (a, k) => a.slice().sort((x, y) => x - y)[Math.floor(a.length * k)];
console.log(res.length, 'samples | feet y: p50', q(f, .5).toFixed(2), 'p95', q(f, .95).toFixed(2), 'max', Math.max(...f).toFixed(2), '| head y: min', Math.min(...h).toFixed(2), 'p5', q(h, .05).toFixed(2));
await b.close();
