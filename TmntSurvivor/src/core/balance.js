// THE RUN'S PACING, IN ONE PLACE: how fast upgrades come, how big the crowd
// gets, and how tough each enemy is.
//
// WHY THIS CHANGED (Elad, 2 Dec, after a playtest): "too repetitive, too many
// enemies, boring". Measured with a bot over 20 runs, the old curve did the
// opposite of what the genre wants: each level cost 40% more gems than the
// last, so upgrades arrived every ~9 s at 0:30 and every ~50 s by 3:00 --
// exactly as the crowd hit its 90 cap. The run got longer between rewards
// while getting more crowded, and the middle of it was the same fight with
// nothing new in it.
//
// THE NEW SHAPE: an upgrade every 10-15 s for the whole run (the XP cost
// grows by a small fixed step, not a percentage), a smaller crowd, and
// enemies that get TOUGHER over time instead of more NUMEROUS. A crowd of 50
// that takes two shots each reads as a fight; a crowd of 90 that dies to one
// reads as wallpaper.
//
// ?bal=old brings back the previous numbers so the two can be played back to
// back. ?ecap= ?erate= ?xpb= ?xps= ?hpg= move the individual knobs.

const QS = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const num = (k, d) => {
  const v = Number(QS.get(k));
  return QS.get(k) !== null && Number.isFinite(v) ? v : d;
};

export const OLD_BALANCE = QS.get('bal') === 'old';

export const BALANCE = OLD_BALANCE
  ? { popStart: 6, popRate: 0.55, popCap: 90, xpCurve: 'exp', hpGrowPerMin: 0 }
  : {
      popStart: 6,
      // Enemies added to the target per second of run time.
      popRate: num('erate', 0.4),
      popCap: num('ecap', 50),
      xpCurve: 'linear',
      // Gems for the first level, and how many more each level after costs.
      xpBase: num('xpb', 4),
      xpStep: num('xps', 2.5),
      // Enemy HP grows by this fraction of its base per minute of run time.
      // 0.7 means a grunt has 1.7x its HP at 1:00 and 3.1x at 3:00 -- which
      // the player's damage upgrades are there to keep up with.
      hpGrowPerMin: num('hpg', 0.7),
    };

/** Gems needed to go from `level` to `level + 1`. */
export function xpCost(level) {
  if (BALANCE.xpCurve === 'exp') return Math.round(8 * Math.pow(1.4, level - 1));
  return Math.round(BALANCE.xpBase + BALANCE.xpStep * (level - 1));
}

/** How many enemies should be alive at this point in the run. */
export function populationAt(timeS) {
  return Math.min(BALANCE.popCap, Math.floor(BALANCE.popStart + timeS * BALANCE.popRate));
}

/** Multiplier on an enemy's base HP for one spawned at this time. */
export function hpScaleAt(timeS) {
  return 1 + BALANCE.hpGrowPerMin * (timeS / 60);
}
