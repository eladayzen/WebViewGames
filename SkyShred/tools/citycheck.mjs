// Clearance + content test for the New York leg: the whole lane (30 m each side, plus a wing) must be clear of every building at lane height;
// counts corners, how much of the route has rooftops below the lane, and how close the walls pass.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
for (const leg of [0, 1, 2]) {
  await p.goto(`http://127.0.0.1:8141/?auto=1&mode=lr&env=city&leg=${leg}`); await p.waitForFunction(() => window.__game && window.__game.G.phase === 'glide', { timeout: 60000 });
  console.log('leg', leg, JSON.stringify(await p.evaluate(() => {
    const { G } = window.__game, L = G.leg, c = G.world.city, t = {}; let hits = 0, minWall = 1e9, below = 0, both = 0, n = 0, worst = null;
    for (let s = 10; s < L.L; s += 4) { n++; const laneY = L.pathYAt(s) - c.gy; let under = false, nl = 1e9, nr = 1e9;
      for (let lat = -34; lat <= 34; lat += 4) { L.at(s, lat, t); for (const r of c.rects) if (t.x > r.x0 && t.x < r.x1 && t.z > r.z0 && t.z < r.z1) { if (r.pad) continue; if (r.h > laneY - 6) { hits++; worst = worst || { s, lat, h: Math.round(r.h), laneY: Math.round(laneY) }; } else under = true; } }
      for (const side of [-1, 1]) for (let lat = 34; lat <= 110; lat += 4) { L.at(s, side * lat, t); let hit = false; for (const r of c.rects) if (!r.pad && r.h > laneY && t.x > r.x0 && t.x < r.x1 && t.z > r.z0 && t.z < r.z1) { hit = true; break; } if (hit) { if (side < 0) nl = lat; else nr = lat; minWall = Math.min(minWall, lat); break; } }
      if (nl < 80 && nr < 80) both++;
      for (let lat = -90; lat <= 90; lat += 10) { L.at(s, lat, t); for (const r of c.rects) if (r.h < laneY - 8 && t.x > r.x0 && t.x < r.x1 && t.z > r.z0 && t.z < r.z1) under = true; }
      if (under) below++; }
    return { L: Math.round(L.L), laneHits: hits, worst, nearestWallM: minWall, wallsBothSidesPct: Math.round(both / n * 100), rooftopsBelowPct: Math.round(below / n * 100), corners: L.sections.filter((x) => x.kind === 'corner').length, stats: c.stats };
  })));
}
console.log('errors:', errs.join('|') || 'none'); await b.close();
