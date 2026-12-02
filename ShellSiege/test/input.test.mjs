// THE LEAN SMOOTHING (phone without a board, 2 Dec). The app feeds a phone's tilt into the same __gbSensor as the board, and a
// wrist reaches full lean in a frame where a rider takes a few hundred milliseconds. These pin what the low-pass promises:
// a board-speed lean arrives nearly untouched, sensor jitter is cut down, and the value still reaches full.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { __gbSensor: { x: 0, y: 0 } };
const { readInput, TUNING, __setKeys } = await import('../src/systems/input.js');

const DT = 1 / 60;
const run = (seconds, fx) => {
  let out;
  for (let t = 0; t < seconds; t += DT) {
    window.__gbSensor = fx(t);
    out = readInput(DT);
  }
  return out;
};

test('A FULL LEAN STILL REACHES FULL, and a board-speed lean is barely delayed', () => {
  __setKeys([]);
  assert.equal(readInput(DT).source, 'board');
  // a rider ramps to full over ~300 ms; the filter may trail that ramp by no more than ~80 ms
  const at = run(0.3, (t) => ({ x: Math.min(1, t / 0.3), y: 0 }));
  const behind = (0.3 - 0.08) / 0.3;
  const dzAt = (behind - TUNING.deadzoneX) / (1 - TUNING.deadzoneX);
  assert.ok(at.x >= dzAt, `after a 300 ms ramp the lean is ${at.x.toFixed(2)}, want >= ${dzAt.toFixed(2)}`);
  const held = run(0.4, () => ({ x: 1, y: 0 }));
  assert.ok(held.x > 0.99, `held full lean reads ${held.x}`);
});

test('A WRIST FLICK IS SOFTENED: one frame of full lean is not full speed', () => {
  __setKeys([]);
  run(0.2, () => ({ x: 0, y: 0 }));
  window.__gbSensor = { x: 1, y: 0 };
  const one = readInput(DT);
  assert.ok(one.x < 0.3, `one frame after a flick the lean is ${one.x.toFixed(2)}`);
});

test('SENSOR JITTER AROUND A HELD LEAN IS CUT DOWN', () => {
  __setKeys([]);
  run(0.5, () => ({ x: 0.5, y: 0 }));
  let lo = 1, hi = 0;
  for (let i = 0; i < 120; i++) {
    window.__gbSensor = { x: 0.5 + (i % 2 ? 0.08 : -0.08), y: 0 };   // +/- 1 degree at a 12-degree range
    const v = readInput(DT).x;
    if (i > 20) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  }
  const rawSpread = 0.16 / (1 - TUNING.deadzoneX);
  assert.ok(hi - lo < rawSpread * 0.3, `jitter spread ${(hi - lo).toFixed(3)} vs raw ${rawSpread.toFixed(3)}`);
});

test('LETTING GO STOPS HIM: the lean returns to exactly zero', () => {
  __setKeys([]);
  run(0.5, () => ({ x: 1, y: -1 }));
  const rest = run(0.6, () => ({ x: 0, y: 0 }));
  assert.equal(rest.x, 0);
  assert.equal(rest.y, 0);
});
