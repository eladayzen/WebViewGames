import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createReady, updateReady, showReadyHint, READY } from '../src/core/ready.js';
import { smoothTilt, TUNING } from '../src/systems/input.js';

const run = (r, input, s) => { let ok = false; for (let t = 0; t < s; t += 1 / 60) ok = updateReady(r, input, 1 / 60); return ok; };

test('a centred start passes quickly and never shows the hint', () => {
  const r = createReady();
  assert.equal(run(r, { x: 0, y: 0 }, READY.holdS + 0.05), true);
  assert.equal(showReadyHint(r), false);
});

test('a phone held upright (y pinned) never starts and shows the hint', () => {
  const r = createReady();
  assert.equal(run(r, { x: 0, y: 1 }, 3), false);
  assert.equal(showReadyHint(r), true);
  assert.equal(run(r, { x: 0.05, y: 0.1 }, READY.holdS + 0.05), true, 'laid flat, it starts');
});

test('tilt smoothing settles within a fifth of a second and does not overshoot', () => {
  smoothTilt({ x: 0, y: 0 }, 1 / 60);
  let s;
  for (let t = 0; t < 0.2; t += 1 / 60) s = smoothTilt({ x: 1, y: 0 }, 1 / 60);
  assert.ok(s.x > 0.9 && s.x <= 1, `reached ${s.x}`);
  assert.ok(TUNING.smoothS < 0.1, 'kept small enough that the board does not feel it');
});
