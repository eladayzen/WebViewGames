// AUTOMATIC QUALITY (systems/quality.js): it steps down only on sustained slow GAMEPLAY, one step at a time, never back up.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
const { createQuality } = await import('../src/systems/quality.js');

const run = (q, seconds, ms, gameplay = true) => { for (let t = 0; t < seconds; t += ms / 1000) q.sample(ms / 1000, gameplay); };

test('A FAST PHONE STAYS AT FULL QUALITY', () => {
  mem.clear();
  const seen = [];
  const q = createQuality({ key: 't1', apply: (l) => seen.push(l) });
  run(q, 30, 16.7);
  assert.equal(q.level, 0);
  assert.deepEqual(seen, [0]);
});

test('A SLOW PHONE STEPS DOWN ONE LEVEL AT A TIME, waiting between steps, and stops at the bottom', () => {
  mem.clear();
  const seen = [];
  const q = createQuality({ key: 't2', levels: 3, apply: (l) => seen.push(l) });
  run(q, 3, 40);                       // warm-up: ignored
  assert.equal(q.level, 0);
  run(q, 2.6, 40);                     // one window slow
  assert.equal(q.level, 1);
  run(q, 1.9, 40);                     // still settling after the step: no second step yet
  assert.equal(q.level, 1);
  run(q, 60, 40);
  assert.equal(q.level, 3);
  assert.deepEqual(seen, [0, 1, 2, 3]);
});

test('MENUS, PAUSES AND HITCHES DO NOT COUNT', () => {
  mem.clear();
  const q = createQuality({ key: 't3' });
  run(q, 30, 60, false);               // slow, but not gameplay
  for (let i = 0; i < 200; i++) q.sample(0.5, true);      // hidden-tab sized frames
  assert.equal(q.level, 0);
});

test('THE LEVEL IS REMEMBERED ON THE DEVICE, and ?q= would override it', () => {
  mem.clear();
  const a = createQuality({ key: 't4' });
  run(a, 8, 40);
  assert.ok(a.level >= 1);
  const b = createQuality({ key: 't4' });
  assert.equal(b.level, a.level);
  b.reset();
  assert.equal(createQuality({ key: 't4' }).level, 0);
});
