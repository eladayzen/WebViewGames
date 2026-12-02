import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isGift, reelSchedule, reelAt, GIFT } from '../src/core/levelup.js';
import { xpCost, populationAt, hpScaleAt } from '../src/core/balance.js';

test('the first level-up is always a choice', () => {
  assert.equal(isGift(2, 0, () => 0), false);
  assert.equal(isGift(3, 0, () => 0), true);
});

test('never more than two gifts in a row', () => {
  assert.equal(isGift(9, GIFT.maxStreak, () => 0), false);
});

test('the reel slows down and always lands on the prize at spinEndS', () => {
  const s = reelSchedule('katana', ['rapid', 'multi', 'damage']);
  assert.equal(s.at(-1).k, 'katana');
  assert.equal(s.at(-1).t, GIFT.spinEndS);
  const gaps = s.slice(1, -1).map((x, i) => x.t - s[i].t);
  for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i] > gaps[i - 1]);
  assert.equal(reelAt(s, 0), null, 'nothing shows while the box is shaking');
  assert.equal(reelAt(s, GIFT.endS), 'katana');
});

test('upgrade cost grows by a fixed step, not a percentage', () => {
  const d1 = xpCost(3) - xpCost(2);
  const d2 = xpCost(15) - xpCost(14);
  assert.ok(Math.abs(d1 - d2) <= 1);
  assert.ok(xpCost(20) < 60, 'level 20 must not cost what the old curve charged (~4000)');
});

test('the crowd is capped smaller and gets tougher instead', () => {
  assert.equal(populationAt(600), 50);
  assert.ok(hpScaleAt(180) > 2);
});
