// max-angle panel against a MOCK window.GoBalance (same reply shape as the host SDK): read, step down to the refusal, measure at 45 and restore
import puppeteer from 'puppeteer-core';
const OUT = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await p.evaluateOnNewDocument(() => { let v = 12, saved = 12; const rep = () => ({ value: v, default: 12, min: 5, max: 45 });
  window.__maLog = [];
  window.GoBalance = { getMaxAngle: async () => rep(),
    setMaxAngleSession: async (d) => { window.__maLog.push('session ' + d); if (d < 5) throw new Error('below the minimum usable angle; nothing changed'); v = Math.min(45, d); return rep(); },
    setMaxAngle: async (d) => { window.__maLog.push('persist ' + d); if (d < 5) throw new Error('below the minimum usable angle; nothing changed'); v = saved = Math.min(45, d); return rep(); } }; });
await p.setViewport({ width: 915, height: 422 }); await p.goto('http://127.0.0.1:8141/'); await p.waitForFunction(() => window.__game && window.__game.G.hold, { timeout: 60000 });
await p.evaluate(() => { window.__gbSensor = { x: 0.3, y: 0 }; window.__begin(); }); await wait(1500);
await p.click('#pause-btn'); await p.click('#tune-open'); await wait(300);
const v0 = await p.$eval('#ma-v', (e) => e.textContent);
await p.click('#ma-measure'); await wait(200); const allDisabledWhileMeasuring = await p.$eval('#ma-all', (e) => e.disabled); await p.click('#ma-all').catch(() => {}); await wait(100); const vM = await p.$eval('#ma-v', (e) => e.textContent); await p.screenshot({ path: OUT + '/ma-measure.png' });
await p.click('#ma-measure'); await wait(200); const vR = await p.$eval('#ma-v', (e) => e.textContent);
for (let i = 0; i < 8; i++) { await p.click('#ma-dn'); await wait(80); }
await p.screenshot({ path: OUT + '/ma-refused.png' });
const r = await p.evaluate(() => ({ v: document.getElementById('ma-v').textContent, msg: document.getElementById('ma-msg').textContent, log: window.__maLog }));
await p.click('#ma-all'); await wait(150); const after = await p.evaluate(() => window.__maLog.slice(-1)[0]);
console.log(JSON.stringify({ v0, vM, vR, allDisabledWhileMeasuring, persistedOnlyAfter: after, ...r })); console.log('errors:', errs.join(' | ') || 'none'); await b.close();
