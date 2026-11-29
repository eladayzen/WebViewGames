// The track: one endless corridor with two walls, generated ahead of the player.
//
// GEOMETRY. A centreline sampled every TRACK.DS u: position (x, y) and heading
// `a` (radians, 0 = running right, +PI/2 = running UP the screen, -PI/2 = down).
// A point on the track is (s, d): s = distance along the centreline, d = offset
// across it, positive toward the left of travel ("up" when running right).
//   floor   = side -1, wall at d = -WIDTH/2
//   ceiling = side +1, wall at d = +WIDTH/2
// When the track bends up into a shaft, the floor becomes the right-hand wall of
// the shaft and the ceiling the left-hand one -- the same two walls, so the same
// one-button flip works between floor and ceiling AND between two buildings.
//
// WALLS. Per sample and per side: SOLID, GAP (missing -- run onto it and you fall
// out of the track) or NONE (no ceiling at all: an open street under the sky,
// where a tap is a jump instead of a flip).
//
// FAIRNESS IS BUILT IN, not hoped for: hazards are placed one at a time, spaced
// by a minimum number of SECONDS at the speed they will be met, and the opposite
// wall is always solid across each hazard plus a run-up. Bends and down-shafts
// carry no hazards. tools/sim.mjs plays the generator with a bot to check it.
import { TRACK, GEN, SPEED, PLAYER, ENEMY } from './constants.js';

const ENEMY_KINDS = Object.keys(ENEMY);
const ENEMY_GAP = 120;   // u of wall each enemy in a group takes

export const SOLID = 0, GAP = 1, NONE = 2;
export const THEME = { STREET: 0, SEWER: 1, SHAFT: 2, ROOF: 3 };

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Speed at which the player will meet distance s (inverts the time ramp). */
function speedAtS(s) {
  const k = (SPEED.MAX - SPEED.START) / SPEED.RAMP_S;
  const sRamp = SPEED.START * SPEED.RAMP_S + 0.5 * k * SPEED.RAMP_S * SPEED.RAMP_S;
  if (s >= sRamp) return SPEED.MAX;
  const t = (-SPEED.START + Math.sqrt(SPEED.START * SPEED.START + 2 * k * s)) / k;
  return SPEED.START + k * t;
}
function timeAtS(s) {
  const v = speedAtS(s);
  return (v - SPEED.START) / ((SPEED.MAX - SPEED.START) / SPEED.RAMP_S);
}

export function createTrack(seed = 1) {
  const DS = TRACK.DS, HALF = TRACK.WIDTH / 2;
  let R, xs, ys, as, wall, spike, theme, enemies, pizzas, chunks;
  let cx, cy, ca, lastChunk;

  function reset(newSeed = seed) {
    seed = newSeed; R = rng(seed);
    xs = [0]; ys = [0]; as = [0];
    wall = { '-1': [SOLID], '1': [NONE] };
    spike = { '-1': [0], '1': [0] };
    theme = [THEME.STREET];
    enemies = []; pizzas = []; chunks = [];
    cx = 0; cy = 0; ca = 0; lastChunk = 'start';
    // Warm-up: open street, nothing on it.
    segment(1600, 0, THEME.STREET, false);
    chunks.push({ kind: 'start', s0: 0, s1: len() });
  }

  const len = () => (xs.length - 1) * DS;
  const rand = (lo, hi) => lo + (hi - lo) * R();

  /** Append `length` u of track turning by `turn` radians in total. */
  function segment(length, turn, th, tunnel) {
    const n = Math.max(1, Math.round(length / DS));
    const dA = turn / n;
    for (let k = 0; k < n; k++) {
      ca += dA;
      cx += Math.cos(ca) * DS; cy -= Math.sin(ca) * DS;
      xs.push(cx); ys.push(cy); as.push(ca);
      wall['-1'].push(SOLID); wall['1'].push(tunnel ? SOLID : NONE);
      spike['-1'].push(0); spike['1'].push(0);
      theme.push(th);
    }
  }
  const iOf = (s) => Math.round(s / DS);
  function mark(arr, s0, s1, v) { for (let i = iOf(s0); i <= iOf(s1); i++) arr[i] = v; }

  function gapSeconds(s) {
    const t = Math.min(1, timeAtS(s) / GEN.RAMP_S);
    return GEN.START_GAP_S + (GEN.MIN_GAP_S - GEN.START_GAP_S) * t;
  }

  /** Hazards on [s0, s1). `open`: floor only (pits/spikes/enemies, cleared by a jump). */
  function hazards(s0, s1, open, vFactor) {
    let s = s0 + speedAtS(s0) * vFactor * GEN.SAFE_RUNUP_S;
    let side = R() < 0.5 ? -1 : 1;
    while (true) {
      const v = speedAtS(s) * vFactor;
      if (!open && R() < 0.9) side = -side;           // mostly alternate: a rhythm of flips
      if (open) side = -1;
      const roll = R();
      let end;
      if (open) {
        const jumpLen = v * (2 * PLAYER.JUMP_V / PLAYER.G);
        if (roll < 0.45) {                                   // a pit
          const L = jumpLen * rand(GEN.PIT_FRAC[0], GEN.PIT_FRAC[1]);
          end = s + L;
          if (end > s1 - v * 0.5) break;
          mark(wall['-1'], s, end, GAP);
        } else {                                             // enemies to jump over (or smash from the air)
          const n = Math.min(R() < 0.3 ? 2 : 1, Math.floor(jumpLen * 0.55 / ENEMY_GAP) || 1);
          end = s + n * ENEMY_GAP;
          if (end > s1 - v * 0.5) break;
          enemyGroup(s, n, -1, ['mouser', 'foot'][Math.floor(R() * 2)]);
        }
        pizzaArc(s - 40, end + 40);
      } else {
        if (roll < 0.45) {                                   // a gap in the wall
          const L = v * rand(GEN.GAP_S[0], GEN.GAP_S[1]);
          end = s + L;
          if (end > s1 - v * GEN.SAFE_RUNUP_S) break;
          mark(wall[side], s, end, GAP);
        } else {                                             // a squad of 1-3 standing on the wall
          const n = 1 + (R() < 0.4) + (R() < 0.2);
          end = s + n * ENEMY_GAP;
          if (end > s1 - v * GEN.SAFE_RUNUP_S) break;
          enemyGroup(s, n, side, ENEMY_KINDS[Math.floor(R() * ENEMY_KINDS.length)]);
        }
        if (R() < 0.6) pizzaRow(s, end, -side);       // the safe wall carries the pizza
      }
      // a jump is in the air ~0.64 s, so open streets need more room than a flip
      s = end + v * (open ? Math.max(0.8, gapSeconds(end)) : gapSeconds(end)) * rand(1, 1.2);
    }
  }
  function enemyGroup(s0, n, side, kind) {
    for (let k = 0; k < n; k++) enemies.push({ s: s0 + ENEMY_GAP * (k + 0.5), side, kind, alive: true, t: R() * 6 });
  }
  function pizzaRow(s0, s1, side) {
    for (let s = s0; s <= s1; s += 70) pizzas.push({ s, d: side * (HALF - PLAYER.H * 0.55), taken: false });
  }
  /** Over a pit: an arc where a jump goes (open street, floor at -HALF). */
  function pizzaArc(s0, s1) {
    const n = 4;
    for (let k = 0; k <= n; k++) {
      const u = k / n;
      pizzas.push({ s: s0 + (s1 - s0) * u, d: -HALF + PLAYER.H * 0.5 + 150 * Math.sin(Math.PI * u), taken: false });
    }
  }

  function addChunk() {
    const s0 = len();
    let kind;
    const r = R();
    // Height matters: sewers only at street level (y = 0), rooftops only above it.
    // A drop always lands back on the street, so the run keeps coming home.
    const high = cy < -200;
    if (high) kind = lastChunk === 'climb' ? 'roof' : (lastChunk === 'roof' && r < 0.35 && cy > -2600) ? 'climb' : 'drop';
    else if (lastChunk === 'drop' || lastChunk === 'start') kind = r < 0.45 ? 'sewer' : r < 0.8 ? 'climb' : 'street';
    else kind = r < 0.55 ? 'climb' : r < 0.75 ? 'street' : 'sewer';
    if (kind === 'roof') kind = 'street';             // a street at the new height, themed as a rooftop
    const roof = high && kind === 'street';

    if (kind === 'street') {
      const L = rand(2000, 3200);
      segment(L, 0, roof ? THEME.ROOF : THEME.STREET, false);
      hazards(s0, len(), true, 1);
    } else if (kind === 'sewer') {
      const L = rand(2200, 3400);
      segment(L, 0, THEME.SEWER, true);
      hazards(s0, len(), false, 1);
    } else if (kind === 'climb') {
      segment(200, 0, THEME.SHAFT, true);
      segment(TRACK.ARC_R * Math.PI / 2, Math.PI / 2, THEME.SHAFT, true);
      const a = len();
      segment(rand(1800, 2800), 0, THEME.SHAFT, true);
      hazards(a, len(), false, SPEED.UP_FACTOR);
      segment(TRACK.ARC_R * Math.PI / 2, -Math.PI / 2, THEME.SHAFT, true);
      segment(200, 0, THEME.SHAFT, true);
    } else { // drop: down a shaft, pizza only
      segment(200, 0, THEME.SHAFT, true);
      segment(TRACK.ARC_R * Math.PI / 2, -Math.PI / 2, THEME.SHAFT, true);
      const a = len();
      // straight part of the drop: whatever is left to reach street level after two bends
      segment(Math.max(300, -cy - TRACK.ARC_R), 0, THEME.SHAFT, true);   // the first bend is already behind us
      for (let s = a + 150; s < len() - 150; s += 90) pizzas.push({ s, d: 0, taken: false });
      segment(TRACK.ARC_R * Math.PI / 2, Math.PI / 2, THEME.SHAFT, true);
      segment(200, 0, THEME.SHAFT, true);
      kind = 'drop';
    }
    chunks.push({ kind: roof ? 'roof' : kind, s0, s1: len() });
    lastChunk = roof ? 'roof' : kind;
  }

  function ensure(sTo) { while (len() < sTo) addChunk(); }

  /** Interpolated centreline at s. */
  function at(s) {
    const f = Math.max(0, s / DS), i = Math.min(xs.length - 2, Math.floor(f)), u = Math.min(1, f - i);
    return { x: xs[i] + (xs[i + 1] - xs[i]) * u, y: ys[i] + (ys[i + 1] - ys[i]) * u, a: as[i] + (as[i + 1] - as[i]) * u };
  }
  /** World position of (s, d). */
  function point(s, d) {
    const c = at(s);
    return { x: c.x - Math.sin(c.a) * d, y: c.y - Math.cos(c.a) * d, a: c.a };
  }
  const idx = (s) => Math.max(0, Math.min(xs.length - 1, Math.round(s / DS)));
  const wallAt = (side, s) => wall[side][idx(s)];
  const spikeAt = (side, s) => spike[side][idx(s)];
  const themeAt = (s) => theme[idx(s)];
  const chunkAt = (s) => chunks.find((c) => s >= c.s0 && s < c.s1) || chunks[chunks.length - 1];

  reset(seed);
  return {
    reset, ensure, at, point, wallAt, spikeAt, themeAt, chunkAt, len, speedAtS,
    get enemies() { return enemies; }, get pizzas() { return pizzas; },
    raw: () => ({ xs, ys, as, wall, spike, theme, DS }),
  };
}
