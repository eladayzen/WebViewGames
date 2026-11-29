// Donnie's movement and the rules of the run. Pure logic, no DOM and no canvas,
// so tools/sim.mjs can play thousands of seconds of it headless.
//
// STATE is in track coordinates (see track.js): s along the track, d across it.
// `side` is the wall Donnie is pulled toward (-1 floor, +1 ceiling); his feet
// touch it at d = side * WIDTH/2 and his head points at the middle.
//
// A TAP, when standing on a wall:
//   - the other wall exists (solid or a gap) -> FLIP: gravity swaps and he
//     launches across (floor <-> ceiling, or building <-> building in a shaft)
//   - there is no other wall (open street)   -> JUMP: up and back down
// In the air a tap is buffered briefly and fires on landing.
// Running onto a GAP drops him out of the track: a lost life. Spikes and robots
// on the wall he stands on hurt; a robot met in mid-air is knocked out.
import { TRACK, PLAYER, SPEED, RUN, ENEMY } from './constants.js';
import { SOLID, GAP, NONE } from './track.js';

const HALF = TRACK.WIDTH / 2;

export function createRunner(track, hooks = {}) {
  const p = {};
  function reset() {
    Object.assign(p, {
      s: 200, d: -HALF, vd: 0, side: -1, grounded: true,
      speed: SPEED.START, t: 0, buffer: 0, invuln: 0, freeze: 0,
      dist: 0, pizzas: 0, kos: 0, flips: 0, falls: 0, hits: 0,
      rot: 0,            // visual: 0 = upright on the floor, PI = on the ceiling
      airT: 0, airDur: 0.3, fromRot: 0, jumping: false, hurtFlash: 0,
    });
    track.reset();
  }

  const score = () => Math.floor(p.dist * RUN.SCORE_PER_U + p.pizzas * RUN.PIZZA + p.kos * RUN.KO);

  function act() {
    p.buffer = 0;
    const other = track.wallAt(-p.side, p.s);
    p.grounded = false; p.airT = 0; p.fromRot = p.rot;
    if (other !== NONE) {
      p.side = -p.side; p.vd = p.side * PLAYER.FLIP_V; p.jumping = false; p.flips++;
      p.airDur = 0.3;
    } else {
      p.vd = -p.side * PLAYER.JUMP_V; p.jumping = true;
      p.airDur = 2 * PLAYER.JUMP_V / PLAYER.G;
    }
    hooks.onAct && hooks.onAct(p.jumping ? 'jump' : 'flip');
  }

  function hurt() {
    if (p.invuln > 0) return;
    p.invuln = RUN.INVULN_S; p.hits++; p.hurtFlash = 0.35;
    hooks.onDamage && hooks.onDamage('hit');
  }

  /** After a fall: the first place ahead with a solid, spike-free wall for a while. */
  function respawn() {
    const need = p.speed * 1.1;
    for (let s = p.s; s < p.s + 6000; s += TRACK.DS) {
      for (const side of [-1, 1]) {
        let ok = true;
        for (let q = s - 60; q < s + need; q += TRACK.DS) {
          if (track.wallAt(side, q) !== SOLID || track.spikeAt(side, q)) { ok = false; break; }
        }
        if (ok) {
          Object.assign(p, { s, side, d: side * HALF, vd: 0, grounded: true, buffer: 0,
            rot: side > 0 ? Math.PI : 0, freeze: RUN.RESPAWN_FREEZE_S, invuln: RUN.INVULN_S + RUN.RESPAWN_FREEZE_S });
          for (const e of track.enemies) if (e.alive && e.s > s - 100 && e.s < s + need) e.alive = false;
          return;
        }
      }
    }
  }

  function frame(dt, tapped, live) {
    p.invuln = Math.max(0, p.invuln - dt);
    p.hurtFlash = Math.max(0, p.hurtFlash - dt);
    for (const e of track.enemies) e.t += dt;
    if (!live) return;
    track.ensure(p.s + TRACK.AHEAD);
    if (p.freeze > 0) { p.freeze -= dt; if (tapped) p.buffer = 0; return; }

    // speed: the time ramp, slower up a shaft and faster down one
    p.t += dt;
    const base = SPEED.START + (SPEED.MAX - SPEED.START) * Math.min(1, p.t / SPEED.RAMP_S);
    const sinA = Math.sin(track.at(p.s).a);
    const f = sinA > 0.5 ? 1 + (SPEED.UP_FACTOR - 1) * sinA : sinA < -0.5 ? 1 + (SPEED.DOWN_FACTOR - 1) * -sinA : 1;
    p.speed += (base * f - p.speed) * Math.min(1, SPEED.EASE * dt);
    p.s += p.speed * dt; p.dist += p.speed * dt;

    if (tapped) { if (p.grounded) act(); else p.buffer = PLAYER.BUFFER_S; }
    else if (p.buffer > 0) { p.buffer -= dt; if (p.grounded) act(); }

    if (p.grounded) {
      const w = track.wallAt(p.side, p.s);
      if (w === GAP) { p.grounded = false; p.vd = p.side * 60; p.airT = 0; p.fromRot = p.rot; p.airDur = 0.3; p.jumping = false; }
      else if (w === NONE) {                    // the ceiling ended under him: drop to the floor
        p.side = -p.side; p.grounded = false; p.vd = 0; p.airT = 0; p.fromRot = p.rot; p.airDur = 0.4; p.jumping = false;
      } else if (track.spikeAt(p.side, p.s)) hurt();
    } else {
      p.airT += dt;
      p.vd += p.side * PLAYER.G * dt;
      p.d += p.vd * dt;
      if (p.side * p.d >= HALF) {
        if (track.wallAt(p.side, p.s) === SOLID) {
          p.d = p.side * HALF; p.vd = 0; p.grounded = true; p.jumping = false;
          hooks.onLand && hooks.onLand();
          if (track.spikeAt(p.side, p.s)) hurt();
        } else if (p.side * p.d > HALF + PLAYER.FALL_OUT) {
          p.falls++;
          hooks.onDamage && hooks.onDamage('fall');
          respawn();
        }
      }
    }
    // visual rotation: upright on the floor, upside-down on the ceiling, a spin in between
    const target = p.side > 0 ? Math.PI : 0;
    if (p.grounded) p.rot = target;
    else if (!p.jumping) {
      const u = Math.min(1, p.airT / p.airDur);
      p.rot = p.fromRot + (target - p.fromRot) * (u * u * (3 - 2 * u));
    }

    // enemies: hurt on foot, knocked out from the air. Each blocks a box on its
    // wall: [s +- len/2] along it, [hover, hover + h] up from it.
    const bodyLo = p.d - p.side * PLAYER.H, bodyHi = p.d;            // feet..head, as d values
    const dMin = Math.min(bodyLo, bodyHi), dMax = Math.max(bodyLo, bodyHi);
    for (const e of track.enemies) {
      if (!e.alive) continue;
      const k = ENEMY[e.kind];
      if (Math.abs(e.s - p.s) > PLAYER.W / 2 + k.len / 2 - 8) continue;
      const a = e.side * (HALF - k.hover), b = e.side * (HALF - k.hover - k.h);
      if (Math.max(a, b) < dMin + 6 || Math.min(a, b) > dMax - 6) continue;
      if (!p.grounded) { e.alive = false; e.ko = 0; p.kos++; hooks.onKO && hooks.onKO(e); }
      else hurt();
    }
    // pizza
    for (const z of track.pizzas) {
      if (z.taken || Math.abs(z.s - p.s) > 55) continue;
      if (Math.abs(z.d - (p.d - p.side * PLAYER.H / 2)) < 70) { z.taken = true; p.pizzas++; hooks.onPizza && hooks.onPizza(z); }
    }
  }

  reset();
  return { p, reset, frame, score };
}

/**
 * A bot that plays the way a careful player would: it reacts only to what is
 * a fixed reaction window ahead. Used by tools/sim.mjs to check the generator
 * is beatable, and as a dev autopilot.
 */
export function botWantsTap(runner, track) {
  const p = runner.p;
  if (!p.grounded || p.freeze > 0) return false;
  const v = p.speed;
  const danger = (side, s) => track.wallAt(side, s) === GAP || track.spikeAt(side, s) ||
    track.enemies.some((e) => e.alive && e.side === side && Math.abs(e.s - s) < ENEMY[e.kind].len / 2 + PLAYER.W / 2);
  const other = track.wallAt(-p.side, p.s);
  if (other === NONE) {
    // open street: jump so the arc straddles the hazard
    const jumpLen = v * 2 * PLAYER.JUMP_V / PLAYER.G;
    for (let s = p.s; s < p.s + jumpLen * 0.2; s += TRACK.DS) if (danger(p.side, s)) return true;
    return false;
  }
  for (let s = p.s; s < p.s + v * 0.34; s += TRACK.DS) if (danger(p.side, s)) return true;
  return false;
}
