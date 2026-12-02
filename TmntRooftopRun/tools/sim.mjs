// Headless fairness + pace check: the bot plays N seeds for S seconds each.
//   node tools/sim.mjs [seeds=20] [secs=240] [high]
// PERFECT bot (default): must lose 0 lives -- proves every level is possible.
// CLUMSY bot (CLUMSY=1): presses like a kid on the balance board -- aims a bit
// before each edge, lands its press early or late (SIGMA s, capped at 2 sigma),
// sometimes misses a press outright (MISS), and sometimes panic-presses when it
// is dropping below the next roof. It plays with real lives (5, hearts give one
// back) until it is out; how long it survives is the DIFFICULTY number.
//   CLUMSY=1 node tools/sim.mjs 40 600
import { createWorld } from '../src/game/world.js';
import { createRunner, botWantsTap } from '../src/game/runner.js';
import { RUN } from '../src/game/constants.js';

const N = +(process.argv[2] || 20), S = +(process.argv[3] || 240), HIGH = process.argv[4] === 'high', dt = 1 / 60;
const CLUMSY = !!process.env.CLUMSY, SIGMA = +(process.env.SIGMA || 0.12), MISS = +(process.env.MISS || 0.04), LEAD = +(process.env.LEAD || 0.25);
function rng(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

let hearts = 0, lost = 0, rolls = 0, jumps = 0, kos = 0, pizzas = 0, dist = 0, falls = 0, hits = 0, T = 0;
const survive = [], cause = {}, why = {};
for (let seed = 1; seed <= N; seed++) {
  const world = createWorld(seed); if (process.env.SEG) world.forced = process.env.SEG;
  world.solidPads = !!process.env.SOLID;
  let lives = RUN.LIVES, run, lastJump = -9;
  const segAt = (x) => { const s = world.segs.find((q) => x >= q.x0 - 8 && x <= q.x1 + 4); return s ? s.kind : '?'; };
  run = createRunner(world, {
    onBonk() { globalThis.__bonks = (globalThis.__bonks || 0) + 1; },
    onDamage(kind) { lives--; const k = kind + ':' + segAt(run.p.x) + (kind === 'hit' ? (run.p.grounded ? '/running' : run.p.vy > 0 ? '/rising' : '/landing') : ''); cause[k] = (cause[k] || 0) + 1; },
    onHeart() { if (lives < RUN.LIVES) lives++; },
    onJump() { lastJump = run.p.t; },
    onFall(r, p) { if (process.env.WHY) { const how = p.wall ? 'wall' : (p.t - lastJump > p.airT + 0.05 ? 'walkedOff' : 'missed'); const k = how + ':' + segAt(p.x); why[k] = (why[k] || 0) + 1; } },
  });
  const rnd = rng(seed * 7919), gauss = () => { let s = 0; for (let i = 0; i < 6; i++) s += rnd(); return (s - 3) / 0.707; };
  let pressAt = -1, blockUntil = 0, panicT = 0, panicked = false, t = 0;
  for (; t < S; t += dt) {
    let tap = null;
    if (!CLUMSY) tap = botWantsTap(run, world, HIGH);
    else {
      const p = run.p;
      if (pressAt < 0 && t >= blockUntil && botWantsTap(run, world, HIGH, { edgeLead: LEAD, early: 2 * SIGMA })) {
        if (rnd() < MISS) blockUntil = t + 0.35;                       // the lean did not register: nothing happens, try again a beat later
        else pressAt = t + 2 * SIGMA + Math.max(-2, Math.min(2, gauss())) * SIGMA;
      }
      if (pressAt >= 0 && t >= pressAt) { tap = 'jump'; pressAt = -1; blockUntil = t + 0.2; }
      // panic: dropping below the roof ahead with nothing underneath -> press again (if he reacts in time)
      if (p.grounded) { panicT = 0; panicked = false; }
      else {
        const nr = world.nextRoof(p.x);
        const sinking = p.vy < 0 && nr && p.y < nr.y + 0.3 && !world.surfaceBelow(p.x, p.y + 0.02);
        panicT = sinking ? panicT + dt : 0;
        if (panicT > 0.25 && !panicked) { panicked = true; if (rnd() < 0.6 && t >= blockUntil) tap = 'jump'; }
      }
    }
    run.frame(dt, tap, true, false);
    if (CLUMSY && lives <= 0) break;
  }
  const p = run.p;
  survive.push(t); T += t;
  lost += p.falls + p.hits; falls += p.falls; hits += p.hits;
  jumps += p.jumps; hearts += p.hearts; rolls += p.rolls; kos += p.kos; pizzas += p.pizzas; dist += p.dist;
  if (!CLUMSY && p.falls + p.hits) console.log(`seed ${seed}: falls ${p.falls} hits ${p.hits}`);
}
if (CLUMSY) {
  survive.sort((a, b) => a - b);
  const q = (f) => survive[Math.min(N - 1, Math.floor(N * f))].toFixed(0);
  console.log(`CLUMSY bot (sigma ${SIGMA}s, miss ${MISS}), ${N} seeds, cap ${S}s: survives median ${q(0.5)}s (worst quarter ${q(0.25)}s, best quarter ${q(0.75)}s) | ` +
    `lives lost/min ${(lost / T * 60).toFixed(2)} (falls ${(falls / T * 60).toFixed(2)}, hits ${(hits / T * 60).toFixed(2)}) | hearts/min ${(hearts / T * 60).toFixed(2)}`);
  if (process.env.WHY) console.log('falls how: ' + Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, n]) => `${k} ${n}`).join(', '));
  console.log('lost where: ' + Object.entries(cause).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => `${k} ${n}`).join(', '));
} else {
  if (lost) console.log('lost where: ' + Object.entries(cause).map(([k, n]) => `${k} ${n}`).join(', '));
  console.log(`${N} seeds x ${S}s: lives lost ${lost} (falls ${falls}, hits ${hits}) | jumps/s ${(jumps / T).toFixed(2)} | hearts/min ${(hearts / T * 60).toFixed(2)} | rolls/min ${(rolls / T * 60).toFixed(1)} | ` +
    `KOs/min ${(kos / T * 60).toFixed(1)} | pizza/min ${(pizzas / T * 60).toFixed(1)} | avg speed ${(dist / T).toFixed(1)} m/s`);
}
