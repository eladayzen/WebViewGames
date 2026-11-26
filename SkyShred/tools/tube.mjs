// Autopilot through leg 1 while measuring the clearance between the glider and the ground (must never get near 0), with screenshots.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const out = 'shots/tube'; fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,720'] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
const logs = []; page.on('console', (m) => logs.push(m.text())); page.on('pageerror', (e) => logs.push('ERR ' + e.message));
await page.goto('http://127.0.0.1:8141/?auto=1', { waitUntil: 'load' });
await page.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 90000 });
await page.evaluate(() => { window.__minClear = 1e9; window.__minAt = 0; setInterval(() => { const { G } = window.__game; if (G.phase !== 'glide' || !G.leg) return; const c = G.pos.y - G.leg.groundAt(G.pos.x, G.pos.z); if (c < window.__minClear) { window.__minClear = c; window.__minAt = G.s; } }, 40); });
const stat = () => page.evaluate(() => { const { G } = window.__game; return { s: Math.round(G.s), leg: G.legIdx, lat: +G.lat.toFixed(1), y: +G.pos.y.toFixed(1), clr: +(G.pos.y - G.leg.groundAt(G.pos.x, G.pos.z)).toFixed(1), minClear: +window.__minClear.toFixed(1), at: Math.round(window.__minAt) }; });
const shots = [['dive', 120], ['rings', 380], ['drop', 560], ['fight', 800], ['drop2', 1130], ['base', 1500], ['end', 1900]];
let k = 0; const t0 = Date.now();
while (k < shots.length && Date.now() - t0 < 200000) { const st = await stat(); if (st.s >= shots[k][1]) { await page.screenshot({ path: `${out}/${k + 1}-${shots[k][0]}.jpg`, type: 'jpeg', quality: 78 }); console.log(shots[k][0], JSON.stringify(st)); k++; } else await new Promise((r) => setTimeout(r, 150)); }
// then hold right into the wall for a rail shot
await page.evaluate(() => window.__game.setAuto(false)); await page.keyboard.down('ArrowRight'); await new Promise((r) => setTimeout(r, 2500));
await page.screenshot({ path: `${out}/9-wall.jpg`, type: 'jpeg', quality: 78 }); console.log('wall', JSON.stringify(await stat())); await page.keyboard.up('ArrowRight');
console.log(logs.filter((l) => !/PropertyBinding|vite|GPU stall|ReadPixels/.test(l)).join('\n') || '(clean)');
await browser.close();
