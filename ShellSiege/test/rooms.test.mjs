// ROOMS. A room is a budget spent on enemies and is over when they are dead.
// The tests are about that being true -- the budget never overspent, the room
// never "cleared" while someone is still on the way, and the next batch
// arriving when it should rather than all at once.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/core/world.js';
import { BREEDS, costOf } from '../src/core/breeds.js';
import {
  ROOM, roomBudget, levelMul, spendBudget, createRoom, updateRoom, roomCleared, enemiesLeft,
} from '../src/core/rooms.js';

function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const ALL = Object.keys(BREEDS);
const costSum = (list) => list.reduce((n, k) => n + costOf(k), 0);

/** Step a room. `kill` removes whoever is alive each frame, like a perfect player. */
function run(w, room, seconds, { kill = false, dt = 1 / 30, rng = seeded(9) } = {}) {
  for (let t = 0; t < seconds; t += dt) {
    w.timeS += dt;
    updateRoom(w, room, dt, rng);
    if (kill) for (const f of w.foes) f.alive = false;
  }
}

test('ROOMS GET BIGGER AS YOU GO, within a level and across levels', () => {
  assert.equal(roomBudget(1, 0), Math.round(ROOM.baseBudget * ((ROOM.early[1] || [])[0] ?? 1)));    // the opening room carries any early boost
  for (let r = 1; r < 5; r++) assert.ok(roomBudget(1, r) > roomBudget(1, r - 1), `room ${r + 1}`);
  for (let l = 2; l < 6; l++) assert.ok(roomBudget(l, 0) > roomBudget(l - 1, 0), `level ${l}`);
});

test('LEVEL ONE IS EXACTLY AS TOUGH AS THE BREED SAYS, and later levels are tougher', () => {
  assert.deepEqual(levelMul(1), { hp: 1, dmg: 1 });
  assert.ok(levelMul(2).hp > 1 && levelMul(2).dmg > 1);
  assert.ok(levelMul(5).hp > levelMul(2).hp);
});

test('A BUDGET IS NEVER OVERSPENT, and ends only when nothing more fits', () => {
  const rng = seeded(4);
  for (let budget = 1; budget <= 60; budget++) {
    const bodies = spendBudget(budget, ALL, rng);
    const spent = costSum(bodies);
    assert.ok(spent <= budget, `budget ${budget} spent ${spent}`);
    const cheapest = Math.min(...ALL.map(costOf));
    assert.ok(budget - spent < cheapest, `budget ${budget} stopped with ${budget - spent} left`);
  }
});

test('SPENDING ONLY EVER USES THE POOL, and is repeatable from a seed', () => {
  const pool = ['slayer', 'evilgod'];
  const a = spendBudget(20, pool, seeded(8));
  const b = spendBudget(20, pool, seeded(8));
  assert.deepEqual(a, b);
  for (const k of a) assert.ok(pool.includes(k));
});

test('CHEAP ENEMIES ARE COMMON AND BIG ONES ARE RARE, which is what a crowd looks like', () => {
  const rng = seeded(31);
  const n = {};
  for (let i = 0; i < 400; i++) for (const k of spendBudget(30, ALL, rng)) n[k] = (n[k] || 0) + 1;
  const cheap = ALL.filter((k) => costOf(k) === 1).reduce((a, k) => a + (n[k] || 0), 0);
  assert.ok(cheap > (n.fortgolem || 0) * 2, `cheap ${cheap} vs fort golems ${n.fortgolem}`);
});

test('A ROOM IS A FEW NON-EMPTY BATCHES, and never costs more than its budget', () => {
  for (let level = 1; level <= 3; level++) {
    for (let r = 0; r < 5; r++) {
      const room = createRoom(level, r, 5, seeded(level * 10 + r));
      assert.ok(room.batches.length >= 1 && room.batches.length <= ROOM.batches);
      for (const b of room.batches) assert.ok(b.length > 0);
      assert.ok(costSum(room.batches.flat()) <= room.budget, `level ${level} room ${r + 1}`);
      assert.equal(room.total, room.batches.flat().length);
    }
  }
});

import { LEVELS } from '../src/core/breeds.js';

test('THE LAST ROOM ENDS ON ITS BOSS, held to the final batch', () => {
  const room = createRoom(1, 4, 5, seeded(2));
  assert.ok(room.isLast);
  const boss = LEVELS[0].boss;      // each level names its own boss stand-in (core/breeds.js)
  assert.equal(room.boss, boss);
  assert.ok(room.batches.at(-1).includes(boss));
  assert.equal(room.batches.flat().filter((k) => k === boss).length >= 1, true);
  const first = createRoom(1, 0, 5, seeded(2));
  assert.equal(first.boss, null, 'a boss in room one is not a build-up');
});

test('NOBODY ARRIVES BEFORE THE FIRST DELAY, and an empty room is not a cleared one', () => {
  const w = createWorld();
  const room = createRoom(1, 0, 5, seeded(1));
  run(w, room, ROOM.firstDelayS * 0.5);
  assert.equal(w.foes.length, 0);
  assert.equal(roomCleared(w, room), false, 'cleared before anyone had come');
});

test('THEY STREAM IN, rather than all appearing on one frame', () => {
  const w = createWorld();
  const room = createRoom(1, 2, 5, seeded(7));
  run(w, room, ROOM.firstDelayS + ROOM.staggerS * 0.5);
  assert.equal(w.foes.length, 1, 'the first batch arrived as a wall');
});

test('A NEW FOE LANDS IN TARGETS AS THE SAME OBJECT, so the gun can see it untold', () => {
  const w = createWorld();
  const room = createRoom(1, 0, 5, seeded(3));
  run(w, room, 3);
  assert.ok(w.foes.length > 0);
  for (const f of w.foes) assert.ok(w.targets.includes(f), 'in foes but not in targets');
});

test('THE NEXT BATCH WAITS for the last to be nearly dead, so you cannot be buried', () => {
  const w = createWorld();
  const room = createRoom(1, 3, 5, seeded(5));
  const firstSize = room.batches[0].length;
  run(w, room, ROOM.maxGapS - 1);
  assert.equal(w.foes.length, firstSize, 'a second batch came while the first was alive');
});

test('...BUT NOT FOREVER -- stalling does not stop the room coming for you', () => {
  const w = createWorld();
  const room = createRoom(1, 3, 5, seeded(5));
  run(w, room, ROOM.maxGapS + 3);
  assert.ok(w.foes.length > room.batches[0].length, 'nothing arrived after the gap');
});

test('KILLING THEM BRINGS THE NEXT BATCH EARLY', () => {
  const w = createWorld();
  const room = createRoom(1, 3, 5, seeded(5));
  const idle = createWorld(), still = createRoom(1, 3, 5, seeded(5));
  run(w, room, ROOM.maxGapS - 0.5, { kill: true });
  run(idle, still, ROOM.maxGapS - 0.5);
  assert.ok(room.batchIdx > still.batchIdx, 'killing did not hurry the room along');
  assert.equal(still.batchIdx, 1, 'without kills only the first wave is in before the gap');
});

test('A ROOM CLEARS ONLY WHEN EVERYONE HAS ARRIVED AND EVERYONE IS DEAD', () => {
  const w = createWorld();
  const room = createRoom(1, 1, 5, seeded(6));
  let clearedWhileOwing = 0, prevLeft = Infinity, grew = 0;
  for (let t = 0; t < 120 && !roomCleared(w, room); t += 1 / 30) {
    w.timeS += 1 / 30;
    updateRoom(w, room, 1 / 30, seeded(9));
    const left = enemiesLeft(w, room);
    if (roomCleared(w, room) && left > 0) clearedWhileOwing++;
    // Everyone who has spawned this frame is killed next frame.
    for (const f of w.foes) f.alive = false;
    if (left > prevLeft) grew++;
    prevLeft = left;
  }
  assert.ok(roomCleared(w, room), 'never cleared');
  assert.equal(clearedWhileOwing, 0);
  assert.equal(grew, 0, 'enemiesLeft went UP, so the counter would tick backwards');
  assert.equal(w.foes.length, room.total, 'not everyone the room owed actually arrived');
  assert.equal(enemiesLeft(w, room), 0);
});

test('ON A LATER LEVEL THE SAME BREED IS TOUGHER, not just more of them', () => {
  const mk = (level) => {
    const w = createWorld();
    const room = createRoom(level, 0, 5, seeded(1));
    run(w, room, 6);
    return w.foes.find((f) => f.breed === 'slayer') || w.foes[0];
  };
  const one = mk(1), four = mk(4);
  assert.equal(one.maxHp, BREEDS[one.breed].hp, 'level 1 must be exactly the breed');
  assert.ok(four.maxHp > BREEDS[four.breed].hp);
  assert.ok(four.damage >= BREEDS[four.breed].damage);
});

test('EVERY ROOM CARRIES ITS LOOK, and it is the one the campaign says it should be', async () => {
  const { lookFor } = await import('../src/core/looks.js');
  for (let level = 1; level <= 3; level++) {
    for (let r = 0; r < 5; r++) {
      const room = createRoom(level, r, 5, seeded(1));
      assert.deepEqual(room.look, lookFor(level, r));
      assert.ok(room.look.theme && room.look.layout);
    }
  }
});

// ---- THE CURVE: what makes progression make sense ---------------------------------
import { levelMul as lm } from '../src/core/foes.js';
import { poolFor as pf, roomsIn as ri, POOL_SHIFT_PER_LEVEL } from '../src/core/breeds.js';

test('ENEMIES GROW BY COMPOUNDING, so a finished build is still eventually beaten', () => {
  assert.equal(lm(1).hp, 1); assert.equal(lm(1).dmg, 1);
  const g = (l) => lm(l + 1).hp / lm(l).hp;
  assert.ok(Math.abs(g(1) - g(8)) < 1e-9, 'growth is not a constant ratio');
  assert.ok(lm(11).hp > 4 && lm(11).dmg > 3, 'level 11 enemies are not much tougher than level 1');
});

test('ROOM BUDGETS RISE ACROSS ROOMS AND ACROSS LEVELS', () => {
  assert.ok(roomBudget(1, 4) > roomBudget(1, 0));
  assert.ok(roomBudget(2, 0) > roomBudget(1, 0));
  assert.ok(roomBudget(6, 0) > roomBudget(5, 0));
});

test('THE FIRST ROOM IS A GENTLE ONE, and every level walks further along the roster', () => {
  assert.deepEqual(pf(0, 0, false), ['slayer'], 'the first room is not just Slayers');
  assert.equal(ri(0), 5);
  const rungs = (l) => new Set(Array.from({ length: 5 }, (_, r) => pf(l, r, false)).flat()).size;
  assert.ok(rungs(3) >= rungs(0), 'a later level shows fewer kinds than the first');
  assert.ok(POOL_SHIFT_PER_LEVEL >= 1);
  assert.ok(pf(1, 0, false).length >= pf(0, 0, false).length, 'level 2 opens on a smaller roster than level 1');
});

// ---- exact compositions and the summon-in (Elad, 25 Nov) ----
import { COMPOSE } from '../src/core/rooms.js';
import { updateFoes } from '../src/core/foes.js';
test('A ROOM WITH AN EXACT COMPOSITION HAS EXACTLY THOSE ENEMIES, still in waves', () => {
  COMPOSE[1] = { 1: { slayer: 7, evilgod: 2 } };
  const room = createRoom(1, 1, 5, seeded(3));
  delete COMPOSE[1];
  const all = room.batches.flat();
  assert.equal(all.filter((k) => k === 'slayer').length, 7);
  assert.equal(all.filter((k) => k === 'evilgod').length, 2);
  assert.ok(room.batches.length > 1, 'they must still arrive in waves, not all at once');
  assert.equal(room.total, 9);
});

test('A FOE IS SUMMONED IN: harmless and untouchable while it materialises, then it acts', () => {
  const w = createWorld();
  const room = createRoom(1, 0, 5, seeded(2));
  for (let t = 0; t < 3 && !w.foes.length; t += 1 / 30) { w.timeS += 1 / 30; updateRoom(w, room, 1 / 30, seeded(5)); }
  const f = w.foes[0];
  assert.ok(f.summonT > 0, 'a new arrival is being summoned');
  const x0 = f.x, y0 = f.y;
  w.player.x = f.x + 40; w.player.y = f.y;            // right on top of it
  const hp = w.hp;
  for (let t = 0; t < ROOM.summonS - 0.1; t += 1 / 60) updateFoes(w, 1 / 60);
  assert.equal(f.x, x0); assert.equal(f.y, y0);
  assert.equal(w.hp, hp, 'a foe that is still materialising must not hit');
  for (let t = 0; t < 0.4; t += 1 / 60) updateFoes(w, 1 / 60);
  assert.equal(f.summonT, 0);
});

// ---- the opening is gentler (1 Dec): few chargers, never together ----
import { capBreed, spreadBreed, runRoomIndex, createRoom as _cr, ROOM as _ROOM } from '../src/core/rooms.js';
import { test as _t } from 'node:test';
import _assert from 'node:assert/strict';
_t('capBreed keeps at most N chargers and pays the rest back in slayers', () => {
  const out = capBreed(['mechgolem', 'slayer', 'mechgolem', 'mechgolem'], 'mechgolem', 1);
  _assert.equal(out.filter((k) => k === 'mechgolem').length, 1);
  _assert.equal(out.length, 4 + 2 * 1);      // each dropped charger (cost 2) becomes two slayers
});
_t('spreadBreed never leaves two chargers in one wave when another wave is free', () => {
  const b = spreadBreed([['mechgolem', 'mechgolem', 'slayer'], ['slayer'], []], 'mechgolem');
  for (const w of b) _assert.ok(w.filter((k) => k === 'mechgolem').length <= 1);
});
_t('across 300 seeded rooms, rooms 1-12 of a run never exceed the charger cap, the boss counted', () => {
  for (let level = 1; level <= 3; level++) for (let r = 0; r < 5; r++) {
    const g = runRoomIndex(level, r); if (g >= _ROOM.charger.rooms) continue;
    for (let s = 0; s < 20; s++) {
      let x = s + 1; const rng = () => (x = (x * 16807) % 2147483647) / 2147483647;
      const room = _cr(level, r, 5, rng);
      const n = room.batches.flat().filter((k) => k === 'mechgolem').length;
      _assert.ok(n <= _ROOM.charger.cap(g), `level ${level} room ${r + 1} had ${n}`);
      for (const w of room.batches) _assert.ok(w.filter((k) => k === 'mechgolem').length <= 1 || room.batches.every((b) => b.includes('mechgolem')));
    }
  }
});

// THE THROWER FROM ROOM 2 (3 Dec, Elad: room 1 "super fast, really easy"; then throwers "basically on every room").
test('LEVEL 1 ROOM 1 IS A SHORT WARM-UP WITH NO THROWERS; EVERY LATER ROOM HOLDS AT LEAST TWO', async () => {
  const { createRoom } = await import('../src/core/rooms.js');
  const { roomsIn, LEVELS } = await import('../src/core/breeds.js');
  let seed = 7; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const count = (r, k) => r.batches.flat().filter((b) => b === k).length;
  for (let n = 0; n < 20; n++) {
    const r1 = createRoom(1, 0, roomsIn(0), rng);
    assert.equal(count(r1, 'evilgod'), 0);
    assert.ok(r1.total <= 4, `room 1 holds ${r1.total}`);
    for (let level = 1; level <= LEVELS.length; level++) {
      for (let i = level === 1 ? 1 : 0; i < roomsIn(level - 1); i++) {
        const r = createRoom(level, i, roomsIn(level - 1), rng);
        const t = count(r, 'evilgod');
        assert.ok(t >= 2, `level ${level} room ${i + 1}: ${t} throwers`);
        if (level === 1) assert.ok(t <= 3, `level 1 room ${i + 1}: ${t} throwers`);
        // spread: never two in one wave while another wave has none
        const per = r.batches.map((b) => b.filter((k) => k === 'evilgod').length);
        if (Math.max(...per) > 1) assert.ok(Math.min(...per) >= 1, `throwers bunched: ${per}`);
      }
    }
  }
});
