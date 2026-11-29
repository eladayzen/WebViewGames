// Headless fairness + pace check: a bot with a fixed reaction window plays N seeds.
// usage: node tools/sim.mjs [seeds=20] [seconds=300]
// Prints lost lives (should be 0: every hazard is beatable with that reaction)
// and actions per second (the pace).
import { createTrack } from '../src/game/track.js';
import { createRunner, botWantsTap } from '../src/game/runner.js';
const [N = 20, SECS = 300] = process.argv.slice(2).map(Number);
const tot = { falls: 0, hits: 0, flips: 0, jumps: 0, kos: 0, pizzas: 0, dist: 0 };
const byKind = {};
for (let seed = 1; seed <= N; seed++) {
  const track = createTrack(seed);
  let jumps = 0;
  const r = createRunner(track, { onAct: (k) => { if (k === 'jump') jumps++; } });
  track.reset(seed);
  const dt = 1 / 60, fails = [];
  for (let t = 0; t < SECS; t += dt) {
    const before = r.p.falls + r.p.hits;
    r.frame(dt, botWantsTap(r, track), true);
    if (r.p.falls + r.p.hits > before) {
      const k = track.chunkAt(r.p.s).kind; byKind[k] = (byKind[k] || 0) + 1;
      fails.push(`${k}@${Math.round(r.p.s)}`);
    }
  }
  for (const k of ['falls', 'hits', 'flips', 'kos', 'pizzas', 'dist']) tot[k] += r.p[k];
  tot.jumps += jumps;
  if (fails.length) console.log('seed', seed, 'fails:', fails.slice(0, 6).join(' '));
}
const secs = N * SECS;
console.log(`${N} seeds x ${SECS}s  lives lost: ${tot.falls} falls + ${tot.hits} hits  ` +
  `flips/s ${(tot.flips / secs).toFixed(2)}  jumps/s ${(tot.jumps / secs).toFixed(2)}  ` +
  `avg speed ${Math.round(tot.dist / secs)} u/s  pizza/min ${(tot.pizzas / secs * 60).toFixed(0)}  fails by chunk ${JSON.stringify(byKind)}`);
