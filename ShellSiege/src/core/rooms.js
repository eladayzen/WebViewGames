// A ROOM IS A FIXED AMOUNT OF TROUBLE, AND YOU ARE DONE WHEN IT IS GONE.
//
// The prototype was a clock: how long can you last. That plays the same at
// minute five as at minute zero and gets dull, which is the reason for this
// file. A room has a BUDGET -- a number -- and the room spends it on enemies
// up front, so the room is over when all of them are dead, not when a timer
// says so. Clearing something is a different feeling from outlasting it, and
// it is the unit everything else (the roll, the map, banking a level) hangs
// off.
//
// THE BUDGET IS IN COST, NOT BODIES. A fort golem is four slayers' worth of
// trouble, so a room of ten is ten slayers or two golems and a few small
// ones, and either is roughly the same length of room. `costOf` is the one
// place that number lives.
//
//   budget = base x (1 + perLevel) ^ (level - 1) x (1 + perRoom x room)
//
// That is the whole difficulty curve: later rooms and later levels are bigger,
// and nothing else needs a tuning table. Harder levels also make each enemy a
// little tougher (`levelMul`), so the answer to "I am stronger now" is not
// only "there are more of them".
//
// THEY ARRIVE IN BATCHES, NOT ALL AT ONCE. Archero drops the whole room in at
// once; here the arena is a big plaza, and ten enemies appearing at the same
// instant is a wall, not a threat. Batches keep the horde feel: the next one
// comes when the last is nearly dead, or after a gap, so a player cannot stall
// by refusing to engage.
import { BREEDS, LEVELS, poolFor, costOf, roomsIn } from './breeds.js';
import { makeFoe, spawnPoint, applyLevel, levelMul } from './foes.js';

// Level scaling moved to core/foes.js (a summoned Slayer must be scaled too);
// re-exported so everything that asked rooms.js for it still can.
export { levelMul };
import { lookFor } from './looks.js';

/**
 * EXACT COMPOSITIONS (Elad, 25 Nov: "you will know how many enemies of every kind you want in a specific room"). When a room has an
 * entry here its enemies are EXACTLY these, instead of a budget spent on the level's pool:
 *
 *   COMPOSE[level][roomIndex] = { slayer: 8, evilgod: 2 }      // roomIndex is 0-based; the last room still gets its boss added
 *
 * They are still brought in as waves (ROOM.batches), never all at once. Empty by default: the budget system decides.
 */
export const COMPOSE = {};

// ?mix=slayer:14,evilgod:4 -- every room is EXACTLY this (the boss of a last room still added). For test rooms and the showcase preset
// (vite.config.js), where a random draw can hand you six Fort Golems.
const MIX = (() => {
  const q = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('mix');
  if (!q) return null;
  const out = {};
  for (const part of q.split(',')) { const [k, n] = part.split(':'); if (BREEDS[k] && Number(n) > 0) out[k] = Math.round(Number(n)); }
  return Object.keys(out).length ? out : null;
})();

export const ROOM = {
  baseBudget: 7,             // was 10 (2 Dec, "shorter rooms"): the sim puts a room at ~27 s, from ~41 s
  perRoom: 0.20,
  perLevel: 0.22,
  // THE FIRST ROOMS WERE OVER TOO FAST (Elad, 25 Nov): a one-off multiplier on the budget of the opening rooms, per level
  // (the entry is the room index; kept so budgets still RISE room to room and level to level). Later rooms and levels are untouched.
  // 2 Dec, company playtest ("slow and not interesting" at the start; "more intense but shorter"): the opening boost and the slow arrival
  // are both off. They were: early { 1: [1.25, 1.25, 1.2, 1.15, 1.1], 2: [1.15, 1.12, 1.08, 1.04, 1] }, earlyStagger { 1: 2.6, 2: 1.6 }.
  // 3 Dec, Elad: "room one will be like super fast, like really easy". Level 1 room 1 is a short warm-up (7 x 0.55 = 4 Slayers).
  early: { 1: [0.55] },
  // ...and they ARRIVE more slowly (x the stagger between bodies), so a room lasts longer without being denser.
  earlyStagger: { 1: 1.2 },
  // THE CHARGERS WERE TOO MUCH, TOO EARLY (Elad, 1 Dec: "those big runners flying at me, I can hardly dodge them"). In the first `rooms`
  // rooms of a run (counted across levels) a room holds at most `cap(g)` of the breed, the level boss counted, and never two in the same wave.
  // The slots it frees are paid back in Slayers of the same cost, so the room is no emptier, only less of one kind of danger.
  charger: { breed: 'mechgolem', rooms: 12, cap: (g) => (g < 6 ? 1 : 2) },
  // THE THROWER IN NEARLY EVERY ROOM (3 Dec, Elad: "that mechanic really changes stuff"). Wherever a room's pool has it, the room holds at
  // least `min` (Slayers are swapped for them, same cost, so the room is no bigger), at most `cap(g)` in the first `rooms` rooms of a run
  // (an orb every two seconds from each of five is a different game from two), and they are spread across the waves.
  thrower: { breed: 'evilgod', min: 2, rooms: 5, cap: (g) => (g < 5 ? 3 : Infinity) },
  // MORE, SMALLER, SOONER WAVES (Elad: walk in circles and the whole room trails you in one group).
  // A wave arrives while the last is still alive, and from AHEAD of where you are heading.
  batches: 3,                // was 4: fewer, bigger waves
  aheadSpawn: true,          // later waves appear in front of the player's heading
  // Before the first one, so the player has a moment to see an empty room.
  firstDelayS: 0.4,
  // A foe that arrives is SUMMONED: for this long it is materialising (the teleport effect), harmless and untouchable.
  summonS: 0.75,
  // Between bodies in one batch: they stream in rather than pop in together.
  staggerS: 0.22,
  // The next batch comes when the living are down to this share of the last.
  refillAt: 0.7,             // was 0.55: the next wave comes sooner
  // ...or when this long has passed, whichever is first.
  maxGapS: 3.5,              // was 5
};

/** How much trouble room `roomIdx` (0-based) of `level` (1-based) holds. */
export function roomBudget(level, roomIdx) {
  // ?budget=80 forces every room to that size, for stress-testing a build.
  const forced = typeof location !== 'undefined' ? Number(new URLSearchParams(location.search).get('budget')) : 0;
  if (forced > 0) return forced;
  const boost = (ROOM.early[level] || [])[roomIdx] ?? 1;
  return Math.round(
    ROOM.baseBudget * Math.pow(1 + ROOM.perLevel, level - 1) * (1 + ROOM.perRoom * roomIdx) * boost);
}

/**
 * Spend a budget on a list of breeds.
 *
 * CHEAP ONES ARE COMMON: the draw is weighted by 1/cost, so a room is mostly
 * small enemies with the occasional big one, which is how a crowd looks. Picked
 * only from what is AFFORDABLE, so the budget is never overshot and the loop
 * always ends -- when nothing in the pool fits, the room is full.
 */
export function spendBudget(budget, pool, rng = Math.random) {
  const out = [];
  let left = budget;
  for (;;) {
    const fits = pool.filter((k) => costOf(k) <= left);
    if (!fits.length) break;
    const weights = fits.map((k) => 1 / costOf(k));
    let r = rng() * weights.reduce((a, b) => a + b, 0);
    let pick = fits[fits.length - 1];
    for (let i = 0; i < fits.length; i++) { r -= weights[i]; if (r <= 0) { pick = fits[i]; break; } }
    out.push(pick);
    left -= costOf(pick);
  }
  return out;
}

/** Rooms before this one, across all levels: the room's place in the whole run (0-based). */
export const runRoomIndex = (level, roomIdx) => {
  let g = roomIdx;
  for (let l = 0; l < level - 1; l++) g += roomsIn(l);
  return g;
};

/**
 * At least `min` of `breed` in `bodies`, without changing what the room costs: a Slayer is swapped for one (same cost), and where there is
 * no Slayer left the cheapest other body is traded for as many of `breed` as it cost. A room too small to hold them keeps what it has.
 */
export function ensureBreed(bodies, breed, min, swapFrom = 'slayer') {
  const out = bodies.slice();
  let have = out.filter((k) => k === breed).length;
  while (have < min) {
    let i = out.indexOf(swapFrom);
    if (i < 0) {
      i = -1;
      for (let j = 0; j < out.length; j++) if (out[j] !== breed && (i < 0 || costOf(out[j]) < costOf(out[i]))) i = j;
    }
    if (i < 0) break;
    const n = Math.max(1, Math.round(costOf(out[i]) / costOf(breed)));
    out.splice(i, 1, ...Array(n).fill(breed));
    have += n;
  }
  return out;
}

/**
 * Keep the heavy charger rare early on. `bodies` is the budget's list; returns it with at most `max` of `breed` (the rest become Slayers,
 * as many as the cost they free). Pure, so a test can say exactly what is left.
 */
export function capBreed(bodies, breed, max, swapFor = 'slayer') {
  const out = [];
  let kept = 0;
  const per = Math.max(1, Math.round(costOf(breed) / costOf(swapFor)));
  for (const k of bodies) {
    if (k !== breed) { out.push(k); continue; }
    if (kept < max) { kept++; out.push(k); } else for (let i = 0; i < per; i++) out.push(swapFor);
  }
  return out;
}

/** Never two of `breed` in one wave: an extra moves to the next wave that has none (or stays when every wave has one). */
export function spreadBreed(batches, breed) {
  for (let i = 0; i < batches.length; i++) {
    while (batches[i].filter((k) => k === breed).length > 1) {
      const at = batches[i].lastIndexOf(breed);
      const to = batches.findIndex((b, j) => j !== i && !b.includes(breed));
      if (to < 0) break;
      batches[i].splice(at, 1); batches[to].push(breed);
    }
  }
  return batches;
}

/** Split a list into at most `n` roughly equal, non-empty batches. */
function split(list, n) {
  const k = Math.max(1, Math.min(n, list.length));
  const out = Array.from({ length: k }, () => []);
  list.forEach((b, i) => out[i % k].push(b));
  return out.filter((b) => b.length);
}

/**
 * Lay a room out. Everything random is decided HERE, with the injected rng,
 * so the same seed always builds the same room and a test can say exactly who
 * will turn up.
 *
 * The LAST room of a level is guaranteed its boss stand-in, held back to the
 * final batch: a level should end on the biggest thing in it, not on a lucky
 * draw of small ones.
 */
export function createRoom(level, roomIdx, rooms, rng = Math.random) {
  const levelIdx = level - 1;
  const def = LEVELS[levelIdx % LEVELS.length];
  const isLast = roomIdx >= rooms - 1;
  const budget = roomBudget(level, roomIdx);
  const pool = poolFor(levelIdx, roomIdx);

  let spend = budget;
  const boss = isLast && BREEDS[def.boss] ? def.boss : null;
  if (boss) spend = Math.max(0, budget - costOf(boss));

  const fixed = MIX || (COMPOSE[level] && COMPOSE[level][roomIdx]);
  const bodies = fixed
    ? Object.entries(fixed).flatMap(([k, n]) => Array(Math.max(0, n | 0)).fill(k)).filter((k) => BREEDS[k])
    : spendBudget(spend, pool, rng);
  // the early rooms: few chargers, and not together
  const C = ROOM.charger;
  const g = runRoomIndex(level, roomIdx);
  const early = !fixed && C && g < C.rooms;
  let capped = early ? capBreed(bodies, C.breed, Math.max(0, C.cap(g) - (boss === C.breed ? 1 : 0))) : bodies;
  const T = ROOM.thrower;
  const throwers = !fixed && T && pool.includes(T.breed);
  if (throwers) {
    capped = ensureBreed(capped, T.breed, T.min);
    if (g < T.rooms) capped = capBreed(capped, T.breed, T.cap(g));
  }
  const batches = split(capped, ROOM.batches);
  if (early) spreadBreed(batches, C.breed);
  if (throwers) spreadBreed(batches, T.breed);
  if (boss) {
    if (batches.length) batches[batches.length - 1].push(boss);
    else batches.push([boss]);
  }

  return {
    level, index: roomIdx, rooms, isLast, budget, boss,
    // WHAT THE ROOM LOOKS LIKE AND HOW IT PLAYS: a theme and a layout. Decided
    // here, from where you are in the campaign, so the same room is always the
    // same place. See core/looks.js.
    look: lookFor(level, roomIdx),
    batches, batchIdx: 0,
    pending: [], lastBatchSize: 0,
    spawnT: 0, sinceBatchS: 0, t: 0,
    total: batches.reduce((n, b) => n + b.length, 0),
  };
}

const alive = (w) => w.foes.reduce((n, f) => n + (f.alive ? 1 : 0), 0);

/** Everything the room still owes the player: living, queued and not yet arrived. */
export function enemiesLeft(w, room) {
  const unarrived = room.batches.slice(room.batchIdx).reduce((n, b) => n + b.length, 0);
  return alive(w) + room.pending.length + unarrived;
}

/** Cleared means EVERYTHING has arrived AND everything that arrived is dead. */
export function roomCleared(w, room) {
  return room.t >= ROOM.firstDelayS
    && room.batchIdx >= room.batches.length
    && room.pending.length === 0
    && alive(w) === 0;
}

function bring(w, room, key, rng) {
  // Every wave after the first appears in a cone AHEAD of the player's travel, so a trailing pack is
  // met from the front instead of being topped up from behind.
  const p = spawnPoint(w.player.x, w.player.y, rng, w.obstacles, ROOM.aheadSpawn && room.batchIdx > 1 ? w.player.facing : null);
  const f = makeFoe(p.x, p.y, w.timeS, key);
  applyLevel(f, room.level);
  f.summonT = f.summonDur = ROOM.summonS;
  w.foes.push(f);
  w.targets.push(f);   // the SAME object -- see core/foes.js
  return f;
}

/** Advance the room by a frame: drip in the current batch, and decide when the next one is due. */
export function updateRoom(w, room, dt, rng = Math.random) {
  room.t += dt;
  if (room.t < ROOM.firstDelayS) return;

  if (room.pending.length) {
    room.spawnT -= dt;
    if (room.spawnT <= 0) {
      bring(w, room, room.pending.shift(), rng);
      room.spawnT = ROOM.staggerS * (room.level <= 2 && room.index <= 2 ? (ROOM.earlyStagger[room.level] || 1) : 1);
    }
    return;
  }

  if (room.batchIdx >= room.batches.length) return;
  room.sinceBatchS += dt;
  const nearlyDone = alive(w) <= Math.ceil(room.lastBatchSize * ROOM.refillAt);
  if (room.batchIdx === 0 || nearlyDone || room.sinceBatchS >= ROOM.maxGapS) {
    room.pending = [...room.batches[room.batchIdx]];
    room.lastBatchSize = room.pending.length;
    room.batchIdx += 1;
    room.sinceBatchS = 0;
    room.spawnT = 0;
  }
}
