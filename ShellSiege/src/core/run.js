// THE RUN: WHERE YOU ARE IN THE CAMPAIGN, AND WHAT HAPPENS NEXT.
//
//   gift (a level opens on a GIVEAWAY, over black) -> intro (ROOM START) -> fight -> cleared -> roll (the GIVEAWAY) -> travel -> intro ...
//                                                                                     \-> skill pick (the last room) -> won
// The giveaway sits BETWEEN rooms since the company playtest of 2 Dec. On 30 Nov it was Room Start, then Giveaway, then Fight, and
// having the room appear and then be covered by the selection was the complaint.
//
// A level is a bundle of rooms. Clear one and you are handed an ability and
// walked into the next; clear the last and the level is WON. Death is not a
// phase here, because it is not part of the flow -- the world dies, and the
// caller asks for `restartLevel`, which is the whole rule: you fall back to
// the first room of the level you were on, and nothing before it is replayed.
//
// WHAT DEATH COSTS. The ability build is NOT touched by any of this: it lives
// on the world, every ability is currently permanent, and Elad's design is
// that permanent stats survive death. So dying costs the rooms you cleared on
// this level and nothing else, and a player who keeps falling over still comes
// back stronger each time. The summoned allies (temporary, phase 3) are where
// a real loss will come from, and `kind` on each ability is already there for
// it.
//
// THIS MODULE IS PURE. It takes the world, a delta time and an injected rng,
// and returns the EVENTS that happened. It never touches the DOM, so the
// whole shape of a level can be played in a test, and main.js is only the
// part that turns an event into a banner or a sound.
import { take } from './abilities.js';
import { createRoll, createChoice, updateRoll } from './roll.js';
import { createRoom, updateRoom, roomCleared } from './rooms.js';
import { roomsIn } from './breeds.js';
import { kindle, tickBurn, syncBurn } from './burn.js';

export const RUN = {
  // "ROOM 3 / 5" on screen, with nobody in the room yet.
  bannerS: 0.9,
  // The room is clear and the player gets a beat to take it in before the box.
  clearHoldS: 1.1,
  // The LAST room of a level holds longer: the celebration plays on the field before the screen closes.
  levelClearHoldS: 3.8,
  // Clearing a room heals this share of max health. Not in Elad's design --
  // a call of mine, because with permanent hearts and no healing at all a
  // five-room level would be decided entirely by the first bad room.
  healFrac: 0.30,
  // BETWEEN ROOMS, over black, the level map shows the turtle walking from the room he cleared to the next (Elad, 25 Nov).
  travelS: 2.1,
};

function enter(run, rng) {
  run.room = createRoom(run.level, run.roomIdx, run.rooms, rng);
  run.phase = 'intro';
  run.t = 0;
  run.roll = null;
}

/** A fresh run at a level and room. `room` is 0-based. */
// `choice`: 'off' (every giveaway is random: the default, and the game's too since 2 Dec) or 'always' (a pick between two, ?choice=always).
// `skillPick`: the level-end skill is a pick of two (the game) rather than a roll (unattended tests).
// `gift`: the run OPENS on a giveaway, over black, before its first room starts. False when resuming a saved room, whose weapons were
// already handed over. `burn`: the rooms each held weapon has left (core/burn.js), carried from level to level.
export function createRun({ level = 1, room = 0, rng = Math.random, choice = 'off', skillPick = false, gift = true, burn = {} } = {}) {
  const run = { level, roomIdx: 0, rooms: roomsIn(level - 1), phase: 'intro', t: 0, room: null, roll: null, choice, skillPick, rolls: 0, burn };
  run.roomIdx = Math.max(0, Math.min(run.rooms - 1, room));
  enter(run, rng);
  if (gift) run.phase = 'gift';      // one frame long: the first step opens the giveaway (it needs the world's build, which this does not have)
  return run;
}

/** Dying. Back to the first room of THIS level; every weapon is lost, so the burn table starts empty. */
export function restartLevel(run, rng = Math.random) {
  return createRun({ level: run.level, room: 0, rng, choice: run.choice, skillPick: run.skillPick });
}

/** Level won. The weapons carry on, and so does what is left of each. */
export function nextLevel(run, rng = Math.random) {
  return createRun({ level: run.level + 1, room: 0, rng, choice: run.choice, skillPick: run.skillPick, burn: run.burn });
}

/** True while the world should stand still: the giveaway, the jump or the skill pick is on screen. */
export const frozen = (run) => run.phase === 'gift' || run.phase === 'roll' || run.phase === 'travel' || run.phase === 'skill';

/** After a giveaway: the opening one leads into the first room's ROOM START, every other one into the jump to the next room. */
function afterRoll(run, ev) {
  run.roll = null;
  run.t = 0;
  if (run.opening) {
    run.opening = false;
    run.phase = 'intro';
    ev.push({ type: 'roomStart', room: run.roomIdx, rooms: run.rooms, last: run.room.isLast });
  } else {
    run.phase = 'travel';
    ev.push({ type: 'travelStart', level: run.level, from: run.roomIdx, to: run.roomIdx + 1, rooms: run.rooms });
  }
}

function finishRoll(run, w, rng, ev) {
  const key = run.roll.key;
  if (key) { take(w.build, key); kindle(run.burn, key); }
  ev.push({ type: 'rollDone', key });
  afterRoll(run, ev);
}

/**
 * The GIVEAWAY: one weapon, handed over on black BETWEEN rooms (playtest, 2 Dec: "don't start the room and then have the selection ...
 * straight after the ending sequence of a room and before I land in a new room"). It used to open on top of the room it was for.
 */
function startRoll(run, w, rng, ev, opening = false) {
  run.rolls = (run.rolls || 0) + 1;
  run.opening = opening;
  // the weights count rooms CLEARED: -1 for the giveaway that opens a level
  run.roll = (run.choice === 'always' ? createChoice : createRoll)(w.build, rng, { room: opening ? run.roomIdx - 1 : run.roomIdx, kind: 'temp' });
  run.phase = 'roll';
  run.t = 0;
  ev.push({ type: 'rollStart', roll: run.roll, start: opening });
  // Everything maxed: nothing to reveal, so do not show an empty box.
  if (run.roll.done) { ev.push({ type: 'rollDone', key: null }); afterRoll(run, ev); }
}

/**
 * Advance the run by one frame. Returns the events that happened, in order:
 * `fight`, `cleared`, `rollStart`, `rollDone`, `roomStart`, `won`.
 */
/** How long the 'cleared' phase lasts: a level's last room is held longer for the celebration. */
export const holdOf = (run) => (run.room && run.room.isLast ? RUN.levelClearHoldS : RUN.clearHoldS);

export function stepRun(run, w, dt, rng = Math.random) {
  const ev = [];
  run.t += dt;

  if (run.phase === 'gift') {
    syncBurn(w.build, run.burn);
    startRoll(run, w, rng, ev, true);
  } else if (run.phase === 'intro') {
    if (run.t >= RUN.bannerS) { run.phase = 'fight'; run.t = 0; ev.push({ type: 'fight' }); }      // the room-start banner is over
  } else if (run.phase === 'fight') {
    updateRoom(w, run.room, dt, rng);
    if (roomCleared(w, run.room)) {
      if (!w.dead) w.hp = Math.min(w.maxHp, w.hp + Math.round(w.maxHp * RUN.healFrac));
      run.phase = 'cleared';
      run.t = 0;
      // THE BURN: every weapon held loses a room, and the ones at zero are gone before the next giveaway is drawn
      const burned = w.dead ? [] : tickBurn(w.build, run.burn);
      ev.push({ type: 'cleared', room: run.roomIdx, last: run.room.isLast, burned });
    }
  } else if (run.phase === 'cleared') {
    if (run.t >= holdOf(run)) {
      if (run.room.isLast) {
        // v2: the level's one PERMANENT SKILL, a pick of two, before the level-clear sheet (nothing to pick = straight to it)
        run.roll = (run.skillPick ? createChoice : createRoll)(w.build, rng, { room: run.roomIdx, kind: 'perm' });
        if (run.roll.done) { run.roll = null; run.phase = 'won'; run.t = 0; ev.push({ type: 'won', level: run.level }); }
        else { run.phase = 'skill'; run.t = 0; ev.push({ type: 'rollStart', roll: run.roll, skill: true }); }
      } else {
        // the GIVEAWAY first, on the black the iris just closed; the jump to the next room follows it
        startRoll(run, w, rng, ev);
      }
    }
  } else if (run.phase === 'roll') {
    if (updateRoll(run.roll, dt)) finishRoll(run, w, rng, ev);
  } else if (run.phase === 'skill') {
    if (updateRoll(run.roll, dt)) {
      const key = run.roll.key;
      if (key) take(w.build, key);
      ev.push({ type: 'rollDone', key, skill: true });
      run.roll = null; run.phase = 'won'; run.t = 0;
      ev.push({ type: 'won', level: run.level });
    }
  } else if (run.phase === 'travel') {
    if (run.t >= RUN.travelS) {
      // arrive: the next room is swapped in under the black and its ROOM START begins
      run.roomIdx += 1;
      enter(run, rng);
      ev.push({ type: 'roomStart', room: run.roomIdx, rooms: run.rooms, last: run.room.isLast });
    }
  }
  return ev;
}
