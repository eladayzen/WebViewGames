// THE RUN. The shape of a level, played with no browser: intro, fight,
// cleared, roll, next room -- and the one thing a level must never do, which
// is stall. The old choice screen needed a player's lean to proceed, so a
// whole level could not be tested unattended. This one can, and one of these
// tests does exactly that.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/core/world.js';
import { ABILITIES } from '../src/core/abilities.js';
import { take } from '../src/core/abilities.js';
import {
  RUN, createRun, stepRun, restartLevel, nextLevel, frozen,
} from '../src/core/run.js';
import { roomBudget } from '../src/core/rooms.js';

function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const picks = (b) => Object.values(b).reduce((a, n) => a + n, 0);

/**
 * Play a run with a perfect player until `done(events)` or a hard cap.
 * Everything alive dies the frame after it arrives.
 */
function play(run, w, { until, rng = seeded(1), cap = 60 * 60 } = {}) {
  const log = [];
  const dt = 1 / 30;
  for (let i = 0; i < cap; i++) {
    for (const e of stepRun(run, w, dt, rng)) { log.push(e.type); }
    if (run.phase === 'fight') for (const f of w.foes) f.alive = false;
    if (until(run, log)) return log;
  }
  throw new Error('run never reached its goal; last phase ' + run.phase + ' log ' + log.join());
}

test('A LEVEL OPENS ON A GIVEAWAY; THEN ROOM START, FIGHT, CLEARED, GIVEAWAY, TRAVEL AND THE NEXT ROOM START (2 Dec)', () => {
  const w = createWorld();
  const run = createRun({ rng: seeded(1) });
  assert.equal(run.phase, 'gift');
  assert.equal(run.roomIdx, 0);
  const log = play(run, w, { until: (r, l) => l.filter((e) => e === 'roomStart').length === 2 });
  assert.deepEqual(log, ['rollStart', 'rollDone', 'roomStart', 'fight', 'cleared', 'rollStart', 'rollDone', 'travelStart', 'roomStart']);
  assert.equal(run.roomIdx, 1);
  assert.equal(run.phase, 'intro');
});

test('NOBODY SPAWNS DURING THE INTRO BANNER', () => {
  const w = createWorld();
  const run = createRun({ rng: seeded(1), gift: false });
  for (let t = 0; t < RUN.bannerS - 0.1; t += 1 / 30) stepRun(run, w, 1 / 30, seeded(1));
  assert.equal(run.phase, 'intro');
  assert.equal(w.foes.length, 0);
});

test('CLEARING A ROOM HEALS A SHARE OF MAX HEALTH, and never past it', () => {
  const w = createWorld();
  w.maxHp = 100; w.hp = 10;
  const run = createRun({ rng: seeded(1) });
  play(run, w, { until: (r, l) => l.includes('cleared') });
  assert.equal(w.hp, 10 + Math.round(100 * RUN.healFrac));

  const w2 = createWorld();
  w2.maxHp = 100; w2.hp = 95;
  const r2 = createRun({ rng: seeded(1) });
  play(r2, w2, { until: (r, l) => l.includes('cleared') });
  assert.equal(w2.hp, 100);
});

test('THE ROLL GRANTS EXACTLY ONE ABILITY, and only once the box has finished', () => {
  const w = createWorld();
  const run = createRun({ rng: seeded(1) });
  assert.equal(picks(w.build), 0);
  play(run, w, { until: (r, l) => l.includes('rollStart') });
  assert.equal(picks(w.build), 0, 'granted before the reveal');
  assert.ok(frozen(run), 'the world must hold still while the box is open');
  play(run, w, { until: (r, l) => l.includes('rollDone') });
  assert.equal(picks(w.build), 1);
  assert.equal(run.phase, 'intro', 'the opening giveaway is followed by the room start');
  assert.ok(!frozen(run));
});

test('THE WORLD IS ONLY FROZEN WHILE THE BOX IS OPEN', () => {
  const w = createWorld();
  const run = createRun({ rng: seeded(1) });
  for (const phase of ['intro', 'fight', 'cleared']) {
    run.phase = phase;
    assert.equal(frozen(run), false, phase);
  }
  run.phase = 'roll';
  assert.equal(frozen(run), true);
  run.phase = 'won';
  assert.equal(frozen(run), false, 'a won level must not freeze the screen');
});

test('THE LAST ROOM IS FOLLOWED BY THE LEVEL\'S ONE PERMANENT SKILL, then the level is won', () => {
  const w = createWorld();
  const run = createRun({ room: 99, rng: seeded(1) });   // clamps to the last room
  assert.equal(run.roomIdx, run.rooms - 1);
  const log = play(run, w, { until: (r) => r.phase === 'won' });
  assert.ok(log.includes('won'));
  assert.equal(log.filter((e) => e === 'rollStart').length, 2, 'the opening giveaway plus the level-end skill, once each');
  assert.equal(picks(w.build), 2, 'one weapon from the giveaway and one skill');
  const kinds2 = Object.entries(w.build).filter(([, n]) => n > 0).map(([k]) => ABILITIES[k].kind).sort();
  assert.deepEqual(kinds2, ['perm', 'temp']);
});

test('A WHOLE LEVEL PLAYS OUT UNATTENDED, with a giveaway before every room', () => {
  const w = createWorld();
  const run = createRun({ rng: seeded(3) });
  const log = play(run, w, { until: (r) => r.phase === 'won', rng: seeded(3) });
  assert.equal(log.filter((e) => e === 'cleared').length, run.rooms, 'a room was skipped');
  assert.equal(log.filter((e) => e === 'rollDone').length, run.rooms + 1, 'a weapon at the start of every room plus the level-end skill');
  assert.ok(picks(w.build) <= run.rooms + 1 && picks(w.build) >= 2, 'weapons burn out along the way, so fewer are held than were handed over');
  const kinds = Object.entries(w.build).filter(([, n]) => n > 0).map(([k]) => ABILITIES[k].kind);
  assert.equal(kinds.filter((k) => k === 'perm').length, 1, 'exactly one permanent skill per level');
  assert.equal(log.at(-1), 'won');
});

test('WITH EVERYTHING MAXED THE RUN WALKS PAST THE ROLL instead of waiting on an empty box', () => {
  const w = createWorld();
  for (const k of Object.keys(ABILITIES)) for (let i = 0; i < ABILITIES[k].max; i++) take(w.build, k);
  const run = createRun({ rng: seeded(1) });
  const log = play(run, w, { until: (r, l) => l.filter((e) => e === 'roomStart').length === 2 });
  assert.deepEqual(log.filter((e) => e !== 'rollStart' && e !== 'rollDone'), ['roomStart', 'fight', 'cleared', 'travelStart', 'roomStart']);
  assert.equal(run.phase, 'intro');
});

test('DYING SENDS YOU TO ROOM ONE OF THE SAME LEVEL, and leaves the build alone', () => {
  const w = createWorld();
  const run = createRun({ level: 2, room: 3, rng: seeded(1) });
  take(w.build, 'rapid'); take(w.build, 'hearts');
  const before = JSON.stringify(w.build);
  const again = restartLevel(run, seeded(1));
  assert.equal(again.level, 2, 'you do not drop a level');
  assert.equal(again.roomIdx, 0);
  assert.equal(again.phase, 'gift', 'the level opens on a giveaway again: every weapon was lost');
  assert.deepEqual(again.burn, {});
  assert.equal(JSON.stringify(w.build), before, 'permanent stats must survive a death');
});

test('WINNING A LEVEL STARTS THE NEXT ONE AT ROOM ONE, bigger', () => {
  const run = createRun({ level: 1, rng: seeded(1) });
  const next = nextLevel(run, seeded(1));
  assert.equal(next.level, 2);
  assert.equal(next.roomIdx, 0);
  assert.ok(next.room.budget > run.room.budget);
  assert.equal(next.room.budget, roomBudget(2, 0));
});

test('?room= STARTS PARTWAY IN, clamped to a room that exists', () => {
  assert.equal(createRun({ room: 2, rng: seeded(1) }).roomIdx, 2);
  assert.equal(createRun({ room: -4, rng: seeded(1) }).roomIdx, 0);
  const r = createRun({ room: 500, rng: seeded(1) });
  assert.equal(r.roomIdx, r.rooms - 1);
});

test('THE GIVEAWAY, THEN THE JUMP: both over black once a room is clear, and the next room starts only when the jump ends', async () => {
  const { irisOpen } = await import('../src/core/transition.js');
  const w = createWorld();
  const run = createRun({ rng: seeded(1) });
  const log = [];
  for (let t = 0; t < 1200 && run.phase !== 'travel'; t += 1 / 30) { for (const e of stepRun(run, w, 1 / 30, seeded(1))) log.push(e.type); for (const f of w.foes) f.alive = false; }
  assert.equal(run.phase, 'travel');
  assert.equal(log.filter((e) => e === 'rollStart').length, 2, 'the opening giveaway and the one for the room just cleared');
  assert.equal(irisOpen(run), 0, 'the screen stays black');
  const t0 = run.roomIdx;
  for (let t = 0; t < RUN.travelS + 0.2; t += 1 / 30) for (const e of stepRun(run, w, 1 / 30, seeded(1))) log.push(e.type);
  assert.equal(run.phase, 'intro', 'then the next room starts');
  assert.equal(run.roomIdx, t0 + 1, 'the room number advances when the jump ends');
  assert.equal(log.at(-1), 'roomStart');
});

test('BETWEEN ROOMS ONLY WEAPONS ARE HANDED OVER; the level-end skill is a pick of two permanent ones', () => {
  for (let seed = 1; seed < 15; seed++) {
    const w = createWorld();
    const run = createRun({ rng: seeded(seed), skillPick: true });
    const seen = [];
    for (let i = 0; i < 60 * 60 * 2 && run.phase !== 'skill'; i++) {
      for (const e of stepRun(run, w, 1 / 30, seeded(seed))) if (e.type === 'rollStart' && !e.skill) seen.push(e.roll.key);
      if (run.phase === 'fight') for (const f of w.foes) f.alive = false;
    }
    assert.equal(run.phase, 'skill', 'the level never reached its skill pick');
    for (const k of seen) assert.equal(ABILITIES[k].kind, 'temp', `${k} is not a weapon but was rolled between rooms`);
    assert.equal(run.roll.phase, 'choose', 'the skill pick should wait for the player');
    assert.equal(run.roll.choices.length, 2);
    for (const k of run.roll.choices) assert.equal(ABILITIES[k].kind, 'perm', `${k} is not a skill`);
  }
});

test('A WEAPON BURNS OUT AFTER ITS ROOMS, a permanent skill never does, and a second copy fills it back up', async () => {
  const { BURN, kindle, tickBurn, syncBurn, lifeOf } = await import('../src/core/burn.js');
  const w = createWorld();
  const burn = {};
  take(w.build, 'orbit'); kindle(burn, 'orbit');
  take(w.build, 'rapid'); kindle(burn, 'rapid');
  assert.equal(burn.orbit, BURN.rooms);
  assert.equal(burn.rapid, undefined, 'a permanent skill has no burn');
  for (let i = 0; i < lifeOf('orbit') - 1; i++) assert.deepEqual(tickBurn(w.build, burn), []);
  assert.equal(burn.orbit, 1);
  take(w.build, 'orbit'); kindle(burn, 'orbit');
  assert.equal(burn.orbit, lifeOf('orbit'), 'handed the same weapon again: full');
  assert.equal(w.build.orbit, 2);
  let out = [];
  for (let i = 0; i < lifeOf('orbit'); i++) out = tickBurn(w.build, burn);
  assert.deepEqual(out, ['orbit']);
  assert.equal(w.build.orbit, 0, 'gone whole, both levels');
  assert.equal(w.build.rapid, 1);
  // a weapon that only upgrades another goes with it
  take(w.build, 'stars'); kindle(burn, 'stars');
  tickBurn(w.build, burn);
  take(w.build, 'starrate'); kindle(burn, 'starrate');
  for (let i = 0; i < lifeOf('stars') - 1; i++) out = tickBurn(w.build, burn);
  assert.deepEqual(out.sort(), ['starrate', 'stars']);
  assert.equal(w.build.starrate, 0);
  // an old save: weapons held with no burn entry come back full
  take(w.build, 'frost');
  assert.equal(syncBurn(w.build, {}).frost, lifeOf('frost'));
});

test('OVER A LEVEL THE BUILD SETTLES instead of growing: never more weapons than a weapon lasts rooms (plus the one just handed over)', async () => {
  const { BURN } = await import('../src/core/burn.js');
  for (let seed = 1; seed < 12; seed++) {
    const w = createWorld();
    let run = createRun({ rng: seeded(seed) });
    for (let lvl = 0; lvl < 2; lvl++) {
      for (let i = 0; i < 60 * 60 * 2 && run.phase !== 'won'; i++) {
        stepRun(run, w, 1 / 30, seeded(seed + i));
        if (run.phase === 'fight') for (const f of w.foes) f.alive = false;
        const held = Object.keys(ABILITIES).filter((k) => ABILITIES[k].kind === 'temp' && w.build[k] > 0).length;
        assert.ok(held <= BURN.rooms + 1, `${held} weapons held at once (seed ${seed})`);
      }
      assert.equal(run.phase, 'won');
      run = nextLevel(run, seeded(seed));
    }
  }
});
